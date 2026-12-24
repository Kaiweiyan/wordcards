import { expect, test } from 'vitest';
import type { Rating } from '../domain/types';
import { addCards, deleteCard, listCards } from './cards';
import { addDeck } from './decks';
import { getHistory, getWeakWords } from './history';
import { putRecords } from './records';

async function deckOf(lang: string, ...terms: string[]) {
  const id = await addDeck({ name: terms.join(), lang, showReading: false });
  await addCards(
    id,
    terms.map((term) => ({ zh: '中', term })),
  );
  return listCards(id);
}

let time = 0;
/** One rating per round, in this order. */
const rate = (cardId: string, ...ratings: (Rating | null)[]) =>
  putRecords(
    'review',
    ratings.map((rating) => {
      const ratedAt = ++time;
      return { id: `r${ratedAt}:${cardId}`, roundId: `r${ratedAt}`, cardId, rating, ratedAt };
    }),
  );

const weak = async (lang: string) =>
  (await getWeakWords(lang)).map((w) => [w.card.term, w.weak, w.recent, w.latest]);

test('weak words need two weak ratings, the most frequent first, each language apart', async () => {
  const [once, twice, often, undone] = await deckOf('es', 'once', 'twice', 'often', 'undone');
  const [ja] = await deckOf('ja', '猫');
  await rate(once.id, 1, 4, 4);
  await rate(twice.id, 2, 1, 4);
  await rate(often.id, 1, 1, 2);
  await rate(undone.id, 1, null);
  await rate(ja.id, 1, 1);
  expect(await weak('es')).toEqual([
    ['often', 3, 3, 2],
    ['twice', 2, 3, 4],
  ]);
  expect(await weak('ja')).toEqual([['猫', 2, 2, 1]]);
  await deleteCard(often.id);
  expect(await weak('es')).toEqual([['twice', 2, 3, 4]]);
});

test('a word leaves the list once its last ten ratings go well', async () => {
  const [word] = await deckOf('es', 'uno');
  await rate(word.id, 1, 1, 4, 4, 4, 4, 4, 4, 4, 4);
  expect(await weak('es')).toEqual([['uno', 2, 10, 4]]);
  await rate(word.id, 3);
  expect(await weak('es')).toEqual([]);
});

test('the same word in two decks has one history, without undone ratings', async () => {
  const [a, other] = await deckOf('es', 'papa', 'papá');
  const [b] = await deckOf('es', 'Papa');
  await rate(b.id, 1);
  await rate(a.id, 2, null, 4);
  await rate(other.id, 3);
  for (const id of [a.id, b.id]) {
    expect((await getHistory(id)).map((r) => r.rating)).toEqual([1, 2, 4]);
  }
  expect(await weak('es')).toEqual([['papa', 2, 3, 4]]);
});
