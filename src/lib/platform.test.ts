import { expect, test } from 'vitest';
import { isIOS } from './platform';

test('an iPad that calls itself a Mac still counts as iOS', () => {
  const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15';
  expect(isIOS({ userAgent, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
  expect(isIOS({ userAgent, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
});
