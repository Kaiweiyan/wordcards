import { ChevronRight } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import type { DeckSummary } from '../data/decks';
import type { Counts } from '../domain/stats';
import { setPicked, usePicked } from '../lib/picked';
import { LevelBar } from './LevelSummary';
import { Ring } from './Ring';

interface Props {
  name: string;
  to: string;
  /** what ticking the hole chooses: one deck, or every deck of a language */
  decks: DeckSummary[];
  /** colours the card, for languages */
  hue?: number;
  children: ReactNode;
}

export function PickCard({ name, to, decks, hue, children }: Props) {
  const picked = usePicked();
  const count = decks.filter((d) => picked.has(d.id)).length;
  const all = count === decks.length;
  const words = decks.reduce((sum, d) => sum + d.words, 0);
  const levels: Counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const deck of decks) {
    for (const r of [1, 2, 3, 4] as const) levels[r] += deck.levels[r];
  }

  return (
    <li
      className={hue === undefined ? 'deck' : 'deck language'}
      style={hue === undefined ? undefined : ({ '--hue': hue } as CSSProperties)}
    >
      <Ring className="deck-ring" />
      <div className="deck-card">
        <input
          type="checkbox"
          className="hole"
          aria-label={`選取${name}`}
          checked={all}
          ref={(input) => {
            if (input) input.indeterminate = count > 0 && !all;
          }}
          onChange={() =>
            setPicked(
              decks.map((d) => d.id),
              !all,
            )
          }
        />
        <Link to={to}>
          <span className="deck-name">{name}</span>
          <span className="deck-meta">{children}</span>
          <ChevronRight className="chevron" aria-hidden="true" />
          {words > 0 && <LevelBar counts={levels} total={words} />}
        </Link>
      </div>
    </li>
  );
}
