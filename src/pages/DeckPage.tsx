import { useLiveQuery } from 'dexie-react-hooks';
import { FileInput, Pencil, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CardForm } from '../components/CardForm';
import { DeckForm } from '../components/DeckForm';
import { ConfirmDialog } from '../components/Dialog';
import { LangTag } from '../components/LangTag';
import { LevelFilter, type LevelChoice } from '../components/LevelSummary';
import { PageHeader } from '../components/PageHeader';
import { Pitch } from '../components/Pitch';
import { addCards, deleteCard, editCard, listCards, searchCards } from '../data/cards';
import type { Card } from '../data/db';
import { deleteDeck, editDeck, getDeck, listDecks } from '../data/decks';
import { getLevels } from '../data/levels';
import { countRatings } from '../domain/stats';
import { ratingNames } from '../domain/types';
import { folderPath } from '../lib/folderPath';
import { useAction } from '../lib/useAction';

type Open =
  | { type: 'edit-deck' | 'delete-deck' | 'add-card' }
  | { type: 'edit-card' | 'delete-card'; card: Card };

export function DeckPage() {
  const { deckId = '' } = useParams();
  const navigate = useNavigate();
  const { run, error } = useAction();
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<LevelChoice[]>([]);
  const [open, setOpen] = useState<Open>();
  const data = useLiveQuery(async () => {
    const deck = await getDeck(deckId);
    return {
      deck,
      cards: deck ? await listCards(deckId) : [],
      levels: await getLevels(),
      decks: await listDecks(),
    };
  }, [deckId]);
  const shown = useMemo(() => {
    const found = searchCards(data?.cards ?? [], query);
    if (chosen.length === 0) return found;
    return found.filter((c) => chosen.includes(data?.levels.get(c.id) ?? 0));
  }, [data, query, chosen]);

  if (!data) return null;
  const { deck, cards, levels, decks } = data;
  if (!deck) {
    return (
      <main className="page">
        <PageHeader title="找不到這個單字集" back="/" />
        <p>它可能已經在其他裝置上刪除。</p>
      </main>
    );
  }
  const close = () => setOpen(undefined);

  return (
    <main className="page">
      <PageHeader title={deck.name} back={folderPath(deck.lang, deck.folder)}>
        <button
          type="button"
          className="icon-btn"
          aria-label="編輯單字集"
          onClick={() => setOpen({ type: 'edit-deck' })}
        >
          <Pencil aria-hidden="true" />
        </button>
      </PageHeader>

      <div className="deck-summary">
        <LangTag code={deck.lang} />
        <span>{cards.length} 個單字</span>
      </div>

      <div className="toolbar">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setOpen({ type: 'add-card' })}
        >
          <Plus aria-hidden="true" />
          新增單字
        </button>
        <Link className="btn" to={`/decks/${deck.id}/import`}>
          <FileInput aria-hidden="true" />
          批次匯入
        </Link>
      </div>

      {error && <p role="alert">{error}</p>}

      {cards.length === 0 ? (
        <p className="empty">還沒有單字。可以一個一個新增，或從 Excel 整批貼上。</p>
      ) : (
        <section>
          <LevelFilter
            counts={countRatings(cards.flatMap((c) => levels.get(c.id) ?? []))}
            total={cards.length}
            chosen={chosen}
            onChange={setChosen}
          />
          <label className="search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="搜尋單字"
              placeholder="搜尋中文、單字、讀音或提示"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {shown.length === 0 && (
            <p className="empty">
              {query.trim() ? `沒有符合「${query.trim()}」的單字` : '沒有符合這個熟悉度的單字'}
            </p>
          )}
          <ul className="words">
            {shown.map((card) => {
              const level = levels.get(card.id);
              return (
                <li key={card.id}>
                  <button type="button" onClick={() => setOpen({ type: 'edit-card', card })}>
                    <span className="word-zh">
                      {card.zh}
                      {(card.pos || card.hint) && (
                        <small>{[card.pos, card.hint].filter(Boolean).join('・')}</small>
                      )}
                    </span>
                    <span className="word-term" lang={deck.lang}>
                      {card.reading && (
                        <small>
                          <Pitch text={card.reading} accent={card.accent} />
                        </small>
                      )}
                      <Pitch text={card.term} accent={card.reading ? undefined : card.accent} />
                    </span>
                    <span className={level ? `word-level level-${level}` : 'word-level'}>
                      {level ? ratingNames[level] : '未測驗'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {open?.type === 'edit-deck' && (
        <DeckForm
          deck={deck}
          decks={decks}
          onSave={(input) => editDeck(deck.id, input)}
          onDelete={() => setOpen({ type: 'delete-deck' })}
          onClose={close}
        />
      )}
      {open?.type === 'delete-deck' && (
        <ConfirmDialog
          title={`刪除「${deck.name}」？`}
          message={`裡面的 ${cards.length} 個單字會一起刪除，其他裝置同步後也會刪除。`}
          confirmLabel="刪除單字集"
          danger
          onConfirm={() =>
            run(async () => {
              await deleteDeck(deck.id);
              await navigate(folderPath(deck.lang, deck.folder), { replace: true });
            })
          }
          onClose={close}
        />
      )}
      {open?.type === 'add-card' && (
        <CardForm
          deck={deck}
          cards={cards}
          onSave={(input) => addCards(deck.id, [input])}
          onClose={close}
        />
      )}
      {open?.type === 'edit-card' && (
        <CardForm
          deck={deck}
          card={open.card}
          cards={cards}
          onSave={(input) => editCard(open.card.id, input)}
          onDelete={() => setOpen({ type: 'delete-card', card: open.card })}
          onClose={close}
        />
      )}
      {open?.type === 'delete-card' && (
        <ConfirmDialog
          title={`刪除「${open.card.term}」？`}
          message="其他裝置同步後也會刪除。"
          confirmLabel="刪除單字"
          danger
          onConfirm={() =>
            run(async () => {
              await deleteCard(open.card.id);
              close();
            })
          }
          onClose={close}
        />
      )}
    </main>
  );
}
