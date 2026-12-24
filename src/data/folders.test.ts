import { expect, test } from 'vitest';
import { db } from './db';
import { addDeck, editDeck, foldersOf, listDecks, saveFolder } from './decks';

let time = 0;
async function deck(lang: string, name: string, folder?: string) {
  const id = await addDeck({ name, lang, showReading: false, folder });
  // Decks made within the same millisecond have no order of their own.
  await db.deck.update(id, { createdAt: ++time });
  return id;
}

const layout = async (lang: string) =>
  (await listDecks()).filter((d) => d.lang === lang).map((d) => [d.name, d.folder]);

test('folders can be made, renamed, merged, and dissolved without touching other languages', async () => {
  const one = await deck('ja', '1');
  const two = await deck('ja', '2');
  const three = await deck('ja', '3', ' 一下 ');
  await deck('es', 'A', '一上');

  await saveFolder('ja', undefined, ' 一上', [one, two]);
  expect(await layout('ja')).toEqual([
    ['1', '一上'],
    ['2', '一上'],
    ['3', '一下'],
  ]);
  expect(foldersOf(await listDecks())).toEqual(['一上', '一下']);

  // Renaming, taking one deck out, and leaving unchanged decks alone.
  const before = await db.deck.get(three);
  await saveFolder('ja', '一上', '上學期', [one]);
  expect(await layout('ja')).toEqual([
    ['1', '上學期'],
    ['2', undefined],
    ['3', '一下'],
  ]);
  expect(await db.deck.get(three)).toEqual(before);

  // Taking a name that is in use merges the two.
  await saveFolder('ja', '上學期', '一下', [one, two]);
  expect((await layout('ja')).map(([, folder]) => folder)).toEqual(['一下', '一下', '一下']);

  await saveFolder('ja', '一下', undefined, []);
  expect((await layout('ja')).map(([, folder]) => folder)).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
  expect(await layout('es')).toEqual([['A', '一上']]);
});

test('editing a deck can move it, and a blank name takes it out', async () => {
  const id = await deck('ja', '1', '一上');
  const input = { name: '1', lang: 'ja', showReading: true };
  await editDeck(id, { ...input, folder: '一下' });
  expect((await db.deck.get(id))?.folder).toBe('一下');
  await editDeck(id, { ...input, folder: '  ' });
  expect((await db.deck.get(id))?.folder).toBeUndefined();
});
