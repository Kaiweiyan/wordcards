import { isRating, type Ratings } from '../domain/stats';
import { shuffle } from '../domain/shuffle';
import type { Rating } from '../domain/types';
import { dedupe } from '../domain/words';
import { clearLevel, saveLevel } from './levels';
import { getLiveCards, listCards, type LiveCard } from './cards';
import { db, type Quiz, type Round } from './db';
import { getDeck } from './decks';
import { changeRecord, putRecords } from './records';

/** Reads only the keys first: one quiz can hold thousands of card ids. */
async function openQuizzes(): Promise<Quiz[]> {
  const ended = new Set(await db.quiz.orderBy('endedAt').primaryKeys());
  const ids = (await db.quiz.toCollection().primaryKeys()).filter((id) => !ended.has(id));
  const quizzes = (await db.quiz.bulkGet(ids)).filter((q) => q?.deleted === 0) as Quiz[];
  return quizzes.sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : -1));
}

/** Two devices may each start a quiz while offline; the newest one stays (spec: 測驗規則). */
export async function endOlderQuizzes(): Promise<void> {
  const [, ...older] = await openQuizzes();
  for (const quiz of older) await endQuiz(quiz.id);
}

export const endQuiz = (quizId: string) => changeRecord('quiz', quizId, { endedAt: Date.now() });

const roundsOf = async (quizId: string) =>
  (await db.round.where({ quizId }).toArray())
    .filter((r) => r.deleted === 0)
    .sort((a, b) => b.number - a.number || b.startedAt - a.startedAt || (a.id < b.id ? 1 : -1));

export async function getRatings(roundId: string): Promise<Ratings> {
  const reviews = await db.review.where({ roundId }).toArray();
  return new Map(
    reviews.flatMap((r) =>
      r.deleted === 0 && isRating(r.rating) ? [[r.cardId, r.rating] as const] : [],
    ),
  );
}

type Next = { index: number; card: LiveCard } | 'waiting' | 'done';

/** The first card without a rating that still exists. This is the only record of progress. */
async function findNext(round: Round, ratings: Ratings): Promise<Next> {
  const open = round.cardIds.flatMap((id, index) => (ratings.has(id) ? [] : [{ id, index }]));
  let waiting = false;
  const step = 50;
  for (let i = 0; i < open.length; i += step) {
    const part = open.slice(i, i + step);
    const cards = await getLiveCards(part.map((o) => o.id));
    const found = cards.findIndex((c) => c);
    if (found >= 0) return { index: part[found].index, card: cards[found]! };
    if (cards.includes(undefined)) waiting = true;
  }
  return waiting ? 'waiting' : 'done';
}

export type QuizState =
  | { step: 'none' }
  /** its round or words have not arrived from another device yet */
  | { step: 'waiting'; quiz: Quiz }
  | {
      step: 'card';
      quiz: Quiz;
      round: Round;
      ratings: Ratings;
      index: number;
      card: LiveCard;
    }
  | { step: 'finished'; quiz: Quiz; round: Round; ratings: Ratings };

/** Where the current quiz stands. Read-only, so screens can watch it. */
export async function getQuizState(): Promise<QuizState> {
  const [quiz] = await openQuizzes();
  if (!quiz) return { step: 'none' };
  const [round] = await roundsOf(quiz.id);
  if (!round) return { step: 'waiting', quiz };
  const ratings = await getRatings(round.id);
  if (round.finishedAt) return { step: 'finished', quiz, round, ratings };
  const next = await findNext(round, ratings);
  if (next === 'waiting') return { step: 'waiting', quiz };
  if (next === 'done') return { step: 'finished', quiz, round, ratings };
  return { step: 'card', quiz, round, ratings, ...next };
}

/** The words of the chosen decks, without repeats. */
async function wordsOf(deckIds: string[]): Promise<string[]> {
  const cards: LiveCard[] = [];
  for (const deckId of deckIds) {
    const deck = await getDeck(deckId);
    if (deck) cards.push(...(await listCards(deckId)).map((card) => ({ ...card, deck })));
  }
  return dedupe(cards, (c) => c.deck.lang).map((c) => c.id);
}

async function addRound(quizId: string, number: number, cardIds: string[]): Promise<void> {
  await putRecords('round', [
    {
      id: crypto.randomUUID(),
      quizId,
      number,
      cardIds: shuffle(cardIds),
      startedAt: Date.now(),
    },
  ]);
}

/** Starts a quiz and ends any other. Returns false when the decks hold no words. */
export async function startQuiz(deckIds: string[]): Promise<boolean> {
  const cardIds = await wordsOf(deckIds);
  if (cardIds.length === 0) return false;
  await db.transaction('rw', db.quiz, db.round, async () => {
    for (const quiz of await openQuizzes()) await endQuiz(quiz.id);
    const id = crypto.randomUUID();
    await putRecords('quiz', [{ id, cardIds, startedAt: Date.now() }]);
    await addRound(id, 1, cardIds);
  });
  return true;
}

/** Of these cards, the ones that still exist. */
export const existingCards = async (ids: string[]): Promise<string[]> =>
  (await getLiveCards(ids)).flatMap((card) => (card ? [card.id] : []));

/** Starts the next round with these cards. Returns false when none of them exist any more. */
export async function startNextRound(previous: Round, cardIds: string[]): Promise<boolean> {
  const ids = await existingCards(cardIds);
  if (ids.length === 0) return false;
  await db.transaction('rw', db.round, async () => {
    const [latest] = await roundsOf(previous.quizId);
    // A double tap, or another tab, already started it.
    if (latest && latest.id !== previous.id) return;
    await addRound(previous.quizId, previous.number + 1, ids);
  });
  return true;
}

const reviewId = (roundId: string, cardId: string) => `${roundId}:${cardId}`;

const quizTables = [db.round, db.review, db.level, db.card, db.deck];

/**
 * Marks the round finished once no card is left. Also needed when opening the quiz, because the
 * last cards may have been deleted elsewhere. Returns whether the round is finished.
 */
export const finishIfDone = (roundId: string): Promise<boolean> =>
  db.transaction('rw', quizTables, async () => {
    const round = await db.round.get(roundId);
    if (!round || round.finishedAt) return !!round;
    if ((await findNext(round, await getRatings(roundId))) !== 'done') return false;
    await changeRecord('round', roundId, { finishedAt: Date.now() });
    return true;
  });

/** Saves a rating. Returns whether that finished the round. */
export const rateCard = (roundId: string, cardId: string, rating: Rating): Promise<boolean> =>
  db.transaction('rw', quizTables, async () => {
    const id = reviewId(roundId, cardId);
    const ratedAt = Date.now();
    await putRecords('review', [{ id, roundId, cardId, rating, ratedAt }]);
    await saveLevel(cardId, rating, ratedAt);
    return finishIfDone(roundId);
  });

/** The rated card just before the current position, skipping cards deleted since. */
async function lastRated(round: Round, ratings: Ratings, before: number): Promise<string | null> {
  const rated = round.cardIds.filter((id, i) => i < before && ratings.has(id)).reverse();
  for (const id of rated) if ((await getLiveCards([id]))[0]) return id;
  return null;
}

/** Clears the last rating, so its card comes back. Does nothing at the start of a round. */
export const undoRating = (roundId: string): Promise<void> =>
  db.transaction('rw', quizTables, async () => {
    const round = await db.round.get(roundId);
    if (!round) return;
    const ratings = await getRatings(roundId);
    const next = await findNext(round, ratings);
    const before = typeof next === 'object' && !round.finishedAt ? next.index : Infinity;
    const cardId =
      (await lastRated(round, ratings, before)) ?? (await lastRated(round, ratings, Infinity));
    if (!cardId) return;
    await changeRecord('review', reviewId(roundId, cardId), { rating: null });
    await clearLevel(cardId);
    if (round.finishedAt) await changeRecord('round', roundId, { finishedAt: undefined });
  });

/** Ratings of the round before this one, or undefined for the first round. */
export async function getPreviousRatings(round: Round): Promise<Ratings | undefined> {
  const previous = (await roundsOf(round.quizId)).find((r) => r.number < round.number);
  return previous && getRatings(previous.id);
}
