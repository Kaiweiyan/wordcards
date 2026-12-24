import { countRatings, type Counts } from '../domain/stats';
import { RATINGS } from '../domain/types';
import { db, type Deck } from './db';
import { getLevels } from './levels';
import { changeRecord, putRecords } from './records';

export type DeckInput = Pick<Deck, 'name' | 'lang' | 'showReading'>;

/** Decks that are not deleted, oldest first. */
export async function listDecks(): Promise<Deck[]> {
  const decks = await db.deck.filter((d) => d.deleted === 0).toArray();
  return decks.sort((a, b) => a.createdAt - b.createdAt);
}

export interface DeckSummary extends Deck {
  words: number;
  /** words per level; the rest have not been rated */
  levels: Counts;
}

export async function summarizeDecks(): Promise<DeckSummary[]> {
  const levels = await getLevels();
  return Promise.all(
    (await listDecks()).map(async (deck) => {
      const ids = await db.card.where('[deckId+deleted]').equals([deck.id, 0]).primaryKeys();
      const ratings = ids.flatMap((id) => levels.get(id) ?? []);
      return { ...deck, words: ids.length, levels: countRatings(ratings) };
    }),
  );
}

/** The deck, or undefined if it does not exist or was deleted. */
export async function getDeck(id: string): Promise<Deck | undefined> {
  const deck = await db.deck.get(id);
  return deck?.deleted === 0 ? deck : undefined;
}

export async function addDeck(input: DeckInput): Promise<string> {
  const id = crypto.randomUUID();
  await putRecords('deck', [{ id, ...input, name: input.name.trim(), createdAt: Date.now() }]);
  return id;
}

export const editDeck = (id: string, input: DeckInput) =>
  changeRecord('deck', id, { ...input, name: input.name.trim() });

/** Its words stay as they are: a word only counts while its deck is not deleted. */
export const deleteDeck = (id: string) => changeRecord('deck', id, { deleted: 1 });

/** The levels of several decks together. */
export function sumLevels(decks: DeckSummary[]): Counts {
  const levels: Counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const deck of decks) for (const r of RATINGS) levels[r] += deck.levels[r];
  return levels;
}
