import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { DeckSummary } from '../data/decks';
import { startQuiz, type QuizState } from '../data/quizzes';
import { languageName } from '../domain/languages';
import { setPicked, usePicked } from '../lib/picked';
import { useAction } from '../lib/useAction';
import { ConfirmDialog } from './Dialog';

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
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [asking, setAsking] = useState(false);

  const chosen = decks.filter((d) => picked.has(d.id));
  const words = chosen.reduce((sum, d) => sum + d.words, 0);

  const start = () =>
    run(async () => {
      const ids = chosen.map((d) => d.id);
      if (!(await startQuiz(lang, ids))) return;
      setPicked(ids, false);
      await navigate(`/languages/${lang}/quiz`);
    });

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="dock">
        <p>
          {chosen.length === 0
            ? '勾選要測驗的範圍'
            : words === 0
              ? '選取的單字集還沒有單字'
              : `${chosen.length} 個單字集，共 ${words} 個單字`}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || words === 0 || !quiz}
          onClick={() => (quiz?.step === 'none' ? start() : setAsking(true))}
        >
          開始測驗
        </button>
      </div>
      {asking && (
        <ConfirmDialog
          title="開始新的測驗？"
          message={`${languageName(lang)}還有一個沒結束的測驗。開始新的之後，就不能再回去繼續那一個。其他語言的測驗不受影響。`}
          confirmLabel="開始新的"
          onConfirm={start}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
