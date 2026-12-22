// Theme and text size: per device, never synced (spec: 視覺設計).

export type Theme = 'system' | 'light' | 'dark';
export type TextSize = 'normal' | 'large' | 'larger';

export const themeNames: Record<Theme, string> = {
  system: '跟隨系統',
  light: '淺色',
  dark: '深色',
};
export const textSizeNames: Record<TextSize, string> = {
  normal: '標準',
  large: '大',
  larger: '特大',
};

function read<T extends string>(name: string, names: Record<T, string>, fallback: T): T {
  const value = localStorage.getItem(name);
  return value !== null && value in names ? (value as T) : fallback;
}

export const getTheme = () => read('theme', themeNames, 'system');
export const getTextSize = () => read('textSize', textSizeNames, 'normal');

/** The bar above the app takes its colour from here; matches --desk in styles.css. */
const DESK = { light: '#e3e9e7', dark: '#101a1c' };

export function applyAppearance(): void {
  const theme = getTheme();
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.textSize = getTextSize();
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = meta.media.includes('dark') ? 'dark' : 'light';
    meta.content = DESK[theme === 'system' ? own : theme];
  }
}

export function setTheme(theme: Theme): void {
  localStorage.setItem('theme', theme);
  applyAppearance();
}

export function setTextSize(size: TextSize): void {
  localStorage.setItem('textSize', size);
  applyAppearance();
}
