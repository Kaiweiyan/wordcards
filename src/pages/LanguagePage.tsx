import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCheck, FolderPlus, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ContinueQuiz } from '../components/ContinueQuiz';
import { DeckForm } from '../components/DeckForm';
import { DeckFolder } from '../components/DeckFolder';
import { ConfirmDialog } from '../components/Dialog';
import { FolderForm } from '../components/FolderForm';
import { PageHeader } from '../components/PageHeader';
import { PickCard } from '../components/PickCard';
import { StartDock } from '../components/StartDock';
import { WeakWordsLink } from '../components/WeakWordsLink';
import { addDeck, foldersOf, saveFolder, summarizeDecks } from '../data/decks';
import { getQuizState } from '../data/quizzes';
import { languageName } from '../domain/languages';
import { folderPath } from '../lib/folderPath';
import { setPicked, usePicked } from '../lib/picked';
import { useAction } from '../lib/useAction';

type Open = 'add-deck' | 'add-folder' | 'edit-folder' | 'delete-folder';

/** The folders and decks of a language, or with `?folder=` the decks of one folder. */
export function LanguagePage() {
  const { lang = '' } = useParams();
  const folder = useSearchParams()[0].get('folder') || undefined;
  const all = useLiveQuery(summarizeDecks);
  const quiz = useLiveQuery(async () => getQuizState(lang), [lang]);
  const picked = usePicked();
  const navigate = useNavigate();
  const { run, error } = useAction();
  const [open, setOpen] = useState<Open>();
  if (!all) return null;

  const decks = all.filter((d) => d.lang === lang);
  const inside = folder ? decks.filter((d) => d.folder === folder) : decks;
  const loose = folder ? inside : decks.filter((d) => !d.folder);
  const allPicked = inside.every((d) => picked.has(d.id));
  const close = () => setOpen(undefined);

  return (
    <main className="page page-home">
      <PageHeader title={folder ?? languageName(lang)} back={folder ? folderPath(lang) : '/'}>
        {folder && inside.length > 0 && (
          <button
            type="button"
            className="icon-btn"
            aria-label="編輯資料夾"
            onClick={() => setOpen('edit-folder')}
          >
            <Pencil aria-hidden="true" />
          </button>
        )}
      </PageHeader>
      {!folder && quiz && quiz.step !== 'none' && <ContinueQuiz lang={lang} state={quiz} />}
      {!folder && decks.length > 0 && <WeakWordsLink lang={lang} />}
      {error && <p role="alert">{error}</p>}
      <section>
        <div className="section-head">
          <h2>單字集</h2>
          {inside.length > (folder ? 0 : 1) && (
            <button
              type="button"
              className="btn btn-small"
              onClick={() =>
                setPicked(
                  inside.map((d) => d.id),
                  !allPicked,
                )
              }
            >
              <CheckCheck aria-hidden="true" />
              {allPicked ? '取消全選' : '全選'}
            </button>
          )}
          {!folder && decks.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              aria-label="新增資料夾"
              onClick={() => setOpen('add-folder')}
            >
              <FolderPlus aria-hidden="true" />
            </button>
          )}
          <button type="button" className="btn btn-small" onClick={() => setOpen('add-deck')}>
            <Plus aria-hidden="true" />
            新增
          </button>
        </div>
        {inside.length === 0 && (
          <p className="empty">{folder ? '這個資料夾裡沒有單字集。' : '這個語言還沒有單字集。'}</p>
        )}
        <ul className="decks">
          {!folder &&
            foldersOf(decks).map((name) => (
              <DeckFolder
                key={`folder ${name}`}
                lang={lang}
                name={name}
                decks={decks.filter((d) => d.folder === name)}
              />
            ))}
          {loose.map((deck) => (
            <PickCard key={deck.id} deck={deck} />
          ))}
        </ul>
      </section>
      {decks.length > 0 && <StartDock lang={lang} decks={decks} quiz={quiz} />}

      {open === 'add-deck' && (
        <DeckForm lang={lang} folder={folder} decks={all} onSave={addDeck} onClose={close} />
      )}
      {open === 'add-folder' && (
        <FolderForm
          decks={decks}
          onSave={(name, ids) => saveFolder(lang, undefined, name, ids)}
          onClose={close}
        />
      )}
      {open === 'edit-folder' && folder && (
        <FolderForm
          folder={folder}
          decks={decks}
          onSave={async (name, ids) => {
            await saveFolder(lang, folder, name, ids);
            await navigate(folderPath(lang, name), { replace: true });
          }}
          onDelete={() => setOpen('delete-folder')}
          onClose={close}
        />
      )}
      {open === 'delete-folder' && folder && (
        <ConfirmDialog
          title={`解散「${folder}」？`}
          message={`裡面的 ${inside.length} 個單字集會移到資料夾外面，單字和熟悉度都不變。`}
          confirmLabel="解散資料夾"
          onConfirm={() =>
            run(async () => {
              await saveFolder(lang, folder, undefined, []);
              await navigate(folderPath(lang), { replace: true });
              close();
            })
          }
          onClose={close}
        />
      )}
    </main>
  );
}
