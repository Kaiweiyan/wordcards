import { Download, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useAction } from '../lib/useAction';
import {
  BackupError,
  previewRestore,
  readBackup,
  restoreBackup,
  type Backup,
  type RestoreCounts,
  type RestorePlan,
} from '../transfer/backup';
import { Dialog } from './Dialog';
import { exportBackup } from './exportBackup';

const sum = (...counts: RestoreCounts[]): RestoreCounts => ({
  added: counts.reduce((n, c) => n + c.added, 0),
  revived: counts.reduce((n, c) => n + c.revived, 0),
  replaced: counts.reduce((n, c) => n + c.replaced, 0),
});

export function BackupSection() {
  const { run, busy, error } = useAction();
  const [pending, setPending] = useState<{ backup: Backup; plan: RestorePlan }>();
  const [message, setMessage] = useState<{ text: string; bad?: boolean }>();

  async function open(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const backup = readBackup(await file.text());
      const plan = await previewRestore(backup);
      setMessage(undefined);
      setPending({ backup, plan });
    } catch (e) {
      if (!(e instanceof BackupError)) console.error('Could not read the backup', e);
      setMessage({ text: e instanceof BackupError ? e.message : '無法讀取這個檔案', bad: true });
    }
  }

  return (
    <section className="panel">
      <h2>備份</h2>
      <p className="muted">同步不等於備份：誤刪也會同步到其他裝置。建議偶爾匯出一份留著。</p>
      <div className="toolbar">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => run(exportBackup, '無法匯出備份，請再試一次')}
        >
          <Download aria-hidden="true" />
          匯出備份
        </button>
        <label className="btn file-btn">
          <Upload aria-hidden="true" />
          從備份還原
          <input type="file" accept=".json,application/json" onChange={open} />
        </label>
      </div>
      {message && <p role={message.bad ? 'alert' : 'status'}>{message.text}</p>}
      {error && <p role="alert">{error}</p>}

      {pending && (
        <RestoreDialog
          plan={pending.plan}
          busy={busy}
          onClose={() => setPending(undefined)}
          onConfirm={() =>
            run(async () => {
              await restoreBackup(pending.backup);
              setPending(undefined);
              setMessage({ text: '備份已還原' });
            }, '無法還原，資料沒有變動')
          }
        />
      )}
    </section>
  );
}

interface RestoreProps {
  plan: RestorePlan;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

function RestoreDialog({ plan, busy, onConfirm, onClose }: RestoreProps) {
  const rows: [string, RestoreCounts][] = [
    ['單字集', plan.deck],
    ['單字', plan.card],
    ['測驗與設定', sum(plan.quiz, plan.round, plan.review, plan.level, plan.setting)],
  ];
  const all = sum(...rows.map(([, counts]) => counts));
  const nothing = all.added + all.revived + all.replaced === 0;
  return (
    <Dialog title="從備份還原" onClose={onClose}>
      {nothing ? (
        <p>這份備份和目前的資料相同，不需要還原。</p>
      ) : (
        <>
          <table className="restore">
            <thead>
              <tr>
                <td />
                <th scope="col">新增</th>
                <th scope="col">救回</th>
                <th scope="col">覆蓋</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, counts]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{counts.added}</td>
                  <td>{counts.revived}</td>
                  <td>{counts.replaced}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>「覆蓋」會用備份的內容取代之後的修改。備份裡沒有的資料不會變動。</p>
        </>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onClose}>
          {nothing ? '關閉' : '取消'}
        </button>
        {!nothing && (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={onConfirm}>
            還原
          </button>
        )}
      </div>
    </Dialog>
  );
}
