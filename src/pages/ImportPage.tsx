import { useLiveQuery } from 'dexie-react-hooks';
import { FileUp } from 'lucide-react';
import { useMemo, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { addCards, listCards } from '../data/cards';
import { getDeck } from '../data/decks';
import { useAction } from '../lib/useAction';
import { decodeUtf8, readImport, type ImportRow } from '../transfer/csv';

/** Enough to check the columns without slowing down a phone. */
const PREVIEW_ROWS = 200;

export function ImportPage() {
  const { deckId = '' } = useParams();
  const navigate = useNavigate();
  const { run, busy, error } = useAction();
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState('');
  const [withDuplicates, setWithDuplicates] = useState(false);
  const data = useLiveQuery(async () => {
    const deck = await getDeck(deckId);
    return { deck, cards: deck ? await listCards(deckId) : [] };
  }, [deckId]);
  const rows = useMemo(
    () => (data?.deck ? readImport(text, data.deck, data.cards) : []),
    [text, data],
  );

  if (!data) return null;
  const { deck } = data;
  if (!deck) return <PageHeader title="找不到這個單字集" back="/" />;

  const errors = rows.filter((r) => r.error).length;
  const duplicates = rows.filter((r) => r.duplicate).length;
  const words = rows.flatMap((r) => (r.word && (withDuplicates || !r.duplicate) ? [r.word] : []));
  // Rows that need attention first, so they are not hidden below the limit.
  const preview = [...rows.filter((r) => r.error), ...rows.filter((r) => !r.error)];

  async function readFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setText(decodeUtf8(await file.arrayBuffer()));
      setFileError('');
    } catch {
      setFileError(
        '這個檔案不是 UTF-8。請在 Excel 另存新檔，選「CSV UTF-8（逗號分隔）」再試一次。',
      );
    }
  }

  return (
    <main className="page">
      <PageHeader title="批次匯入" back={`/decks/${deck.id}`} />
      <p>
        匯入到「{deck.name}」。每行一個單字，欄位順序是
        <strong>{deck.showReading ? '中文、單字、讀音、提示' : '中文、單字、提示'}</strong>
        ，可以直接從 Excel 複製貼上。
      </p>

      <label className="field">
        貼上內容
        <textarea
          rows={7}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder={
            deck.showReading
              ? '圖書館,図書館,としょかん\n貓,猫,ねこ'
              : '馬鈴薯,la papa,拉丁美洲用法\n桌子,la mesa'
          }
        />
      </label>
      <label className="btn file-btn">
        <FileUp aria-hidden="true" />
        選擇 CSV 檔
        <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={readFile} />
      </label>
      {fileError && <p role="alert">{fileError}</p>}

      {rows.length > 0 && (
        <section>
          <h2>預覽</h2>
          <p className="import-summary" role="status">
            {words.length} 個可以匯入
            {duplicates > 0 && `，${duplicates} 個重複`}
            {errors > 0 && `，${errors} 行有問題`}
          </p>
          {duplicates > 0 && (
            <label className="check">
              <input
                type="checkbox"
                checked={withDuplicates}
                onChange={(e) => setWithDuplicates(e.target.checked)}
              />
              <span>重複的也要匯入</span>
            </label>
          )}
          <ul className="words import-rows">
            {preview.slice(0, PREVIEW_ROWS).map((row) => (
              <PreviewRow key={row.line} row={row} lang={deck.lang} skip={!withDuplicates} />
            ))}
          </ul>
          {rows.length > PREVIEW_ROWS && (
            <p className="muted">還有 {rows.length - PREVIEW_ROWS} 行沒有顯示</p>
          )}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <div className="dock">
          <p>{errors > 0 ? '有問題的行不會匯入' : '確認內容後匯入'}</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || words.length === 0}
            onClick={() =>
              run(async () => {
                await addCards(deck.id, words);
                await navigate(`/decks/${deck.id}`, { replace: true });
              })
            }
          >
            匯入 {words.length} 個
          </button>
        </div>
      )}
    </main>
  );
}

function PreviewRow({ row, lang, skip }: { row: ImportRow; lang: string; skip: boolean }) {
  if (!row.word) {
    return (
      <li className="row-error">
        <span className="word-zh">
          {row.cells.join('、')}
          <small>
            第 {row.line} 行：{row.error}
          </small>
        </span>
      </li>
    );
  }
  return (
    <li className={row.duplicate && skip ? 'row-skip' : undefined}>
      <span className="word-zh">
        {row.word.zh}
        {row.word.hint && <small>{row.word.hint}</small>}
        {row.duplicate && <small>{skip ? '重複，略過' : '重複'}</small>}
      </span>
      <span className="word-term" lang={lang}>
        {row.word.reading && <small>{row.word.reading}</small>}
        {row.word.term}
      </span>
    </li>
  );
}
