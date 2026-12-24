import { liveQuery } from 'dexie';
import { expect, test, vi } from 'vitest';
import type { Rating } from '../domain/types';
import { addCards, deleteCard, listCards } from './cards';
import { db } from './db';
import { addDeck, deleteDeck, editDeck, listDecks } from './decks';
import {
  endOlderQuizzes,
  endQuiz,
  existingCards,
  finishIfDone,
  getPreviousRatings,
  getQuizState,
  getQuizStates,
  rateCard,
  startNextRound,
  startQuiz,
  undoRating,
  type QuizState,
} from './quizzes';
import { putRecords } from './records';

const deckOf = (...terms: string[]) => deckIn('es', ...terms);

async function deckIn(lang: string, ...terms: string[]) {
  const id = await addDeck({ name: terms.join(), lang, showReading: false });
  await addCards(
    id,
    terms.map((term) => ({ zh: `中${term}`, term })),
  );
  return id;
}

async function current() {
  const state = await getQuizState('es');
  if (state.step !== 'card') throw new Error(`no card, step is ${state.step}`);
  return state;
}

async function finished() {
  const state = await getQuizState('es');
  if (state.step !== 'finished') throw new Error(`not finished, step is ${state.step}`);
  return state;
}

async function rate(rating: Rating) {
  const { round, card } = await current();
  await rateCard(round.id, card.id, rating);
  return card;
}

test('a quiz mixes decks, shows a repeated word once, and goes through every card', async () => {
  await startQuiz('es', [await deckOf('a', 'b', 'c'), await deckOf('c', 'd')]);
  const seen: string[] = [];
  for (let i = 0; i < 4; i++) seen.push((await rate(3)).term);
  expect(seen.sort()).toEqual(['a', 'b', 'c', 'd']);
  expect((await finished()).round.finishedAt).toBeTypeOf('number');
});

test('undo goes back one card, also from the finished round', async () => {
  await startQuiz('es', [await deckOf('a', 'b')]);
  const first = await rate(1);
  await undoRating((await current()).round.id);
  expect((await current()).card.id).toBe(first.id);

  await rate(1);
  const second = await rate(4);
  const { round } = await finished();
  await undoRating(round.id);
  const back = await current();
  expect(back.card.id).toBe(second.id);
  expect(back.round.finishedAt).toBeUndefined();
  await rate(2);
  expect((await finished()).ratings).toEqual(
    new Map([
      [first.id, 1],
      [second.id, 2],
    ]),
  );
});

test('deleting the remaining words, or their deck, ends the round', async () => {
  const kept = await deckOf('a');
  const gone = await deckOf('b', 'c');
  await startQuiz('es', [kept, gone]);
  const { round } = await current();
  const [a] = await listCards(kept);
  await rateCard(round.id, a.id, 3);
  await deleteCard((await listCards(gone))[0].id);
  expect(await finishIfDone(round.id)).toBe(false);
  await deleteDeck(gone);

  expect((await getQuizState('es')).step).toBe('finished');
  expect(await finishIfDone(round.id)).toBe(true);
  // Restoring the deck later does not reopen the round.
  await db.deck.update(gone, { deleted: 0 });
  expect((await finished()).ratings.size).toBe(1);
});

test('words that have not been synced yet do not end the round', async () => {
  await startQuiz('es', [await deckOf('a')]);
  const { round, card } = await current();
  await db.card.delete(card.id);
  expect((await getQuizState('es')).step).toBe('waiting');
  expect(await finishIfDone(round.id)).toBe(false);
});

test('the next round holds only the chosen words, and comparison uses the round before', async () => {
  await startQuiz('es', [await deckOf('a', 'b', 'c')]);
  const weak = await rate(1);
  const deleted = await rate(1);
  await rate(4);
  await deleteCard(deleted.id);
  const { quiz, round, ratings } = await finished();
  expect(await getPreviousRatings(round)).toBeUndefined();
  expect(await existingCards([weak.id, deleted.id])).toEqual([weak.id]);

  await Promise.all([
    startNextRound(round, [weak.id, deleted.id]),
    startNextRound(round, [weak.id, deleted.id]),
  ]);
  const next = await current();
  expect(next.round).toMatchObject({ number: 2, quizId: quiz.id, cardIds: [weak.id] });
  expect(await getPreviousRatings(next.round)).toEqual(ratings);
});

test('starting a quiz ends the old one; after syncing only the newest stays open', async () => {
  const deck = await deckOf('a');
  await startQuiz('es', [deck]);
  await startQuiz('es', [deck]);
  expect(await db.quiz.filter((q) => !q.endedAt).count()).toBe(1);

  await putRecords('quiz', [
    { id: 'other', lang: 'es', cardIds: [], startedAt: Date.now() + 1000 },
  ]);
  await endOlderQuizzes();
  expect((await db.quiz.filter((q) => !q.endedAt).toArray()).map((q) => q.id)).toEqual(['other']);
});

test('each language has its own quiz: starting, rating, and ending leave the others alone', async () => {
  const es = await deckOf('a', 'b');
  const ja = await deckIn('ja', '猫', '犬', '鳥');
  await startQuiz('es', [es]);
  await startQuiz('ja', [ja]);
  await rate(2);
  expect(await getQuizState('es')).toMatchObject({ step: 'card', index: 1 });
  expect(await getQuizState('ja')).toMatchObject({ step: 'card', index: 0 });

  const { quiz } = await current();
  await startQuiz('ja', [ja]);
  await endOlderQuizzes();
  expect((await current()).quiz.id).toBe(quiz.id);
  expect([...(await getQuizStates()).keys()].sort()).toEqual(['es', 'ja']);

  await endQuiz(quiz.id);
  expect(await getQuizState('es')).toEqual({ step: 'none' });
  expect((await getQuizState('ja')).step).toBe('card');
});

test('a quiz from before quizzes had a language belongs to that of its words', async () => {
  const ja = await deckIn('ja', '猫');
  const [cat] = await listCards(ja);
  const old = { startedAt: 1, cardIds: ['gone', cat.id] };
  await putRecords('quiz', [{ id: 'old', ...old }]);
  await putRecords('quiz', [{ id: 'unknown', startedAt: 2, cardIds: ['not here yet'] }]);
  await startQuiz('es', [await deckOf('a')]);
  await endOlderQuizzes();
  expect(await getQuizState('ja')).toMatchObject({ step: 'waiting', quiz: { id: 'old' } });

  await startQuiz('ja', [ja]);
  expect((await db.quiz.get('old'))?.endedAt).toBeDefined();
  expect((await db.quiz.get('unknown'))?.endedAt).toBeUndefined();
});

test.each([
  ['with a language', true],
  ['from before quizzes had one', false],
])('screens watching a quiz %s see every rating', async (_, hasLang) => {
  await startQuiz('ja', [await deckIn('ja', '猫')]);
  await startQuiz('es', [await deckOf('a', 'b', 'c')]);
  const { quiz } = await current();
  if (!hasLang) await db.quiz.update(quiz.id, { lang: undefined });
  const seen: Record<string, number> = {};
  const indexOf = (state?: QuizState) => (state?.step === 'card' ? state.index : -1);
  const watching = [
    liveQuery(async () => getQuizState('es')).subscribe((s) => (seen.one = indexOf(s))),
    liveQuery(getQuizStates).subscribe((all) => (seen.all = indexOf(all.get('es')))),
  ];
  for (const index of [0, 1, 2, -1]) {
    await vi.waitFor(() => expect(seen).toEqual({ one: index, all: index }));
    if (index >= 0) await rate(2);
  }
  watching.forEach((w) => w.unsubscribe());
});

test('a quiz cannot start without words', async () => {
  expect(await startQuiz('es', [await deckOf()])).toBe(false);
  expect(await getQuizState('es')).toEqual({ step: 'none' });
});

test('edits keep unknown fields, move updatedAt forward, and wait for upload', async () => {
  const id = await deckOf('a');
  const future = Date.now() + 60_000;
  await db.deck.update(id, { updatedAt: future, dirty: 0, color: 'red' } as object);
  await editDeck(id, { name: ' 新名字 ', lang: 'es', showReading: true });
  expect(await db.deck.get(id)).toMatchObject({
    name: '新名字',
    color: 'red',
    updatedAt: future + 1,
    dirty: 1,
  });
  await deleteDeck(id);
  expect(await listDecks()).toEqual([]);
});

test('3000 words: each rating stays quick', async () => {
  const id = await deckOf(...Array.from({ length: 3000 }, (_, i) => `w${i}`));
  await startQuiz('es', [id]);
  const start = performance.now();
  for (let i = 0; i < 5; i++) await rate(2);
  expect((performance.now() - start) / 5).toBeLessThan(500);
});
