import { ChevronRight } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { sumLevels, type DeckSummary } from '../data/decks';
import { DEFAULT_HUE, findLanguage } from '../domain/languages';
import { LevelBar } from './LevelSummary';

interface Props {
  /** gives the folder its colour */
  lang: string;
  name: string;
  to: string;
  decks: DeckSummary[];
  /** one more line under the name */
  note?: ReactNode;
  /** a checkbox beside the name */
  tick?: ReactNode;
}

/** Looks like a paper folder: anything that holds decks, unlike the decks themselves. */
export function FolderTile({ lang, name, to, decks, note, tick }: Props) {
  const words = decks.reduce((sum, d) => sum + d.words, 0);
  return (
    <li
      className="folder"
      style={{ '--hue': findLanguage(lang)?.hue ?? DEFAULT_HUE } as CSSProperties}
    >
      <div className="folder-front">
        {tick}
        <Link to={to}>
          <span className="deck-name">{name}</span>
          <span className="deck-meta">
            {decks.length} 個單字集，{words} 個單字
          </span>
          <ChevronRight className="chevron" aria-hidden="true" />
          {note && <span className="folder-note">{note}</span>}
          {words > 0 && <LevelBar counts={sumLevels(decks)} total={words} />}
        </Link>
      </div>
    </li>
  );
}
