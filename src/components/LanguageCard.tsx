import { ChevronRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { sumLevels, type DeckSummary } from '../data/decks';
import type { QuizState } from '../data/quizzes';
import { DEFAULT_HUE, findLanguage, languageName } from '../domain/languages';
import { quizProgress } from '../lib/quizProgress';
import { LevelBar } from './LevelSummary';
import { Ring } from './Ring';

interface Props {
  lang: string;
  decks: DeckSummary[];
  /** its unfinished quiz, which threads the ring through the card */
  quiz?: QuizState;
}

export function LanguageCard({ lang, decks, quiz }: Props) {
  const words = decks.reduce((sum, d) => sum + d.words, 0);
  return (
    <li
      className="deck language"
      data-threaded={quiz ? true : undefined}
      style={{ '--hue': findLanguage(lang)?.hue ?? DEFAULT_HUE } as CSSProperties}
    >
      <Ring className="deck-ring" />
      <div className="deck-card">
        <Link to={`/languages/${lang}`}>
          <span className="hole" aria-hidden="true" />
          <span className="deck-name">{languageName(lang)}</span>
          <span className="deck-meta">
            {decks.length} 個單字集，{words} 個單字
          </span>
          <ChevronRight className="chevron" aria-hidden="true" />
          {quiz && <span className="deck-quiz">測驗：{quizProgress(quiz)}</span>}
          {words > 0 && <LevelBar counts={sumLevels(decks)} total={words} />}
        </Link>
      </div>
    </li>
  );
}
