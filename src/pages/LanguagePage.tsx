import { useLiveQuery } from 'dexie-react-hooks';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { DeckForm } from '../components/DeckForm';
import { PageHeader } from '../components/PageHeader';
import { PickCard } from '../components/PickCard';
import { StartDock } from '../components/StartDock';
import { addDeck, summarizeDecks } from '../data/decks';
import { languageName } from '../domain/languages';
import { setPicked, usePicked } from '../lib/picked';

export function LanguagePage() {
  const { lang = '' } = useParams();
  const all = useLiveQuery(summarizeDecks);
  const picked = usePicked();
  const [adding, setAdding] = useState(false);
  if (!all) return null;

  const decks = all.filter((d) => d.lang === lang);
  const allPicked = decks.every((d) => picked.has(d.id));

  return (
    <main className="page page-home">
      <PageHeader title={languageName(lang)} back="/" />
      <section>
        <div className="section-head">
          <h2>單字集</h2>
          {decks.length > 1 && (
            <button
              type="button"
              className="text-btn"
              onClick={() =>
                setPicked(
                  decks.map((d) => d.id),
                  !allPicked,
                )
              }
            >
              {allPicked ? '取消全選' : '全選'}
            </button>
          )}
          <button type="button" className="btn btn-small" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            新增
          </button>
        </div>
        {decks.length === 0 && <p className="empty">這個語言還沒有單字集。</p>}
        <ul className="decks">
          {decks.map((deck) => (
            <PickCard key={deck.id} name={deck.name} to={`/decks/${deck.id}`} decks={[deck]}>
              {deck.words} 個單字
            </PickCard>
          ))}
        </ul>
      </section>
      {all.length > 0 && <StartDock decks={all} />}
      {adding && <DeckForm lang={lang} onSave={addDeck} onClose={() => setAdding(false)} />}
    </main>
  );
}
