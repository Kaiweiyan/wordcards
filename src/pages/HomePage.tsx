import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { DeckForm } from '../components/DeckForm';
import { PickCard } from '../components/PickCard';
import { StartDock } from '../components/StartDock';
import { addDeck, summarizeDecks, type DeckInput } from '../data/decks';
import { getQuizState, type QuizState } from '../data/quizzes';
import { addSampleWords } from '../data/sampleWords';
import { DEFAULT_HUE, findLanguage, languageName } from '../domain/languages';
import { applyUpdate, useUpdateReady } from '../lib/appUpdate';
import { isIOS, isStandalone } from '../lib/platform';
import { useAction } from '../lib/useAction';
import { useSyncStatus } from '../sync/controller';

/** Languages, each opening its own decks. */
export function HomePage() {
  const decks = useLiveQuery(summarizeDecks);
  const quiz = useLiveQuery(getQuizState);
  const updateReady = useUpdateReady();
  const wrongKey = useSyncStatus().error === 'key';
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [adding, setAdding] = useState(false);

  // In the order each language was first used.
  const languages = [...new Set(decks?.map((d) => d.lang))];

  async function add(input: DeckInput) {
    await addDeck(input);
    await navigate(`/languages/${input.lang}`);
  }

  return (
    <main className="page page-home">
      <header className="page-header">
        <h1 className="wordmark">
          <span className="wordmark-ring" aria-hidden="true" />
          WordCards
        </h1>
        <Link className="icon-btn" to="/settings" aria-label="設定">
          <Settings aria-hidden="true" />
        </Link>
      </header>

      {updateReady && (
        <div className="notice" role="status">
          <span>有新版本可以使用</span>
          <button type="button" className="btn btn-small" onClick={() => applyUpdate()}>
            更新
          </button>
        </div>
      )}
      {wrongKey && (
        <div className="notice notice-warn" role="status">
          <span>同步金鑰不正確，這台裝置已停止同步</span>
          <Link className="btn btn-small" to="/settings">
            檢查金鑰
          </Link>
        </div>
      )}
      {isIOS() && !isStandalone() && (
        <p className="notice" role="note">
          請先安裝再使用：點 Safari 的分享按鈕，選「加入主畫面」，再從主畫面開啟。在 Safari
          分頁裡新增的資料不會帶到安裝後的 app。
        </p>
      )}

      {quiz && quiz.step !== 'none' && <ContinueQuiz state={quiz} />}

      <section>
        <div className="section-head">
          <h2>語言</h2>
          <button type="button" className="btn btn-small" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            新增單字集
          </button>
        </div>

        {decks?.length === 0 && (
          <div className="empty">
            <p>建立第一個單字集，把想記的單字放進來。</p>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => run(addSampleWords)}
            >
              先用 20 個英文範例試試
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <ul className="decks">
          {languages.map((lang) => {
            const own = decks!.filter((d) => d.lang === lang);
            return (
              <PickCard
                key={lang}
                name={languageName(lang)}
                to={`/languages/${lang}`}
                decks={own}
                hue={findLanguage(lang)?.hue ?? DEFAULT_HUE}
              >
                {own.length} 個單字集，{own.reduce((sum, d) => sum + d.words, 0)} 個單字
              </PickCard>
            );
          })}
        </ul>
      </section>

      {decks && decks.length > 0 && <StartDock decks={decks} />}
      {adding && <DeckForm onSave={add} onClose={() => setAdding(false)} />}
    </main>
  );
}

function ContinueQuiz({ state }: { state: Exclude<QuizState, { step: 'none' }> }) {
  return (
    <Link className="continue" to="/quiz">
      <span>
        <strong>{state.step === 'finished' ? '查看本輪統計' : '繼續測驗'}</strong>
        <span>
          {state.step === 'waiting' && '等待其他裝置的資料'}
          {state.step === 'finished' && `第 ${state.round.number} 輪已完成`}
          {state.step === 'card' &&
            `第 ${state.round.number} 輪，${state.index + 1} / ${state.round.cardIds.length}`}
        </span>
      </span>
      <ArrowRight aria-hidden="true" />
    </Link>
  );
}
