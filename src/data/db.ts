import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Rating } from '../domain/types';

/** IndexedDB cannot index booleans. */
export type Flag = 0 | 1;

/** Fields every synced table has (spec: 資料模型). */
export interface SyncFields {
  id: string;
  updatedAt: number;
  deleted: Flag;
  /** local only: 1 until the change has been uploaded */
  dirty: Flag;
}

export interface Deck extends SyncFields {
  name: string;
  lang: string;
  showReading: boolean;
  /** the name of its folder; a folder is nothing more than the decks that share this name */
  folder?: string;
  createdAt: number;
}

export interface Card extends SyncFields {
  deckId: string;
  zh: string;
  term: string;
  reading?: string;
  hint?: string;
  /** part of speech */
  pos?: string;
  /** Japanese pitch accent, such as `0` or `1,0` */
  accent?: string;
  /** Spanish present tense, in the order of `persons` */
  forms?: string[];
  createdAt: number;
}

export interface Quiz extends SyncFields {
  /** missing on quizzes from before 0.7.0; `quizzes.ts` works it out */
  lang?: string;
  /** every word this quiz started with */
  cardIds: string[];
  startedAt: number;
  endedAt?: number;
}

export interface Round extends SyncFields {
  quizId: string;
  number: number;
  /** shuffled */
  cardIds: string[];
  startedAt: number;
  finishedAt?: number;
}

/** `id` is made from the round and card, so two devices rating the same card share a row. */
export interface Review extends SyncFields {
  roundId: string;
  cardId: string;
  /** null after an undo */
  rating: Rating | null;
  ratedAt: number;
}

/** The latest rating of a card; `id` is the card's id. Kept apart so rating never undoes an edit. */
export interface Level extends SyncFields {
  /** null after undoing the only rating */
  rating: Rating | null;
  ratedAt: number;
}

/** `id` is the name of the setting. */
export interface Setting extends SyncFields {
  value: unknown;
}

/** Never synced and never exported, e.g. the sync key and cursor. */
export interface LocalValue {
  name: string;
  value: unknown;
}

export interface SyncedTables {
  deck: Deck;
  card: Card;
  quiz: Quiz;
  round: Round;
  review: Review;
  level: Level;
  setting: Setting;
}

export type TableName = keyof SyncedTables;

/** Parents before children, so uploads usually arrive in a usable order. */
export const TABLES: TableName[] = ['deck', 'card', 'setting', 'quiz', 'round', 'review', 'level'];

export const db = new Dexie('wordcards') as Dexie & {
  [T in TableName]: EntityTable<SyncedTables[T], 'id'>;
} & { local: EntityTable<LocalValue, 'name'> };

db.version(1).stores({
  deck: 'id, dirty',
});

db.version(2).stores({
  card: 'id, deckId, dirty',
});

db.version(3).stores({
  card: 'id, deckId, [deckId+deleted], dirty',
  quiz: 'id, endedAt, dirty',
  round: 'id, quizId, dirty',
  review: 'id, roundId, dirty',
  setting: 'id, dirty',
  local: 'name',
});

db.version(4)
  .stores({
    card: 'id, deckId, [deckId+deleted], term, dirty',
    review: 'id, roundId, cardId, dirty',
    level: 'id, dirty',
  })
  .upgrade(async (tx) => {
    const reviews = await tx.table<Review>('review').toArray();
    await tx.table<Level>('level').bulkAdd(levelsFrom(reviews));
  });

/** What `level` should hold for cards that were rated before it existed. */
export function levelsFrom(reviews: Review[]): Level[] {
  const latest = new Map<string, Level>();
  for (const { cardId, rating, ratedAt, deleted } of reviews) {
    if (deleted === 1 || rating === null) continue;
    if (ratedAt <= (latest.get(cardId)?.ratedAt ?? -1)) continue;
    // `ratedAt` as `updatedAt` gives every device the same row, and loses to any later rating.
    latest.set(cardId, { id: cardId, rating, ratedAt, updatedAt: ratedAt, deleted: 0, dirty: 1 });
  }
  return [...latest.values()];
}

/** Any synced table, when the code does not care which one it is. */
export type AnyRecord = SyncFields & Record<string, unknown>;
export const tableOf = (name: TableName) => db[name] as unknown as Table<AnyRecord, string>;
