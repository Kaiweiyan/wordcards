import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { DeckSummary } from '../data/decks';
import { getQuizState, startQuiz } from '../data/quizzes';
import { clearPicked, usePicked } from '../lib/picked';
import { useAction } from '../lib/useAction';
import { ConfirmDialog } from './Dialog';

/** Starts a quiz with every ticked deck, in whichever language. */
export function StartDock({ decks }: { decks: DeckSummary[] }) {
  const picked = usePicked();
  const quiz = useLiveQuery(getQuizState);
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [asking, setAsking] = useState(false);

  const chosen = decks.filter((d) => picked.has(d.id));
  const words = chosen.reduce((sum, d) => sum + d.words, 0);

  const start = () =>
    run(async () => {
      if (!(await startQuiz(chosen.map((d) => d.id)))) return;
      clearPicked();
      await navigate('/quiz');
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
          message="還有一個沒結束的測驗。開始新的之後，就不能再回去繼續那一個。"
          confirmLabel="開始新的"
          onConfirm={start}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
