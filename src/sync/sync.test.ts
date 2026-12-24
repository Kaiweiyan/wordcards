import { expect, test } from 'vitest';
import type { Change, SyncRequest, SyncResponse } from '../../shared/sync';
import { addCards, editCard, listCards } from '../data/cards';
import { db, TABLES, type LocalValue, type Quiz } from '../data/db';
import { addDeck, deleteDeck, editDeck, listDecks } from '../data/decks';
import { startQuiz } from '../data/quizzes';
import { countPending, serverWins, syncAll, SyncError, type Send } from './sync';

/** The same rules as worker/sync.ts, in memory. */
function fakeServer(pageSize = 500) {
  const records = new Map<string, Change & { seq: number }>();
  let seq = 0;
  const send = async (request: SyncRequest): Promise<SyncResponse> => {
    const { cursor, changes } = structuredClone(request);
    for (const change of changes) {
      const key = `${change.type}/${change.id}`;
      const old = records.get(key);
      seq++;
      if (!old || change.updatedAt > old.updatedAt) records.set(key, { ...change, seq });
    }
    const rows = [...records.values()].filter((r) => r.seq > cursor).sort((a, b) => a.seq - b.seq);
    const page = rows.slice(0, pageSize);
    return structuredClone({
      cursor: page.at(-1)?.seq ?? cursor,
      changes: page.map(({ seq, ...change }) => change),
      hasMore: rows.length > page.length,
    });
  };
  return { send, records };
}

type Snapshot = Record<string, unknown[]>;

/** Swaps the database contents, to play several devices in one test. */
function devices(names: string[]) {
  const stored: Record<string, Snapshot> = {};
  return async (name: string, action: () => Promise<unknown>) => {
    expect(names).toContain(name);
    for (const table of db.tables) {
      await table.clear();
      await table.bulkPut((stored[name]?.[table.name] ?? []) as LocalValue[]);
    }
    await action();
    stored[name] = {};
    for (const table of db.tables) stored[name][table.name] = await table.toArray();
    return stored[name];
  };
}

const content = (snapshot: Snapshot) => TABLES.map((t) => snapshot[t]);

const spanish = { lang: 'es', showReading: false };

test('a second device receives everything, in several parts', async () => {
  const server = fakeServer(7);
  const on = devices(['a', 'b']);
  const a = await on('a', async () => {
    const deck = await addDeck({ name: '食物', ...spanish });
    await addCards(
      deck,
      Array.from({ length: 30 }, (_, i) => ({ zh: `${i}`, term: `t${i}` })),
    );
    await startQuiz('es', [deck]);
    await syncAll(server.send);
    expect(await countPending()).toBe(0);
  });
  const b = await on('b', () => syncAll(server.send));
  expect(content(b)).toEqual(content(a));
});

test('an edit made during the upload is not lost', async () => {
  const server = fakeServer();
  const deck = await addDeck({ name: '一', ...spanish });
  let edited = false;
  await syncAll(async (request) => {
    const response = await server.send(request);
    if (!edited) await editDeck(deck, { name: '二', ...spanish });
    edited = true;
    return response;
  });
  expect((server.records.get(`deck/${deck}`)!.payload as { name: string }).name).toBe('二');
  expect((await listDecks())[0].name).toBe('二');
  expect(await countPending()).toBe(0);
});

test('a failed upload stays pending, and sending it again is harmless', async () => {
  const server = fakeServer();
  await addDeck({ name: '一', ...spanish });
  // The server saved it, but the answer never arrived.
  await expect(
    syncAll(async (request) => {
      await server.send(request);
      throw new SyncError('offline');
    }),
  ).rejects.toThrow(SyncError);
  expect(await countPending()).toBe(1);
  await syncAll(server.send);
  expect(await countPending()).toBe(0);
  expect(server.records.size).toBe(1);
});

test('unknown fields survive, and unknown types are fetched again after an app update', async () => {
  const server = fakeServer();
  await server.send({
    cursor: 0,
    changes: [
      {
        type: 'card',
        id: 'c',
        updatedAt: 1,
        deleted: 0,
        payload: { deckId: 'd', zh: '貓', term: 'x', audio: 'y' },
      },
      { type: 'future', id: 'f', updatedAt: 1, deleted: 0, payload: {} },
    ],
  });
  await syncAll(server.send);
  await editCard('c', { zh: '貓', term: 'gato' });
  await syncAll(server.send);
  expect(server.records.get('card/c')!.payload).toMatchObject({ term: 'gato', audio: 'y' });

  await db.local.put({ name: 'types', value: 'card,deck' });
  const cursors: number[] = [];
  await syncAll((request) => (cursors.push(request.cursor), server.send(request)));
  expect(cursors[0]).toBe(0);
});

test('large uploads are split by size', async () => {
  const server = fakeServer();
  const deck = await addDeck({ name: '一', ...spanish });
  await addCards(
    deck,
    Array.from({ length: 5 }, (_, i) => ({ zh: `${i}`, term: 'x'.repeat(200_000) })),
  );
  const sizes: number[] = [];
  await syncAll(
    (request) => (sizes.push(JSON.stringify(request.changes).length), server.send(request)),
  );
  expect(Math.max(...sizes)).toBeLessThan(510_000);
  expect(await countPending()).toBe(0);
});

test('the server copy wins a tie', () => {
  const change = { type: 'card', id: 'x', updatedAt: 5, deleted: 0 as const, payload: {} };
  expect(serverWins({ updatedAt: 5 }, change)).toBe(true);
  expect(serverWins({ updatedAt: 6 }, change)).toBe(false);
});

test('three devices end up the same after random edits, deletes, and lost connections', async () => {
  for (let seed = 1; seed <= 6; seed++) {
    let state = seed * 7919;
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
    const server = fakeServer(5);
    const flaky: Send = async (request) => {
      if (random() < 0.2) throw new SyncError('offline');
      const response = await server.send(request);
      if (random() < 0.2) throw new SyncError('offline');
      return response;
    };
    const names = ['a', 'b', 'c'];
    const on = devices(names);

    for (let step = 0; step < 40; step++) {
      await on(pick(names), async () => {
        const decks = await listDecks();
        const action = random();
        if (action < 0.35) await syncAll(flaky).catch(() => {});
        else if (action < 0.5 || decks.length === 0) {
          await addDeck({ name: `d${step}`, ...spanish, lang: pick(['es', 'ja']) });
        } else if (action < 0.7) await addCards(pick(decks).id, [{ zh: '中', term: `t${step}` }]);
        else if (action < 0.8) {
          const deck = pick(decks);
          await editDeck(deck.id, { name: `e${step}`, lang: deck.lang, showReading: false });
        } else if (action < 0.85) await deleteDeck(pick(decks).id);
        else if (action < 0.9) {
          const deck = pick(decks);
          await startQuiz(deck.lang, [deck.id]);
        } else {
          const cards = await listCards(pick(decks).id);
          if (cards.length) await editCard(pick(cards).id, { zh: '改', term: `u${step}` });
        }
      });
    }

    // Twice, because ending extra quizzes after a sync is itself a change to share.
    let last: Snapshot[] = [];
    for (let i = 0; i < 3; i++) {
      last = [];
      for (const name of names) last.push(await on(name, () => syncAll(server.send)));
    }
    expect(content(last[1])).toEqual(content(last[0]));
    expect(content(last[2])).toEqual(content(last[0]));
    const open = (last[0].quiz as Quiz[]).filter((q) => !q.endedAt).map((q) => q.lang);
    expect(open).toEqual([...new Set(open)]);
  }
});
