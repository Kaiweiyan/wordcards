import { cleanForms } from '../domain/conjugation';
import { cleanAccent } from '../domain/pitch';
import { normalize } from '../domain/words';
import { db, type Card, type Deck } from './db';
import { changeRecord, putRecords } from './records';

export type CardInput = Pick<Card, 'zh' | 'term' | 'reading' | 'hint' | 'pos' | 'accent' | 'forms'>;

/** Cards of one deck that are not deleted, oldest first. The caller checks the deck itself. */
export async function listCards(deckId: string): Promise<Card[]> {
  const cards = await db.card.where('[deckId+deleted]').equals([deckId, 0]).toArray();
  return cards.sort((a, b) => a.createdAt - b.createdAt);
}

export function searchCards(cards: Card[], query: string): Card[] {
  const q = normalize(query);
  if (!q) return cards;
  return cards.filter((card) =>
    [card.zh, card.term, card.reading, card.hint].some(
      (text) => text && normalize(text).includes(q),
    ),
  );
}

const clean = (input: CardInput): CardInput => ({
  zh: input.zh.trim(),
  // One encoding for accents, so the same word can be found by its index.
  term: input.term.normalize('NFC').trim(),
  reading: input.reading?.trim() || undefined,
  hint: input.hint?.trim() || undefined,
  pos: input.pos?.trim() || undefined,
  accent: cleanAccent(input.accent),
  forms: cleanForms(input.forms),
});

export async function addCards(deckId: string, inputs: CardInput[]): Promise<void> {
  const now = Date.now();
  await putRecords(
    'card',
    // One millisecond apart keeps the list in the order they were given.
    inputs.map((input, i) => ({
      id: crypto.randomUUID(),
      deckId,
      ...clean(input),
      createdAt: now + i,
    })),
  );
}

export const editCard = (id: string, input: CardInput) => changeRecord('card', id, clean(input));

export const deleteCard = (id: string) => changeRecord('card', id, { deleted: 1 });

export interface LiveCard extends Card {
  deck: Deck;
}

/**
 * Looks up cards in the given order. A card is `null` when it or its deck was deleted, and
 * `undefined` when either has not arrived from another device yet.
 */
export async function getLiveCards(ids: string[]): Promise<(LiveCard | null | undefined)[]> {
  const cards = await db.card.bulkGet(ids);
  const deckIds = [...new Set(cards.flatMap((c) => (c ? [c.deckId] : [])))];
  const decks = new Map((await db.deck.bulkGet(deckIds)).flatMap((d) => (d ? [[d.id, d]] : [])));
  return cards.map((card) => {
    if (!card) return undefined;
    if (card.deleted === 1) return null;
    const deck = decks.get(card.deckId);
    if (!deck) return undefined;
    return deck.deleted === 1 ? null : { ...card, deck };
  });
}
