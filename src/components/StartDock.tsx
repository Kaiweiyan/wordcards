import type { DeckSummary } from '../data/decks';
import { startQuiz, type QuizState } from '../data/quizzes';
import { setPicked, usePicked } from '../lib/picked';
import { StartQuizButton } from './StartQuizButton';

interface Props {
  lang: string;
  /** every deck of the language */
  decks: DeckSummary[];
  /** the language's quiz, once known */
  quiz?: QuizState;
}

/** Starts a quiz with the ticked decks of one language. */
export function StartDock({ lang, decks, quiz }: Props) {
  const picked = usePicked();
  const chosen = decks.filter((d) => picked.has(d.id));
  const words = chosen.reduce((sum, d) => sum + d.words, 0);

  async function start() {
    const ids = chosen.map((d) => d.id);
    const started = await startQuiz(lang, ids);
    if (started) setPicked(ids, false);
    return started;
  }

  return (
    <div className="dock">
      <p>
        {chosen.length === 0
          ? '勾選要測驗的範圍'
          : words === 0
            ? '選取的單字集還沒有單字'
            : `${chosen.length} 個單字集，共 ${words} 個單字`}
      </p>
      <StartQuizButton
        lang={lang}
        label="開始測驗"
        quiz={quiz}
        disabled={words === 0}
        onStart={start}
      />
    </div>
  );
}
