import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import type { DeckSummary } from '../data/decks';
import { setPicked, usePicked } from '../lib/picked';
import { LevelBar } from './LevelSummary';
import { Ring } from './Ring';

/** A deck that can be ticked for the next quiz. */
export function PickCard({ deck }: { deck: DeckSummary }) {
  const picked = usePicked().has(deck.id);
  return (
    <li className="deck" data-threaded={picked ? true : undefined}>
      <Ring className="deck-ring" />
      <div className="deck-card">
        <input
          type="checkbox"
          className="hole"
          aria-label={`選取${deck.name}`}
          checked={picked}
          onChange={() => setPicked([deck.id], !picked)}
        />
        <Link to={`/decks/${deck.id}`}>
          <span className="deck-name">{deck.name}</span>
          <span className="deck-meta">{deck.words} 個單字</span>
          <ChevronRight className="chevron" aria-hidden="true" />
          {deck.words > 0 && <LevelBar counts={deck.levels} total={deck.words} />}
        </Link>
      </div>
    </li>
  );
}
