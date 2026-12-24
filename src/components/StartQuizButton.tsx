import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { QuizState } from '../data/quizzes';
import { languageName } from '../domain/languages';
import { useAction } from '../lib/useAction';
import { ConfirmDialog } from './Dialog';

interface Props {
  lang: string;
  label: string;
  /** the language's quiz, once known */
  quiz?: QuizState;
  disabled: boolean;
  /** Returns false when there turned out to be nothing to start. */
  onStart: () => Promise<boolean>;
}

/** Asks before replacing an unfinished quiz, then opens the new one. */
export function StartQuizButton({ lang, label, quiz, disabled, onStart }: Props) {
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [asking, setAsking] = useState(false);

  const start = () =>
    run(async () => {
      if (await onStart()) await navigate(`/languages/${lang}/quiz`);
    });

  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || disabled || !quiz}
        onClick={() => (quiz?.step === 'none' ? start() : setAsking(true))}
      >
        {label}
      </button>
      {error && <p role="alert">{error}</p>}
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
