import { useId, useState, type FormEvent } from 'react';
import type { Deck } from '../data/db';
import { foldersOf, type DeckInput } from '../data/decks';
import { findLanguage, languages } from '../domain/languages';
import { useAction } from '../lib/useAction';
import { Dialog } from './Dialog';

interface Props {
  deck?: Deck;
  /** the language a new deck starts with */
  lang?: string;
  /** the folder a new deck starts in */
  folder?: string;
  /** every deck, to offer the folders there are */
  decks: Deck[];
  onSave: (input: DeckInput) => Promise<unknown>;
  onDelete?: () => void;
  onClose: () => void;
}

export function DeckForm({
  deck,
  lang: startLang = languages[0].code,
  folder: startFolder = '',
  decks,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [name, setName] = useState(deck?.name ?? '');
  const [lang, setLang] = useState(deck?.lang ?? startLang);
  const [folder, setFolder] = useState(deck ? (deck.folder ?? '') : startFolder);
  const folderListId = useId();
  const [showReading, setShowReading] = useState(
    deck?.showReading ?? findLanguage(startLang)?.showReading ?? false,
  );
  const { run, busy, error } = useAction();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    void run(async () => {
      await onSave({ name, lang, showReading, folder });
      onClose();
    });
  }

  return (
    <Dialog title={deck ? '編輯單字集' : '新增單字集'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          名稱
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：日文 N5"
            autoFocus={!deck}
          />
        </label>
        <label className="field">
          語言
          <select
            value={lang}
            onChange={(e) => {
              setLang(e.target.value);
              if (!deck) setShowReading(findLanguage(e.target.value)?.showReading ?? false);
            }}
          >
            {!findLanguage(lang) && <option value={lang}>{lang}</option>}
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          資料夾（選填）
          <input
            list={folderListId}
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            placeholder="例如：一上"
            autoComplete="off"
          />
          <datalist id={folderListId}>
            {foldersOf(decks.filter((d) => d.lang === lang)).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={showReading}
            onChange={(e) => setShowReading(e.target.checked)}
          />
          <span>
            使用「讀音」欄位
            <small>例如日文的假名，顯示答案時放在單字上方</small>
          </span>
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions">
          {onDelete && (
            <button type="button" className="btn btn-danger-quiet push" onClick={onDelete}>
              刪除
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            儲存
          </button>
        </div>
      </form>
    </Dialog>
  );
}
