import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { CardInput } from '../data/cards';
import type { Card, Deck } from '../data/db';
import { hasConjugation, persons } from '../domain/conjugation';
import { ACCENT_PATTERN } from '../domain/pitch';
import { wordKey } from '../domain/words';
import { useAction } from '../lib/useAction';
import { Dialog } from './Dialog';
import { WordHistory } from './WordHistory';

interface Props {
  deck: Deck;
  card?: Card;
  /** the words already in the deck, to warn about repeats */
  cards: Card[];
  onSave: (input: CardInput) => Promise<unknown>;
  onDelete?: () => void;
  onClose: () => void;
}

const empty = { zh: '', term: '', reading: '', hint: '', pos: '', accent: '' };

/** Adding keeps the form open for the next word; editing closes it. */
export function CardForm({ deck, card, cards, onSave, onDelete, onClose }: Props) {
  const [input, setInput] = useState({ ...empty, ...card });
  const [forms, setForms] = useState(card?.forms ?? []);
  const [added, setAdded] = useState('');
  const first = useRef<HTMLInputElement>(null);
  const { run, busy, error } = useAction();

  const keys = useMemo(
    () => new Set(cards.filter((c) => c.id !== card?.id).map((c) => wordKey(deck.lang, c))),
    [cards, card, deck.lang],
  );
  const posListId = useId();
  const usedPos = useMemo(() => [...new Set(cards.flatMap((c) => c.pos ?? []))], [cards]);
  const ready = input.zh.trim() !== '' && input.term.trim() !== '';
  const repeated = ready && keys.has(wordKey(deck.lang, input));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    void run(async () => {
      const { zh, term, reading, hint, pos, accent } = input;
      await onSave({ zh, term, reading, hint, pos, accent, forms });
      if (card) return onClose();
      setAdded(term.trim());
      setInput(empty);
      setForms([]);
      first.current?.focus();
    });
  }

  const field = (name: keyof typeof empty) => ({
    value: input[name],
    onChange: (e: { target: { value: string } }) => setInput({ ...input, [name]: e.target.value }),
    autoComplete: 'off',
  });

  return (
    <Dialog title={card ? '編輯單字' : '新增單字'} onClose={onClose}>
      {card && <WordHistory cardId={card.id} />}
      <form className="form" onSubmit={submit}>
        <label className="field">
          中文
          <input ref={first} {...field('zh')} autoFocus={!card} />
        </label>
        <label className="field">
          單字
          <input lang={deck.lang} autoCapitalize="off" spellCheck={false} {...field('term')} />
        </label>
        {(deck.showReading || input.reading) && (
          <label className="field">
            讀音（選填）
            <input lang={deck.lang} autoCapitalize="off" {...field('reading')} />
          </label>
        )}
        {(deck.lang === 'ja' || input.accent) && (
          <label className="field">
            重音（選填）
            <input
              inputMode="decimal"
              placeholder="例如 0 或 1,0"
              pattern={ACCENT_PATTERN}
              title="請填數字，兩種以上用逗號分隔，例如 1,0"
              {...field('accent')}
            />
          </label>
        )}
        <label className="field">
          詞性（選填）
          <input list={posListId} {...field('pos')} />
          <datalist id={posListId}>
            {usedPos.map((pos) => (
              <option key={pos} value={pos} />
            ))}
          </datalist>
        </label>
        {(hasConjugation(deck.lang) || card?.forms) && (
          <details open={card?.forms !== undefined}>
            <summary>人稱變化（動詞選填）</summary>
            <div className="form-persons">
              {persons.map((person, i) => (
                <label key={person} className="field" lang={deck.lang}>
                  {person}
                  <input
                    autoCapitalize="off"
                    autoComplete="off"
                    spellCheck={false}
                    value={forms[i] ?? ''}
                    onChange={(e) =>
                      setForms(persons.map((_, j) => (j === i ? e.target.value : (forms[j] ?? ''))))
                    }
                  />
                </label>
              ))}
            </div>
          </details>
        )}
        <label className="field">
          提示（選填）
          <input {...field('hint')} />
        </label>
        <p className="form-status" role="status">
          {repeated ? '這個單字集已經有相同的單字' : added && `已新增「${added}」，可以繼續輸入`}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions">
          {onDelete && (
            <button type="button" className="btn btn-danger-quiet push" onClick={onDelete}>
              刪除
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {card ? '取消' : '完成'}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
            {card ? '儲存' : '新增'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
