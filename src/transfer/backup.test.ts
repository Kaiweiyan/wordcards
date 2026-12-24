import { expect, test } from 'vitest';
import { addCards, deleteCard, editCard, listCards } from '../data/cards';
import { db } from '../data/db';
import { addDeck, deleteDeck, listDecks } from '../data/decks';
import { startQuiz } from '../data/quizzes';
import { createBackup, previewRestore, readBackup, restoreBackup } from './backup';

async function setUp() {
  const deck = await addDeck({ name: '日文', lang: 'ja', showReading: true, folder: '一上' });
  await addCards(deck, [
    { zh: '貓', term: '猫', reading: 'ねこ', pos: '名詞', accent: '1', forms: ['a', ''] },
    { zh: '狗', term: '犬' },
  ]);
  await startQuiz('ja', [deck]);
  return { deck, cards: await listCards(deck) };
}

const roundTrip = async () => readBackup(JSON.stringify(await createBackup()));

test('brings back deleted decks and words, undoes later edits, and leaves the rest alone', async () => {
  const { deck, cards } = await setUp();
  const backup = await roundTrip();

  await editCard(cards[0].id, { zh: '貓', term: '改壞了' });
  await deleteCard(cards[1].id);
  await addCards(deck, [{ zh: '鳥', term: '鳥' }]);
  await deleteDeck(deck);
  const other = await addDeck({ name: '另一個', lang: 'es', showReading: false });
  const before = await db.card.get(cards[0].id);

  const plan = await previewRestore(backup);
  expect(plan.deck).toEqual({ added: 0, revived: 1, replaced: 0 });
  expect(plan.card).toEqual({ added: 0, revived: 1, replaced: 1 });
  await restoreBackup(backup);

  expect((await listDecks()).map((d) => d.id)).toEqual([deck, other]);
  expect((await listCards(deck)).map((c) => c.term)).toEqual(['猫', '犬', '鳥']);
  const after = await db.card.get(cards[0].id);
  expect(after!.updatedAt).toBeGreaterThan(before!.updatedAt);
  expect(after!.dirty).toBe(1);
});

test('restoring the same file twice changes nothing the second time', async () => {
  await setUp();
  const backup = await roundTrip();
  await Promise.all(db.tables.map((t) => t.clear()));
  expect((await previewRestore(backup)).card.added).toBe(2);
  await restoreBackup(backup);
  const once = await db.card.toArray();
  expect(Object.values(await previewRestore(backup))).toEqual(
    Array(7).fill({ added: 0, revived: 0, replaced: 0 }),
  );
  await restoreBackup(backup);
  expect(await db.card.toArray()).toEqual(once);
});

test('the file has no deleted words, sync key, or sync fields', async () => {
  const { deck, cards } = await setUp();
  await db.local.put({ name: 'key', value: 'top-secret' });
  await deleteCard(cards[0].id);
  const text = JSON.stringify(await createBackup());
  expect(text).not.toContain('top-secret');
  expect(text).not.toContain('dirty');
  expect(text).not.toContain('ねこ');
  await deleteDeck(deck);
  expect((await createBackup()).data.card).toEqual([]);
});

test('refuses files that are not backups, damaged, or too new', async () => {
  await setUp();
  const backup = await createBackup();
  expect(() => readBackup('hello')).toThrow('不是');
  expect(() => readBackup('{"app":"other"}')).toThrow('不是');
  expect(() => readBackup(JSON.stringify({ ...backup, format: 2 }))).toThrow('較新');
  const broken = { ...backup, data: { ...backup.data, card: [{ id: 'x' }] } };
  expect(() => readBackup(JSON.stringify(broken))).toThrow('損壞');
});
