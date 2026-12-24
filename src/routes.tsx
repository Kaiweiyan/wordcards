import { Navigate, type RouteObject } from 'react-router';
import { DeckPage } from './pages/DeckPage';
import { HomePage } from './pages/HomePage';
import { ImportPage } from './pages/ImportPage';
import { LanguagePage } from './pages/LanguagePage';
import { QuizPage } from './pages/QuizPage';
import { SettingsPage } from './pages/SettingsPage';
import { WeakWordsPage } from './pages/WeakWordsPage';

export const routes: RouteObject[] = [
  { path: '/', element: <HomePage /> },
  { path: '/languages/:lang', element: <LanguagePage /> },
  { path: '/decks/:deckId', element: <DeckPage /> },
  { path: '/decks/:deckId/import', element: <ImportPage /> },
  { path: '/languages/:lang/quiz', element: <QuizPage /> },
  { path: '/languages/:lang/weak', element: <WeakWordsPage /> },
  { path: '/settings', element: <SettingsPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
];
