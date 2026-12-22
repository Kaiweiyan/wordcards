import { useEffect, useState } from 'react';
import { BackupSection } from '../components/BackupSection';
import { PageHeader } from '../components/PageHeader';
import { SyncSection } from '../components/SyncSection';
import {
  getTextSize,
  getTheme,
  setTextSize,
  setTheme,
  textSizeNames,
  themeNames,
} from '../lib/appearance';
import { isStandalone } from '../lib/platform';

export function SettingsPage() {
  const persisted = usePersisted();
  const [theme, showTheme] = useState(getTheme);
  const [textSize, showTextSize] = useState(getTextSize);

  return (
    <main className="page">
      <PageHeader title="設定" back="/" />
      <SyncSection />
      <BackupSection />

      <section className="panel">
        <h2>顯示</h2>
        <Choice
          label="外觀"
          names={themeNames}
          value={theme}
          onChange={(value) => {
            setTheme(value);
            showTheme(value);
          }}
        />
        <Choice
          label="文字大小"
          names={textSizeNames}
          value={textSize}
          onChange={(value) => {
            setTextSize(value);
            showTextSize(value);
          }}
        />
      </section>

      <section className="panel">
        <h2>關於這個 app</h2>
        <dl className="facts">
          <dt>版本</dt>
          <dd>{__APP_VERSION__}</dd>
          <dt>開啟方式</dt>
          <dd>{isStandalone() ? '已安裝的 app' : '瀏覽器分頁'}</dd>
          <dt>資料保護</dt>
          <dd>{persistedText(persisted)}</dd>
        </dl>
      </section>
    </main>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  names: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}

function Choice<T extends string>({ label, names, value, onChange }: ChoiceProps<T>) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div className="choice-options">
        {(Object.keys(names) as T[]).map((option) => (
          <label key={option}>
            <input
              type="radio"
              className="visually-hidden"
              name={label}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            <span>{names[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function persistedText(persisted: boolean | undefined): string {
  if (persisted === undefined) return '確認中';
  return persisted ? '瀏覽器不會自動清除資料' : '空間不足時，瀏覽器可能清除資料';
}

/** Whether the browser promised to keep our data; undefined while asking. */
function usePersisted(): boolean | undefined {
  const [persisted, setPersisted] = useState<boolean>();
  useEffect(() => {
    let active = true;
    const ask = navigator.storage?.persisted?.() ?? Promise.resolve(false);
    ask
      .catch(() => false)
      .then((value) => {
        if (active) setPersisted(value);
      });
    return () => {
      active = false;
    };
  }, []);
  return persisted;
}
