import type { DeckSummary } from '../data/decks';
import { folderPath } from '../lib/folderPath';
import { setPicked, usePicked } from '../lib/picked';
import { FolderTile } from './FolderTile';

interface Props {
  lang: string;
  name: string;
  /** every deck in it; ticking the folder ticks them all */
  decks: DeckSummary[];
}

/** A folder inside a language, which can be ticked for the next quiz. */
export function DeckFolder({ lang, name, decks }: Props) {
  const picked = usePicked();
  const count = decks.filter((d) => picked.has(d.id)).length;
  const all = count === decks.length;
  return (
    <FolderTile
      lang={lang}
      name={name}
      to={folderPath(lang, name)}
      decks={decks}
      tick={
        <label className="folder-tick">
          <input
            type="checkbox"
            aria-label={`選取資料夾${name}`}
            checked={all}
            ref={(input) => {
              if (input) input.indeterminate = count > 0 && !all;
            }}
            onChange={() =>
              setPicked(
                decks.map((d) => d.id),
                !all,
              )
            }
          />
        </label>
      }
    />
  );
}
