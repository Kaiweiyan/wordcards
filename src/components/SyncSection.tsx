import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { db } from '../data/db';
import { removeSyncKey, setSyncKey, syncNow, useSyncStatus } from '../sync/controller';
import { countPending, type SyncErrorKind } from '../sync/sync';
import { useAction } from '../lib/useAction';
import { ConfirmDialog, Dialog } from './Dialog';
import { exportBackup } from './exportBackup';

const errorText: Record<SyncErrorKind, string> = {
  key: '同步金鑰不正確，請重新輸入',
  offline: '目前連不上網路，稍後會自動重試',
  server: '同步服務暫時有問題，稍後會自動重試',
};

const timeFormat = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' });

export function SyncSection() {
  const local = useLiveQuery(async () => ({
    connected: !!(await db.local.get('key')),
    synced: !!(await db.local.get('lastSyncAt')),
    lastSyncAt: (await db.local.get('lastSyncAt'))?.value as number | undefined,
    hasWords: (await db.deck.count()) > 0,
    pending: await countPending(),
  }));
  const status = useSyncStatus();
  const [key, setKey] = useState('');
  const [dialog, setDialog] = useState<'first' | 'remove'>();
  const [backedUp, setBackedUp] = useState(false);
  const { run, error } = useAction();
  if (!local) return null;

  const editing = !local.connected || status.error === 'key';
  const connect = () => {
    setDialog(undefined);
    void run(async () => {
      await setSyncKey(key.trim());
      setKey('');
    });
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    if (!local?.synced && local?.hasWords && !backedUp) setDialog('first');
    else connect();
  }

  return (
    <section className="panel">
      <h2>同步</h2>
      {editing && (
        <form className="form" onSubmit={submit}>
          <p className="muted">在每台裝置貼上同一組金鑰，單字和測驗進度就會自動同步。</p>
          <label className="field">
            同步金鑰
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!key.trim() || status.running}
          >
            {status.running ? '連接中' : '開始同步'}
          </button>
        </form>
      )}
      {local.connected && (
        <>
          {!editing && (
            <dl className="facts" role="status">
              <dt>狀態</dt>
              <dd>{status.running ? '同步中' : status.error ? '未完成' : '已連接'}</dd>
              <dt>上次同步</dt>
              <dd>{local.lastSyncAt ? timeFormat.format(local.lastSyncAt) : '還沒有同步過'}</dd>
              <dt>尚未同步</dt>
              <dd>{local.pending} 筆</dd>
            </dl>
          )}
          {status.error && <p role="alert">{errorText[status.error]}</p>}
          <div className="toolbar">
            {!editing && (
              <button
                type="button"
                className="btn"
                disabled={status.running}
                onClick={() => syncNow()}
              >
                立即同步
              </button>
            )}
            <button type="button" className="text-btn" onClick={() => setDialog('remove')}>
              停止在這台裝置同步
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {backedUp && !local.connected && (
        <p role="status">備份已匯出。確認檔案存好後，再按「開始同步」。</p>
      )}

      {dialog === 'first' && (
        <Dialog title="先匯出備份？" onClose={() => setDialog(undefined)}>
          <p>第一次同步會把這台裝置和其他裝置的單字合併。先存一份備份，有問題時可以還原。</p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={connect}>
              直接同步
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                run(async () => {
                  await exportBackup();
                  setBackedUp(true);
                  setDialog(undefined);
                }, '無法匯出備份，請再試一次')
              }
            >
              匯出備份
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'remove' && (
        <ConfirmDialog
          title="停止同步？"
          message="這台裝置的單字會保留，但不再和其他裝置同步。之後可以重新輸入金鑰。"
          confirmLabel="停止同步"
          onConfirm={() =>
            run(async () => {
              await removeSyncKey();
              setDialog(undefined);
            })
          }
          onClose={() => setDialog(undefined)}
        />
      )}
    </section>
  );
}
