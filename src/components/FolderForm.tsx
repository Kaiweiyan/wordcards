import { useState, type FormEvent } from 'react';
import { cleanFolder, type DeckSummary } from '../data/decks';
import { useAction } from '../lib/useAction';
import { Dialog } from './Dialog';

interface Props {
  /** the folder to edit; none makes a new one */
  folder?: string;
  /** every deck of the language */
  decks: DeckSummary[];
  onSave: (name: string, deckIds: string[]) => Promise<unknown>;
  onDelete?: () => void;
  onClose: () => void;
}

/** A folder exists as long as it holds a deck, so its decks are chosen together with its name. */
export function FolderForm({ folder, decks, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(folder ?? '');
  const [chosen, setChosen] = useState(
    () => new Set(folder ? decks.filter((d) => d.folder === folder).map((d) => d.id) : []),
  );
  const { run, busy, error } = useAction();

  const cleaned = cleanFolder(name);
  const taken = cleaned !== folder && decks.some((d) => d.folder === cleaned && cleaned);
  const ready = !!cleaned && chosen.size > 0;

  function toggle(id: string) {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    setChosen(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!cleaned || !ready) return;
    void run(async () => {
      await onSave(cleaned, [...chosen]);
      onClose();
    });
  }

  return (
    <Dialog title={folder ? '編輯資料夾' : '新增資料夾'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          名稱
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：一上"
            autoComplete="off"
            autoFocus={!folder}
          />
        </label>
        <fieldset className="folder-decks">
          <legend>放進資料夾的單字集</legend>
          {decks.map((deck) => (
            <label key={deck.id} className="check">
              <input
                type="checkbox"
                checked={chosen.has(deck.id)}
                onChange={() => toggle(deck.id)}
              />
              <span>
                {deck.name}
                {deck.folder && deck.folder !== folder && <small>目前在「{deck.folder}」</small>}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="form-status" role="status">
          {taken
            ? '已經有這個資料夾，選取的單字集會加進去'
            : chosen.size === 0 && '至少選一個單字集'}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="dialog-actions">
          {onDelete && (
            <button type="button" className="btn btn-danger-quiet push" onClick={onDelete}>
              解散
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
            儲存
          </button>
        </div>
      </form>
    </Dialog>
  );
}
