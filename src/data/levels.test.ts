import Dexie from 'dexie';
import { expect, test } from 'vitest';
import { countPending } from '../sync/sync';
import { createBackup, readBackup, restoreBackup } from '../transfer/backup';
import { addCards, editCard, listCards } from './cards';
import { db } from './db';
import { addDeck, summarizeDecks } from './decks';
import { getLevels } from './levels';
import { getQuizState, rateCard, startNextRound, startQuiz, undoRating } from './quizzes';

async function deckOf(lang: string, ...terms: string[]) {
  const id = await addDeck({ name: terms.join(), lang, showReading: false });
  await addCards(
    id,
    terms.map((term) => ({ zh: '中', term })),
  );
  return { id, cards: await listCards(id) };
}

async function roundId() {
  const state = await getQuizState('es');
  if (state.step === 'none' || state.step === 'waiting') throw new Error(state.step);
  return state.round.id;
}

test('a word keeps its latest rating after the quiz, and undo returns to the one before', async () => {
  const { id, cards } = await deckOf('es', 'uno');
  await startQuiz('es', [id]);
  await rateCard(await roundId(), cards[0].id, 1);
  const state = await getQuizState('es');
  if (state.step !== 'finished') throw new Error(state.step);
  await startNextRound(state.round, [cards[0].id]);
  await rateCard(await roundId(), cards[0].id, 4);
  expect((await getLevels()).get(cards[0].id)).toBe(4);

  await undoRating(await roundId());
  expect((await getLevels()).get(cards[0].id)).toBe(1);
  await undoRating(state.round.id);
  expect((await getLevels()).size).toBe(0);
});

test('the same word in another deck follows, other words and languages do not', async () => {
  const a = await deckOf('es', 'cafe\u0301', 'papa');
  const b = await deckOf('es', 'Caf\u00e9', 'papá');
  const c = await deckOf('fr', 'caf\u00e9');
  await startQuiz('es', [a.id]);
  const round = await roundId();
  await rateCard(round, a.cards[0].id, 3);
  await rateCard(round, a.cards[1].id, 1);
  expect([...(await getLevels())].sort()).toEqual(
    [
      [a.cards[0].id, 3],
      [a.cards[1].id, 1],
      [b.cards[0].id, 3],
    ].sort(),
  );
  const summary = await summarizeDecks();
  expect(summary.map((d) => [d.words, d.levels[1], d.levels[3]])).toEqual([
    [2, 1, 1],
    [2, 0, 1],
    [1, 0, 0],
  ]);
  expect(c.cards).toHaveLength(1);
});

test('editing a word keeps its level, and rating it leaves the word itself untouched', async () => {
  const { id, cards } = await deckOf('es', 'uno');
  await startQuiz('es', [id]);
  const before = await db.card.get(cards[0].id);
  await rateCard(await roundId(), cards[0].id, 2);
  expect(await db.card.get(cards[0].id)).toEqual(before);
  await editCard(cards[0].id, { zh: '一', term: 'un' });
  expect((await getLevels()).get(cards[0].id)).toBe(2);
});

test('restoring a backup from before levels existed fills them in', async () => {
  const { id, cards } = await deckOf('es', 'uno');
  await startQuiz('es', [id]);
  await rateCard(await roundId(), cards[0].id, 3);
  const old = JSON.parse(JSON.stringify(await createBackup()));
  delete old.data.level;
  await Promise.all(db.tables.map((t) => t.clear()));
  await restoreBackup(readBackup(JSON.stringify(old)));
  expect((await getLevels()).get(cards[0].id)).toBe(3);
});

test('upgrading from 0.3.0 fills levels from the ratings already made', async () => {
  db.close();
  await Dexie.delete('wordcards');
  const old = new Dexie('wordcards');
  old.version(3).stores({
    deck: 'id, dirty',
    card: 'id, deckId, [deckId+deleted], dirty',
    quiz: 'id, endedAt, dirty',
    round: 'id, quizId, dirty',
    review: 'id, roundId, dirty',
    setting: 'id, dirty',
    local: 'name',
  });
  const review = (id: string, cardId: string, rating: number | null, ratedAt: number) => ({
    ...{ id, cardId, rating, ratedAt, roundId: 'r' },
    ...{ updatedAt: ratedAt, deleted: 0, dirty: 0 },
  });
  await old
    .table('review')
    .bulkAdd([
      review('1', 'a', 1, 10),
      review('2', 'a', 4, 20),
      review('3', 'a', null, 30),
      review('4', 'b', null, 10),
    ]);
  old.close();

  await db.open();
  expect(await getLevels()).toEqual(new Map([['a', 4]]));
  expect(await countPending()).toBe(1);
});
