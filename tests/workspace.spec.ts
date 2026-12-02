import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuillAPI } from '../src/shared/types';
import { bookDirty, dirty, useWorkspace, type Tab } from '../src/renderer/stores/workspace';
import { normalizeBookPreferences } from '../src/main/bookSettings';
import { defaultEditorPreferences } from '../src/shared/editorPreferences';
import { defaultBookDetails } from '../src/shared/bookDetails';
import { defaultTemplate } from '../src/shared/templates';

const initialTab = (): Tab => ({ path: 'Глава.md', content: 'Текст', savedContent: '', revision: 'r0', mode: 'visual', saving: false, saveError: false });
beforeEach(() => {
  window.quill = { setDirty: vi.fn(), write: vi.fn() } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, bookDraft: null, bookSaving: false, bookSaveError: false, bookVisible: false, tabs: [initialTab()], active: 'Глава.md', busy: false, error: null });
});

it('редактируемый шаблон сохраняется до создания документа и остаётся отдельной вкладкой', async () => {
  useWorkspace.setState({ project: { name: 'Книга', root: 'C:/Книга', tree: [], book: defaultBookDetails, preferences: normalizeBookPreferences(null), coverDataUrl: null }, tabs: [], pendingRename: null });
  const path = '.quill/templates/Герой.md';
  const content = defaultTemplate('character');
  window.quill.readTemplate = vi.fn().mockResolvedValue({ ok: true, value: { path, content, revision: 't0' } });
  window.quill.writeTemplate = vi.fn().mockImplementation(async (_id, content) => ({ ok: true, value: { path, content, revision: 't1' } }));
  window.quill.createNew = vi.fn().mockResolvedValue({ ok: true, value: { path: 'Герой.md', name: 'Герой.md', kind: 'file' } });
  window.quill.tree = vi.fn().mockResolvedValue({ ok: true, value: [{ path: 'Герой.md', name: 'Герой.md', kind: 'file' }] });
  window.quill.read = vi.fn().mockResolvedValue({ ok: true, value: { path: 'Герой.md', content: content + '\nНовый вопрос', revision: 'r0' } });
  await useWorkspace.getState().openTemplate('character');
  expect(useWorkspace.getState().tabs[0].mode).toBe('source');
  await useWorkspace.getState().openTemplate('character');
  expect(useWorkspace.getState().tabs).toHaveLength(1);
  useWorkspace.getState().updateContent(path, content + '\nНовый вопрос');
  await useWorkspace.getState().createEntry('', 'file', 'character');
  expect(window.quill.writeTemplate).toHaveBeenCalledWith('character', content + '\nНовый вопрос', 't0');
  expect(window.quill.write).not.toHaveBeenCalled();
  expect(window.quill.createNew).toHaveBeenCalledWith('', 'file', 'character');
  expect(vi.mocked(window.quill.writeTemplate).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(window.quill.createNew).mock.invocationCallOrder[0]);
  expect(useWorkspace.getState().active).toBe('Герой.md');
  expect(useWorkspace.getState().pendingRename!.path).toBe('Герой.md');
});

it('ввод данных книги во время сохранения остаётся несохранённым', async () => {
  useWorkspace.setState({ project: { name: 'Книга', root: 'C:/Книга', tree: [], book: { ...defaultBookDetails }, preferences: normalizeBookPreferences(null), coverDataUrl: null }, tabs: [] });
  let finish!: (value: Awaited<ReturnType<QuillAPI['saveBook']>>) => void;
  window.quill.saveBook = vi.fn().mockImplementationOnce(() => new Promise(done => { finish = done; })).mockImplementation(async (_root, details) => ({ ok: true, value: details }));
  useWorkspace.getState().updateBook({ author: 'Имя' });
  const saving = useWorkspace.getState().saveBook();
  useWorkspace.getState().updateBook({ author: 'Имя автора' });
  finish({ ok: true, value: { ...defaultBookDetails, author: 'Имя' } });
  expect(await saving).toBe(true);
  expect(bookDirty(useWorkspace.getState())).toBe(true);
  expect(useWorkspace.getState().bookDraft!.author).toBe('Имя автора');
  await useWorkspace.getState().saveAll();
  expect(bookDirty(useWorkspace.getState())).toBe(false);
  expect(useWorkspace.getState().project!.book.author).toBe('Имя автора');
});

it('ошибка сохранения данных книги не удаляет введённый текст и блокирует сохранение всего', async () => {
  useWorkspace.setState({ project: { name: 'Книга', root: 'C:/Книга', tree: [], book: { ...defaultBookDetails }, preferences: normalizeBookPreferences(null), coverDataUrl: null }, tabs: [] });
  window.quill.saveBook = vi.fn().mockResolvedValue({ ok: false, error: 'Диск заполнен' });
  useWorkspace.getState().updateBook({ annotation: 'Важный текст' });
  expect(await useWorkspace.getState().saveAll()).toBe(false);
  expect(bookDirty(useWorkspace.getState())).toBe(true);
  expect(useWorkspace.getState().bookDraft!.annotation).toBe('Важный текст');
  expect(useWorkspace.getState().bookSaveError).toBe(true);
  window.quill.confirmUnsaved = vi.fn().mockResolvedValue({ ok: true, value: 'cancel' });
  expect(await useWorkspace.getState().confirm()).toBe(false);
});

it('при переключении книги загружает её настройки вместо настроек предыдущей книги', async () => {
  const preferences = { sidebarWidth: 310, autosave: false, editor: { ...defaultEditorPreferences, titleSize: 50 } };
  window.quill.openProject = vi.fn().mockResolvedValue({ ok: true, value: { name: 'Вторая книга', root: 'C:/B', tree: [], preferences, book: defaultBookDetails, coverDataUrl: null } });
  useWorkspace.setState({ tabs: [], autosave: true, sidebarWidth: 200, editorPreferences: defaultEditorPreferences });
  await useWorkspace.getState().openProject(false);
  expect(useWorkspace.getState().editorPreferences.titleSize).toBe(50);
  expect(useWorkspace.getState().sidebarWidth).toBe(310);
  expect(useWorkspace.getState().autosave).toBe(false);
});
describe('сохранение текста во вкладках', () => {
  it('ввод во время записи остаётся несохранённым, а версия обновляется', async () => {
    let resolve!: (value: Awaited<ReturnType<QuillAPI['write']>>) => void;
    vi.mocked(window.quill.write).mockImplementation(() => new Promise(done => { resolve = done; }));
    const saving = useWorkspace.getState().save('Глава.md');
    useWorkspace.getState().updateContent('Глава.md', 'Новый текст');
    resolve({ ok: true, value: { path: 'Глава.md', content: 'Текст', revision: 'r1' } });
    expect(await saving).toBe(true);
    const tab = useWorkspace.getState().tabs[0];
    expect(tab.content).toBe('Новый текст');
    expect(tab.savedContent).toBe('Текст');
    expect(tab.revision).toBe('r1');
    expect(dirty(tab)).toBe(true);
  });
  it('ошибка записи оставляет текст, старую версию и индикатор изменений', async () => {
    vi.mocked(window.quill.write).mockResolvedValue({ ok: false, error: 'Диск заполнен' });
    expect(await useWorkspace.getState().saveAll()).toBe(false);
    const tab = useWorkspace.getState().tabs[0];
    expect(tab.content).toBe('Текст');
    expect(tab.revision).toBe('r0');
    expect(tab.saveError).toBe(true);
    expect(dirty(tab)).toBe(true);
  });
  it('параллельные запросы сохранения одного файла не перезаписывают новую версию старой', async () => {
    let finish!: () => void;
    vi.mocked(window.quill.write).mockImplementationOnce(() => new Promise(done => {
      finish = () => done({ ok: true, value: { path: 'Глава.md', content: 'Текст', revision: 'r1' } });
    })).mockResolvedValueOnce({ ok: true, value: { path: 'Глава.md', content: 'Новый текст', revision: 'r2' } });
    const first = useWorkspace.getState().save('Глава.md');
    useWorkspace.getState().updateContent('Глава.md', 'Новый текст');
    const second = useWorkspace.getState().save('Глава.md');
    finish();
    await Promise.all([first, second]);
    expect(window.quill.write).toHaveBeenNthCalledWith(2, 'Глава.md', 'Новый текст', 'r1');
    expect(dirty(useWorkspace.getState().tabs[0])).toBe(false);
  });
});
