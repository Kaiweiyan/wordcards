import type { CSSProperties } from 'react';
import { DEFAULT_HUE, findLanguage, languageName } from '../domain/languages';

export function LangTag({ code }: { code: string }) {
  const hue = findLanguage(code)?.hue ?? DEFAULT_HUE;
  return (
    <span className="lang-tag" style={{ '--hue': hue } as CSSProperties}>
      {languageName(code)}
    </span>
  );
}
