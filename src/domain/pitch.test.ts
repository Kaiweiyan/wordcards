import { expect, test } from 'vitest';
import { ACCENT_PATTERN, cleanAccent, pitchOf } from './pitch';

/** High parts in brackets, `'` where the voice drops. */
const draw = (text: string, accent: string) =>
  pitchOf(text, accent)
    ?.map((m) => (m.high ? `[${m.text}]` : m.text) + (m.drop ? "'" : ''))
    .join('');

test('marks the high part for each kind of accent', () => {
  expect(draw('みなみ', '0')).toBe('み[な][み]');
  expect(draw('かぞく', '1')).toBe("[か]'ぞく");
  expect(draw('いたい', '2')).toBe("い[た]'い");
  expect(draw('まち', '2')).toBe("ま[ち]'");
  expect(draw('せ', '1,0')).toBe("[せ]'");
  expect(draw('せ', '0')).toBe('せ');
});

test('counts small kana with the one before, and っ, ー and ん on their own', () => {
  expect(draw('りょうしん', '1')).toBe("[りょ]'うしん");
  expect(draw('けっこんしき', '3')).toBe("け[っ][こ]'んしき");
  expect(draw('エレベーター', '3')).toBe("エ[レ][ベ]'ーター");
  expect(draw('スティーブ・ジョブズ', '5')).toBe("ス[ティ][ー][ブ][・][ジョ]'ブズ");
});

test('only kana can be marked', () => {
  expect(pitchOf('町', '2')).toBeUndefined();
  expect(pitchOf('まち', '')).toBeUndefined();
});

test('accepts what a Japanese or Chinese keyboard types', () => {
  expect(cleanAccent(' １、０ ')).toBe('1,0');
  expect(cleanAccent('3, 2')).toBe('3,2');
  expect(cleanAccent('0')).toBe('0');
  expect(cleanAccent(' ')).toBeUndefined();
  const valid = (text: string) => new RegExp(`^(?:${ACCENT_PATTERN})$`, 'v').test(text);
  expect(['0', '１、０', '3, 2'].every(valid)).toBe(true);
  expect(['a', '1,', '-1'].some(valid)).toBe(false);
});
