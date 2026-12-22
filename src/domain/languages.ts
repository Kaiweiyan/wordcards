export interface Language {
  /** standard language code, stored in `deck.lang` */
  code: string;
  name: string;
  /** whether new decks in this language start with the reading field on */
  showReading: boolean;
  /** hue of the language label */
  hue: number;
}

export const languages: Language[] = [
  { code: 'ja', name: '日文', showReading: true, hue: 350 },
  { code: 'es', name: '西班牙文', showReading: false, hue: 28 },
  { code: 'en', name: '英文', showReading: false, hue: 222 },
  { code: 'ko', name: '韓文', showReading: false, hue: 265 },
  { code: 'fr', name: '法文', showReading: false, hue: 240 },
  { code: 'de', name: '德文', showReading: false, hue: 45 },
  { code: 'it', name: '義大利文', showReading: false, hue: 130 },
  { code: 'pt', name: '葡萄牙文', showReading: false, hue: 160 },
  { code: 'nl', name: '荷蘭文', showReading: false, hue: 15 },
  { code: 'ru', name: '俄文', showReading: false, hue: 200 },
  { code: 'vi', name: '越南文', showReading: false, hue: 5 },
  { code: 'th', name: '泰文', showReading: false, hue: 290 },
  { code: 'id', name: '印尼文', showReading: false, hue: 330 },
  { code: 'la', name: '拉丁文', showReading: false, hue: 60 },
];

/** For a language that is not in the list. */
export const DEFAULT_HUE = 190;

export const findLanguage = (code: string) => languages.find((l) => l.code === code);

export const languageName = (code: string) => findLanguage(code)?.name ?? code;
