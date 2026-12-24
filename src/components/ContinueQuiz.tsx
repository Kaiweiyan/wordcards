import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import type { QuizState } from '../data/quizzes';
import { quizProgress } from '../lib/quizProgress';

/** Opens the unfinished quiz of a language. */
export function ContinueQuiz({ lang, state }: { lang: string; state: QuizState }) {
  return (
    <Link className="continue" to={`/languages/${lang}/quiz`}>
      <span>
        <strong>{state.step === 'finished' ? '查看本輪統計' : '繼續測驗'}</strong>
        <span>{quizProgress(state)}</span>
      </span>
      <ArrowRight aria-hidden="true" />
    </Link>
  );
}
