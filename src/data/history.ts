// What the ratings of a word say over time (spec: 單字歷程與常錯單字).

import { isRating } from '../domain/stats';
import type { Rating } from '../domain/types';
import { countWeak, WEAK_MIN } from '../domain/weak';
import { wordKey } from '../domain/words';
import { listCards } from './cards';
import { db, type Card, type Review } from './db';
import { listDecks } from './decks';
import { sameWord } from './levels';

export interface RatedAt {
  rating: Rating;
  ratedAt: number;
}

/** Without undone ratings, oldest first. */
const ratingsOf = (reviews: Review[]): RatedAt[] =>
  reviews
    .flatMap(({ deleted, rating, ratedAt }) =>
      deleted === 0 && isRating(rating) ? [{ rating, ratedAt }] : [],
    )
    .sort((a, b) => a.ratedAt - b.ratedAt);

/** Every rating of a word, oldest first, including those given in other decks. */
export async function getHistory(cardId: string): Promise<RatedAt[]> {
  const ids = await sameWord(cardId);
  return ratingsOf(await db.review.where('cardId').anyOf(ids).toArray());
}

export interface WeakWord {
  card: Card;
  weak: number;
  /** how many ratings `weak` is counted from */
  recent: number;
  latest: Rating;
}

/** The words of a language that keep being rated 不熟 or 模糊, the most frequent first. */
export async function getWeakWords(lang: string): Promise<WeakWord[]> {
  const cards: Card[] = [];
  for (const deck of await listDecks()) {
    if (deck.lang === lang) cards.push(...(await listCards(deck.id)));
  }
  const keyOf = new Map(cards.map((card) => [card.id, wordKey(lang, card)]));
  const words = new Map<string, { card: Card; reviews: Review[] }>();
  for (const card of cards) {
    const key = keyOf.get(card.id)!;
    if (!words.has(key)) words.set(key, { card, reviews: [] });
  }
  for (const review of await db.review.toArray()) {
    const key = keyOf.get(review.cardId);
    if (key) words.get(key)!.reviews.push(review);
  }
  return [...words.values()]
    .flatMap(({ card, reviews }) => {
      const ratings = ratingsOf(reviews).map((r) => r.rating);
      const { weak, recent } = countWeak(ratings);
      return weak >= WEAK_MIN ? [{ card, weak, recent, latest: ratings.at(-1)! }] : [];
    })
    .sort((a, b) => b.weak - a.weak || a.recent - b.recent || a.latest - b.latest);
}
