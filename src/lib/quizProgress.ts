import type { QuizState } from '../data/quizzes';

/** How far a quiz is, in words. */
export function quizProgress(state: QuizState): string {
  if (state.step === 'card') {
    return `第 ${state.round.number} 輪，${state.index + 1} / ${state.round.cardIds.length}`;
  }
  return state.step === 'finished' ? `第 ${state.round.number} 輪已完成` : '等待其他裝置的資料';
}
