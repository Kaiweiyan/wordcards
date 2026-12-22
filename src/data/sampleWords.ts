// English words for trying the app before adding your own (spec: 使用流程).

import { putRecords } from './records';

/** Fixed, so adding them on two devices does not make two decks after syncing. */
const SAMPLE_DECK_ID = 'sample-en';

/** [zh, term, hint?] */
const words: [string, string, string?][] = [
  ['圖書館', 'library', '不是書店'],
  ['書店', 'bookstore'],
  ['蘋果', 'apple'],
  ['早餐', 'breakfast'],
  ['天氣', 'weather'],
  ['機場', 'airport'],
  ['行李', 'luggage', '英式常用'],
  ['行李', 'baggage', '美式常用'],
  ['鄰居', 'neighbor'],
  ['習慣', 'habit'],
  ['借入', 'borrow', '向別人借'],
  ['借出', 'lend', '借給別人'],
  ['必要的', 'necessary'],
  ['立刻', 'immediately'],
  ['經驗', 'experience'],
  ['環境', 'environment'],
  ['節奏', 'rhythm'],
  ['冰淇淋', 'ice cream'],
  ['期待', 'look forward to', '片語'],
  ['國際化', 'internationalization', '很長的單字'],
];

export async function addSampleWords(): Promise<void> {
  const now = Date.now();
  await putRecords('deck', [
    { id: SAMPLE_DECK_ID, name: '英文範例', lang: 'en', showReading: false, createdAt: now },
  ]);
  await putRecords(
    'card',
    words.map(([zh, term, hint], i) => ({
      id: `${SAMPLE_DECK_ID}-${i}`,
      deckId: SAMPLE_DECK_ID,
      zh,
      term,
      hint,
      createdAt: now + i,
    })),
  );
}
