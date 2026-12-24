import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, expect, test, vi } from 'vitest';
import { addCards, deleteCard, listCards } from '../data/cards';
import { db } from '../data/db';
import { addDeck, deleteDeck, listDecks } from '../data/decks';
import { rateCard, startQuiz } from '../data/quizzes';
import { clearPicked } from '../lib/picked';
import { initAppUpdate } from '../lib/appUpdate';
import { routes } from '../routes';

const sw = vi.hoisted(() => ({ needRefresh: () => {}, activate: vi.fn(async () => {}) }));
vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh: () => void }) => {
    sw.needRefresh = options.onNeedRefresh;
    return sw.activate;
  },
}));

beforeEach(clearPicked);

function open(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return { user: userEvent.setup(), router };
}

async function spanishDeck(...terms: string[]) {
  const id = await addDeck({ name: '西文', lang: 'es', showReading: false });
  await addCards(
    id,
    terms.map((term) => ({ zh: `中${term}`, term })),
  );
  return id;
}

test('makes a deck, adds words one after another, edits, searches, and deletes', async () => {
  const { user } = open();
  await user.click(await screen.findByRole('button', { name: '新增單字集' }));
  await user.type(screen.getByLabelText('名稱'), '旅行');
  await user.selectOptions(screen.getByLabelText('語言'), 'es');
  expect(screen.getByRole('checkbox', { name: /讀音/ })).not.toBeChecked();
  await user.click(screen.getByRole('button', { name: '儲存' }));
  await user.click(await screen.findByRole('link', { name: /旅行/ }));

  await user.click(await screen.findByRole('button', { name: '新增單字' }));
  await user.type(screen.getByLabelText('中文'), '桌子');
  await user.type(screen.getByLabelText('單字'), 'la mesa{Enter}');
  await screen.findByText('已新增「la mesa」，可以繼續輸入');
  expect(screen.getByLabelText('中文')).toHaveFocus();
  await user.type(screen.getByLabelText('中文'), '桌子');
  await user.type(screen.getByLabelText('單字'), 'La Mesa');
  expect(screen.getByText('這個單字集已經有相同的單字')).toBeInTheDocument();
  await user.clear(screen.getByLabelText('中文'));
  await user.type(screen.getByLabelText('中文'), '馬鈴薯');
  await user.clear(screen.getByLabelText('單字'));
  await user.type(screen.getByLabelText('單字'), 'la papa{Enter}');
  await screen.findByText('已新增「la papa」，可以繼續輸入');
  await user.click(screen.getByRole('button', { name: '完成' }));

  await user.type(screen.getByRole('searchbox'), 'MESA');
  expect(screen.queryByText('馬鈴薯')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /桌子/ }));
  await user.type(screen.getByLabelText('提示（選填）'), '家具');
  await user.click(screen.getByRole('button', { name: '儲存' }));
  await user.click(await screen.findByRole('button', { name: /家具/ }));
  await user.click(screen.getByRole('button', { name: '刪除' }));
  await user.click(screen.getByRole('button', { name: '刪除單字' }));
  await user.clear(screen.getByRole('searchbox'));
  await waitFor(() => expect(screen.queryByText('桌子')).not.toBeInTheDocument());
  expect(screen.getByText('馬鈴薯')).toBeInTheDocument();
});

test('imports pasted rows, skipping duplicates unless asked', async () => {
  const id = await spanishDeck('uno');
  const { user } = open(`/decks/${id}/import`);
  await user.click(await screen.findByLabelText('貼上內容'));
  await user.paste('中uno,uno\n二,dos\n壞掉');
  expect(screen.getByText('1 個可以匯入，1 個重複，1 行有問題')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '重複的也要匯入' }));
  expect(screen.getByRole('button', { name: '匯入 2 個' })).toBeEnabled();
  await user.click(screen.getByRole('checkbox', { name: '重複的也要匯入' }));
  await user.click(screen.getByRole('button', { name: '匯入 1 個' }));
  await screen.findByText('2 個單字');
  expect((await listCards(id)).map((c) => c.term)).toEqual(['uno', 'dos']);
});

test('refuses a file that is not UTF-8', async () => {
  const id = await spanishDeck();
  const { user } = open(`/decks/${id}/import`);
  const file = new File([new Uint8Array([0xa4, 0xa4])], 'big5.csv', { type: 'text/csv' });
  await user.upload(await screen.findByLabelText('選擇 CSV 檔'), file);
  expect(await screen.findByRole('alert')).toHaveTextContent('CSV UTF-8');
});

test('a whole quiz with the keyboard: answer, rate, undo, review, end', async () => {
  await spanishDeck('uno', 'dos');
  const { user, router } = open();
  await user.click(await screen.findByRole('link', { name: /西班牙文/ }));
  const start = await screen.findByRole('button', { name: '開始測驗' });
  expect(start).toBeDisabled();
  await user.click(await screen.findByRole('checkbox', { name: '選取西文' }));
  await user.click(start);

  await screen.findByRole('heading', { name: /1 \/ 2/ });
  expect(screen.getByText('西班牙文')).toBeInTheDocument();
  expect(screen.queryByText(/^(uno|dos)$/)).not.toBeInTheDocument();
  await user.keyboard(' ');
  expect(screen.getByText(/^(uno|dos)$/)).toHaveAttribute('class', expect.stringContaining('term'));

  await user.keyboard('1');
  await screen.findByRole('heading', { name: /2 \/ 2/ });
  await user.keyboard('{Control>}z{/Control}');
  await screen.findByRole('heading', { name: /1 \/ 2/ });
  await user.keyboard('1');
  await screen.findByRole('heading', { name: /2 \/ 2/ });
  await user.keyboard('4');

  await screen.findByRole('heading', { name: '第 1 輪完成' });
  await user.click(await screen.findByRole('button', { name: '複習 1 個' }));
  await screen.findByRole('heading', { name: /1 \/ 1/ });
  await user.click(screen.getByRole('button', { name: '知道' }));

  await screen.findByRole('heading', { name: '第 2 輪完成' });
  expect(await screen.findByText(/進步 1 個，退步 0 個/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /^知道/ }));
  expect(await screen.findByText(/^(uno|dos)$/)).toBeInTheDocument();
  // 不熟 is the default, and this round has none.
  expect(screen.getByRole('button', { name: '沒有可以複習的單字' })).toBeDisabled();
  expect(await db.setting.count()).toBe(0);
  await user.click(screen.getByRole('checkbox', { name: /知道/ }));
  expect(await screen.findByRole('button', { name: '複習 1 個' })).toBeEnabled();
  expect((await db.setting.get('reviewLevels'))?.value).toEqual([1, 3]);

  await user.click(screen.getByRole('button', { name: '結束測驗' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/languages/es'));
  expect(await screen.findByText('熟悉度：知道 1、很熟 1')).toBeInTheDocument();
  expect(screen.queryByText('查看本輪統計')).not.toBeInTheDocument();
});

test('an unfinished quiz can be continued, and is not replaced without asking', async () => {
  const id = await spanishDeck('uno', 'dos');
  await startQuiz('es', [id]);
  const { user, router } = open();
  const language = await screen.findByRole('link', { name: /西班牙文/ });
  await waitFor(() => expect(language).toHaveTextContent('測驗：第 1 輪，1 / 2'));
  await user.click(language);
  expect(await screen.findByRole('link', { name: /繼續測驗/ })).toHaveTextContent('1 / 2');
  await user.click(await screen.findByRole('checkbox', { name: '選取西文' }));
  await user.click(screen.getByRole('button', { name: '開始測驗' }));
  const dialog = await screen.findByRole('dialog', { name: '開始新的測驗？' });
  await user.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(await db.quiz.count()).toBe(1);
  await user.click(screen.getByRole('link', { name: /繼續測驗/ }));
  await screen.findByRole('heading', { name: /1 \/ 2/ });
  expect(router.state.location.pathname).toBe('/languages/es/quiz');
});

test('the round finishes when its last words are deleted elsewhere', async () => {
  const id = await spanishDeck('uno');
  await startQuiz('es', [id]);
  open('/languages/es/quiz');
  await screen.findByRole('heading', { name: /1 \/ 1/ });
  await act(() => deleteDeck(id));
  await screen.findByRole('heading', { name: '第 1 輪完成' });
  await waitFor(async () => expect((await db.round.toArray())[0].finishedAt).toBeDefined());
  expect(await screen.findByRole('button', { name: '全部重新開始（0 個）' })).toBeDisabled();
});

test('sample words are one tap away when there is nothing yet', async () => {
  const { user } = open();
  await user.click(await screen.findByRole('button', { name: '先用 20 個英文範例試試' }));
  expect(await screen.findByRole('link', { name: /英文/ })).toHaveTextContent(
    '1 個單字集，20 個單字',
  );
  expect(await listDecks()).toHaveLength(1);
});

test('offers a new version instead of reloading on its own', async () => {
  initAppUpdate();
  const { user } = open();
  await screen.findByRole('heading', { name: 'WordCards' });
  act(() => sw.needRefresh());
  await user.click(await screen.findByRole('button', { name: '更新' }));
  expect(sw.activate).toHaveBeenCalledWith(true);
});

test('theme and text size are kept on this device', async () => {
  const { user } = open('/settings');
  await user.click(await screen.findByRole('radio', { name: '深色' }));
  await user.click(screen.getByRole('radio', { name: '特大' }));
  expect(document.documentElement.dataset).toMatchObject({ theme: 'dark', textSize: 'larger' });
  expect(localStorage.getItem('theme')).toBe('dark');
});

test('languages keep their own ticks and quizzes', async () => {
  await spanishDeck('uno');
  await spanishDeck('dos', 'tres');
  const ja = await addDeck({ name: 'N5', lang: 'ja', showReading: true });
  await addCards(ja, [{ zh: '貓', term: '猫' }]);
  await startQuiz('ja', [ja]);
  const { user } = open();
  const spanish = await screen.findByRole('link', { name: /西班牙文/ });
  expect(spanish).toHaveTextContent('2 個單字集，3 個單字');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '開始測驗' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('link', { name: /日文/ }));
  await user.click(await screen.findByRole('checkbox', { name: '選取N5' }));
  await user.click(screen.getByRole('link', { name: '返回' }));
  await user.click(await screen.findByRole('link', { name: /西班牙文/ }));
  await user.click((await screen.findAllByRole('checkbox', { name: '選取西文' }))[1]);
  expect(screen.getByText('1 個單字集，共 2 個單字')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /繼續測驗/ })).not.toBeInTheDocument();

  // The Japanese quiz is no reason to ask first.
  await user.click(screen.getByRole('button', { name: '開始測驗' }));
  await screen.findByRole('heading', { name: /1 \/ 2/ });
  await user.click(screen.getByRole('link', { name: /離開測驗/ }));
  await screen.findByRole('link', { name: /繼續測驗/ });
  expect(screen.getAllByRole('checkbox', { name: '選取西文' })[1]).not.toBeChecked();
  await user.click(screen.getByRole('link', { name: '返回' }));
  await waitFor(() => expect(screen.getAllByText(/^測驗：第 1 輪/)).toHaveLength(2));
  await user.click(await screen.findByRole('link', { name: /日文/ }));
  expect(await screen.findByRole('checkbox', { name: '選取N5' })).toBeChecked();
});

test('the word list shows how well each word is known, and filters by it', async () => {
  const id = await spanishDeck('uno', 'dos');
  const [uno] = await listCards(id);
  await startQuiz('es', [id]);
  await rateCard((await db.round.toArray())[0].id, uno.id, 2);
  open(`/decks/${id}`);
  expect(await screen.findByRole('button', { name: /uno/ })).toHaveTextContent('模糊');
  expect(screen.getByRole('button', { name: /dos/ })).toHaveTextContent('未測驗');
  const user = userEvent.setup();
  const filter = within(screen.getByRole('group', { name: '依熟悉度篩選' }));
  await user.click(filter.getByRole('checkbox', { name: '模糊 1' }));
  expect(screen.getByRole('button', { name: /uno/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /dos/ })).not.toBeInTheDocument();

  // Several levels add up, and searching narrows them down.
  await user.click(filter.getByRole('checkbox', { name: '未測驗 1' }));
  expect(screen.getByRole('button', { name: /dos/ })).toBeInTheDocument();
  await user.type(screen.getByRole('searchbox'), 'dos');
  expect(screen.queryByRole('button', { name: /uno/ })).not.toBeInTheDocument();
  await user.clear(screen.getByRole('searchbox'));
  await user.click(filter.getByRole('checkbox', { name: '模糊 1' }));
  await user.click(filter.getByRole('checkbox', { name: '未測驗 1' }));
  expect(screen.getByRole('button', { name: /uno/ })).toBeInTheDocument();
  await user.click(filter.getByRole('checkbox', { name: '很熟 0' }));
  expect(screen.getByText('沒有符合這個熟悉度的單字')).toBeInTheDocument();
});

test('a new deck starts with the language it is added from', async () => {
  const { user } = open('/languages/fr');
  await user.click(await screen.findByRole('button', { name: '新增' }));
  expect(screen.getByLabelText('語言')).toHaveValue('fr');
});

test('part of speech shows with the question, pitch accent only with the answer', async () => {
  const id = await addDeck({ name: 'N4', lang: 'ja', showReading: true });
  const { user, router } = open(`/decks/${id}`);
  await user.click(await screen.findByRole('button', { name: '新增單字' }));
  await user.type(screen.getByLabelText('中文'), '城鎮');
  await user.type(screen.getByLabelText('單字'), '町');
  await user.type(screen.getByLabelText(/^讀音/), 'まち');
  await user.type(screen.getByLabelText(/^詞性/), '名詞');
  await user.type(screen.getByLabelText(/^重音/), 'x{Enter}');
  expect(await listCards(id)).toHaveLength(0);
  await user.clear(screen.getByLabelText(/^重音/));
  await user.type(screen.getByLabelText(/^重音/), '２{Enter}');
  await screen.findByText('已新增「町」，可以繼續輸入');
  expect((await listCards(id))[0]).toMatchObject({ pos: '名詞', accent: '2' });
  await user.click(screen.getByRole('button', { name: '完成' }));
  expect(await screen.findByRole('button', { name: /町/ })).toHaveTextContent('城鎮名詞まち2町');

  await startQuiz('ja', [id]);
  await act(() => router.navigate('/languages/ja/quiz'));
  const card = await screen.findByRole('button', { name: /城鎮/ });
  expect(card).toHaveTextContent('名詞');
  expect(card).not.toHaveTextContent('2');
  await user.click(card);
  expect(card).toHaveTextContent('まち2町');
});

test('pitch accent is only asked for Japanese', async () => {
  const { user } = open(`/decks/${await spanishDeck('uno')}`);
  await user.click(await screen.findByRole('button', { name: /uno/ }));
  expect(screen.getByLabelText(/^詞性/)).toBeInTheDocument();
  expect(screen.queryByLabelText(/^重音/)).not.toBeInTheDocument();
});

test('a Spanish verb keeps its six forms and shows them with the answer', async () => {
  const id = await spanishDeck('hablar', 'mesa');
  const { user, router } = open(`/decks/${id}`);
  await user.click(await screen.findByRole('button', { name: /hablar/ }));
  await user.click(screen.getByText(/^人稱變化/));
  await user.type(screen.getByLabelText('yo'), ' hablo ');
  await user.type(screen.getByLabelText('vosotros'), 'habláis');
  await user.click(screen.getByRole('button', { name: '儲存' }));
  await waitFor(async () =>
    expect((await listCards(id))[0].forms).toEqual(['hablo', '', '', '', 'habláis', '']),
  );
  expect((await listCards(id))[1].forms).toBeUndefined();

  await deleteCard((await listCards(id))[1].id);
  await startQuiz('es', [id]);
  await act(() => router.navigate('/languages/es/quiz'));
  const card = await screen.findByRole('button', { name: /中hablar/ });
  expect(card).not.toHaveTextContent('hablo');
  await user.click(card);
  expect(card).toHaveTextContent('yo hablo');
  expect(card).toHaveTextContent('vosotros habláis');

  // Emptying every form removes them.
  await act(() => router.navigate(`/decks/${id}`));
  await user.click(await screen.findByRole('button', { name: /hablar/ }));
  await user.clear(screen.getByLabelText('yo'));
  await user.clear(screen.getByLabelText('vosotros'));
  await user.click(screen.getByRole('button', { name: '儲存' }));
  await waitFor(async () => expect((await listCards(id))[0].forms).toBeUndefined());
});

test('weak words show their history and can be quizzed on their own', async () => {
  const id = await spanishDeck('uno', 'dos');
  const [uno] = await listCards(id);
  for (const rating of [1, 2] as const) {
    await startQuiz('es', [id]);
    const rounds = await db.round.orderBy('id').toArray();
    const latest = rounds.reduce((a, b) => (b.startedAt >= a.startedAt ? b : a));
    await rateCard(latest.id, uno.id, rating);
    await db.round.update(latest.id, { startedAt: 1 });
  }
  const { user, router } = open('/languages/es');
  const link = await screen.findByRole('link', { name: /常錯單字/ });
  await waitFor(() => expect(link).toHaveTextContent('1 個'));
  await user.click(link);
  const word = await screen.findByRole('button', { name: /uno/ });
  expect(word).toHaveTextContent('2 次中 2 次不熟或模糊');
  await user.click(word);
  const dialog = within(await screen.findByRole('dialog', { name: '中uno' }));
  expect(await dialog.findByText('全部紀錄（2 次）')).toBeInTheDocument();
  expect(dialog.getAllByRole('listitem', { hidden: true }).map((li) => li.lastChild)).toEqual([
    expect.objectContaining({ textContent: '模糊' }),
    expect.objectContaining({ textContent: '不熟' }),
  ]);
  await user.click(dialog.getByRole('button', { name: '關閉' }));

  // There is an unfinished quiz, so it asks first.
  await user.click(screen.getByRole('button', { name: '測驗這些單字' }));
  await user.click(await screen.findByRole('button', { name: '開始新的' }));
  await screen.findByRole('heading', { name: /1 \/ 1/ });
  expect(router.state.location.pathname).toBe('/languages/es/quiz');

  await act(() => router.navigate(`/decks/${id}`));
  await user.click(await screen.findByRole('button', { name: /dos/ }));
  expect(await screen.findByText('還沒有測驗紀錄')).toBeInTheDocument();
});

test('folders group decks, and ticking one ticks every deck in it', async () => {
  for (const name of ['第一課', '第二課', '第三課']) {
    const id = await addDeck({ name, lang: 'ja', showReading: true });
    await addCards(id, [{ zh: name, term: name }]);
  }
  const { user, router } = open('/languages/ja');
  await user.click(await screen.findByRole('button', { name: '新增資料夾' }));
  // A name with characters that mean something in an address
  await user.type(screen.getByLabelText('名稱'), '一上 1/2&?');
  expect(screen.getByRole('button', { name: '儲存' })).toBeDisabled();
  await user.click(screen.getByRole('checkbox', { name: '第一課' }));
  await user.click(screen.getByRole('checkbox', { name: '第二課' }));
  await user.click(screen.getByRole('button', { name: '儲存' }));

  const folder = await screen.findByRole('link', { name: /一上/ });
  expect(folder).toHaveTextContent('2 個單字集，2 個單字');
  expect(screen.queryByRole('link', { name: /第一課/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /第三課/ })).toBeInTheDocument();

  await user.click(screen.getByRole('checkbox', { name: /選取資料夾一上/ }));
  expect(screen.getByText('2 個單字集，共 2 個單字')).toBeInTheDocument();
  await user.click(folder);
  await screen.findByRole('heading', { name: '一上 1/2&?' });
  expect(screen.queryByRole('link', { name: /第三課/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '取消全選' }));
  expect(screen.getByText('勾選要測驗的範圍')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '全選' }));
  expect(screen.getByText('2 個單字集，共 2 個單字')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: '選取第二課' }));
  await user.click(screen.getByRole('link', { name: '返回' }));
  expect(await screen.findByRole('checkbox', { name: /選取資料夾一上/ })).toBePartiallyChecked();

  // Decks lead back to their folder, and new ones start in it.
  await user.click(screen.getByRole('link', { name: /一上/ }));
  await user.click(await screen.findByRole('link', { name: /第一課/ }));
  await user.click(await screen.findByRole('link', { name: '返回' }));
  await user.click(await screen.findByRole('button', { name: '新增' }));
  expect(screen.getByLabelText('資料夾（選填）')).toHaveValue('一上 1/2&?');
  await user.click(screen.getByRole('button', { name: '取消' }));

  await user.click(screen.getByRole('button', { name: '編輯資料夾' }));
  await user.clear(screen.getByLabelText('名稱'));
  await user.type(screen.getByLabelText('名稱'), '一下');
  await user.click(screen.getByRole('button', { name: '儲存' }));
  await screen.findByRole('heading', { name: '一下' });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  await user.click(await screen.findByRole('button', { name: '編輯資料夾' }));
  await user.click(screen.getByRole('button', { name: '解散' }));
  await user.click(screen.getByRole('button', { name: '解散資料夾' }));
  await screen.findByRole('heading', { name: '日文' });
  expect(await screen.findByRole('link', { name: /第一課/ })).toBeInTheDocument();
  expect(router.state.location.search).toBe('');
  expect(screen.queryByRole('checkbox', { name: /選取資料夾/ })).not.toBeInTheDocument();
  expect((await listDecks()).map((d) => d.name).sort()).toEqual(
    ['第一課', '第二課', '第三課'].sort(),
  );
});
