// How well each word is known: its latest rating (spec: 熟悉度).

import { isRating, type Ratings } from '../domain/stats';
import type { Rating } from '../domain/types';
import { wordKey } from '../domain/words';
import { db } from './db';
import { putRecords } from './records';

/** Every rated card. */
export async function getLevels(): Promise<Ratings> {
  const levels = await db.level.toArray();
  return new Map(
    levels.flatMap((l) =>
      l.deleted === 0 && isRating(l.rating) ? [[l.id, l.rating] as const] : [],
    ),
  );
}

/** This card and the same word in other decks: a quiz only shows one of them. */
export async function sameWord(cardId: string): Promise<string[]> {
  const card = await db.card.get(cardId);
  const deck = card && (await db.deck.get(card.deckId));
  if (!card || !deck) return [cardId];
  const key = wordKey(deck.lang, card);
  const similar = (await db.card.where('term').equalsIgnoreCase(card.term).toArray()).filter(
    (c) => c.id !== cardId && c.deleted === 0,
  );
  const decks = await db.deck.bulkGet(similar.map((c) => c.deckId));
  const same = similar.filter((c, i) => decks[i] && wordKey(decks[i].lang, c) === key);
  return [cardId, ...same.map((c) => c.id)];
}

export async function saveLevel(cardId: string, rating: Rating, ratedAt: number): Promise<void> {
  const ids = await sameWord(cardId);
  await putRecords(
    'level',
    ids.map((id) => ({ id, rating, ratedAt })),
  );
}

/** After an undo: back to the rating before it, or to none. Expects the review to be cleared. */
export async function clearLevel(cardId: string): Promise<void> {
  const ids = await sameWord(cardId);
  const reviews = (await db.review.where('cardId').anyOf(ids).toArray())
    .filter((r) => r.deleted === 0 && r.rating !== null)
    .sort((a, b) => b.ratedAt - a.ratedAt);
  const rating = reviews[0]?.rating ?? null;
  const ratedAt = reviews[0]?.ratedAt ?? Date.now();
  await putRecords(
    'level',
    ids.map((id) => ({ id, rating, ratedAt })),
  );
}
