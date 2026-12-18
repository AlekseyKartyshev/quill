import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { FileNode, Project, QuillAPI } from '../src/shared/types';
import { defaultBookDetails } from '../src/shared/bookDetails';
import App from '../src/renderer/App';
import { useWorkspace } from '../src/renderer/stores/workspace';
import { defaultEditorPreferences } from '../src/shared/editorPreferences';

const container = document.createElement('div');
document.body.append(container);
const root = createRoot(container);
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
// jsdom does not implement native modal dialogs.
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); },
  close(this: HTMLDialogElement) { this.removeAttribute('open'); },
});

afterEach(async () => { await act(async () => root.render(null)); });

it('создаёт документ и папку без окна и переводит фокус на переименование в раскрытом проводнике', async () => {
  const tree: FileNode[] = [{ name: 'Рукопись', path: 'Рукопись', kind: 'directory', children: [] }];
  const preferences = { sidebarWidth: 264, autosave: false, editor: defaultEditorPreferences };
  const project: Project = { root: 'C:/Книга', name: 'Книга', tree, preferences, book: defaultBookDetails, coverDataUrl: null };
  window.quill = {
    bootstrap: vi.fn().mockResolvedValue({ ok: true, value: { project, preferences } }),
    createNew: vi.fn().mockImplementation(async (parent: string, kind: FileNode['kind']) => {
      const name = kind === 'file' ? 'Новый документ.md' : 'Новая папка';
      const node: FileNode = { name, path: `${parent}/${name}`, kind, ...(kind === 'directory' ? { children: [] } : {}) };
      tree[0].children!.push(node); return { ok: true, value: node };
    }),
    tree: vi.fn().mockImplementation(async () => ({ ok: true, value: tree })),
    read: vi.fn().mockImplementation(async (path: string) => ({ ok: true, value: { path, content: '', revision: 'r1' } })),
    setDirty: vi.fn(), rendererReady: vi.fn(), onCommand: vi.fn().mockReturnValue(() => {}),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, tabs: [], active: null, selected: '', pendingRename: null, sidebarVisible: true, bookVisible: false, bookDraft: null, busy: false, error: null });
  await act(async () => root.render(<App />));
  // Select and collapse the destination folder before creating inside it.
  await act(async () => container.querySelector<HTMLButtonElement>('[title="Рукопись"]')!.click());
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Новая глава"]')!.click());
  expect(window.quill.createNew).toHaveBeenCalledWith('Рукопись', 'file');
  expect(container.querySelector('.entry-dialog')).toBeNull();
  let input = container.querySelector<HTMLInputElement>('.tree-rename input')!;
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('Новый документ.md');
  expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe('Новый документ');
  expect(useWorkspace.getState().tabs[0].path).toBe('Рукопись/Новый документ.md');
  await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(tree[0].children!.some(node => node.name === 'Новый документ.md')).toBe(true);
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Новая папка"]')!.click());
  expect(window.quill.createNew).toHaveBeenLastCalledWith('Рукопись', 'directory');
  input = container.querySelector<HTMLInputElement>('.tree-rename input')!;
  expect(document.activeElement).toBe(input); expect(input.value).toBe('Новая папка');
  expect(input.selectionEnd).toBe(input.value.length);
  expect(container.querySelector('.entry-dialog')).toBeNull();
});

it('mounts the desktop workspace and welcome screen after bootstrap', async () => {
  window.quill = {
    bootstrap: vi.fn().mockResolvedValue({ ok: true, value: {
      project: null,
      preferences: { lastProject: null, sidebarWidth: 264, autosave: true, window: { width: 1280, height: 840, maximized: false } },
    } }),
    setDirty: vi.fn(), rendererReady: vi.fn(), onCommand: vi.fn().mockReturnValue(() => {}),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, tabs: [], active: null, ready: false, busy: false, error: null });
  await act(async () => root.render(<App />));
  expect(container.querySelector('.welcome')).not.toBeNull();
  expect(container.querySelector('.activity-bar')).not.toBeNull();
  expect(container.querySelector('.status-bar')).not.toBeNull();
  expect(window.quill.rendererReady).toHaveBeenCalledOnce();
});

it('показывает колонки, сохраняет исходник при смене режима и удаляет выбранное фото с клавиатуры', async () => {
  const path = 'Мира.md';
  const content = ':::: columns\n::: column\n\nТекст\n\n:::\n\n::: column width=180px\n\n![Мира](./mira.jpg)\n\n:::\n::::\n\n![Олег](./oleg.jpg)\n';
  const preferences = { sidebarWidth: 264, autosave: false, editor: defaultEditorPreferences };
  const project: Project = {
    root: '/Книга', name: 'Книга', tree: [{ name: path, path, kind: 'file' }],
    preferences, book: defaultBookDetails, coverDataUrl: null,
  };
  window.quill = {
    bootstrap: vi.fn().mockResolvedValue({ ok: true, value: { project, preferences } }),
    read: vi.fn().mockResolvedValue({ ok: true, value: { path, content, revision: 'r1' } }),
    readImage: vi.fn().mockResolvedValue({ ok: false, error: 'Файл не найден' }),
    setDirty: vi.fn(), rendererReady: vi.fn(), onCommand: vi.fn().mockReturnValue(() => {}),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, tabs: [], active: null, selected: '', sidebarVisible: true, bookVisible: false, busy: false, error: null });
  await act(async () => root.render(<App />));
  await act(async () => container.querySelector<HTMLButtonElement>('.tree-item[title="Мира.md"]')!.click());
  expect(container.querySelectorAll('.manuscript-column')).toHaveLength(2);
  expect(window.quill.readImage).toHaveBeenCalledWith(project.root, path, './mira.jpg');
  expect(container.querySelector('.document-image-status')?.textContent).toContain('Изображение недоступно');
  const [visual, source] = container.querySelectorAll<HTMLButtonElement>('.editor-mode button');
  await act(async () => source.click());
  expect(container.querySelector('textarea')?.value).toBe(content);
  await act(async () => visual.click());
  expect(useWorkspace.getState().tabs[0].content).toBe(content);

  for (const [key, file] of [['Delete', './mira.jpg'], ['Backspace', './oleg.jpg']]) {
    await act(async () => container.querySelector<HTMLButtonElement>('.document-image-button')!.click());
    expect(container.querySelector('.image-settings-more')).toBeNull();
    expect(container.querySelector('.image-settings select option[value="stretch"]')).not.toBeNull();
    expect(container.querySelectorAll('.image-settings input[type="number"]')).toHaveLength(2);
    const number = container.querySelector<HTMLInputElement>('.image-settings input[type="number"]')!;
    const remove = (target: EventTarget) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await act(async () => { remove(number); });
    expect(useWorkspace.getState().tabs[0].content).toContain(file);
    await act(async () => { remove(container.querySelector('.image-file-button')!); });
    expect(useWorkspace.getState().tabs[0].content).not.toContain(file);
  }
  expect(container.querySelector('.document-image')).toBeNull();
  expect(container.querySelector('.image-settings')).toBeNull();
  expect(container.querySelectorAll('.manuscript-column')).toHaveLength(2);
  expect(useWorkspace.getState().tabs[0].content).toContain('Текст');
});

it('настройки меняют оформление открытой главы без изменения Markdown', async () => {
  const content = 'Первый абзац.\n\nВторой абзац.';
  window.quill = {
    bootstrap: vi.fn().mockResolvedValue({ ok: true, value: {
      project: null, preferences: { autosave: false, sidebarWidth: 264, editor: defaultEditorPreferences },
    } }),
    preferences: vi.fn().mockResolvedValue({ ok: true }),
    setDirty: vi.fn(), rendererReady: vi.fn(), onCommand: vi.fn().mockReturnValue(() => {}),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, tabs: [{ path: 'Глава.md', content, savedContent: content, revision: 'r1', mode: 'visual', saving: false, saveError: false }], active: 'Глава.md', busy: false, error: null });
  await act(async () => root.render(<App />));
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Настройки"]')!.click());
  const indentSize = container.querySelector<HTMLInputElement>('[aria-label="Размер отступа"]')!;
  expect(indentSize.disabled).toBe(true);
  expect(container.textContent).not.toContain('Через 1,2 секунды');
  await act(async () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  expect(indentSize.disabled).toBe(false);
  expect(window.quill.preferences).toHaveBeenLastCalledWith({ projectRoot: null, editor: { ...defaultEditorPreferences, firstLineIndent: true } });
  expect(container.querySelector<HTMLElement>('.visual-editor')!.style.getPropertyValue('--editor-indent')).toBe('24px');
  await act(async () => useWorkspace.getState().setEditorPreferences({ paragraphSpacing: 3, lineHeight: 1.4, letterSpacing: 0.5 }));
  const style = container.querySelector<HTMLElement>('.visual-editor')!.style;
  expect(style.getPropertyValue('--editor-paragraph-spacing')).toBe('3px');
  expect(style.getPropertyValue('--editor-line-height')).toBe('1.4');
  expect(style.getPropertyValue('--editor-letter-spacing')).toBe('0.5px');
  expect(container.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toBe('Редактор');
  expect(container.querySelector<HTMLDialogElement>('#editor-settings')!.open).toBe(true);
  await act(async () => useWorkspace.getState().setEditorPreferences({ titleSize: 46, titleBold: true, titleItalic: true, titleAlignment: 'right' }));
  const title = container.querySelector<HTMLElement>('.document-title')!;
  expect(title.textContent).toBe('Глава');
  expect(title.style.fontSize).toBe('46px');
  expect(title.style.fontWeight).toBe('700');
  expect(title.style.fontStyle).toBe('italic');
  expect(title.style.textAlign).toBe('right');
  await act(async () => useWorkspace.getState().setEditorPreferences({ showFileTitle: false }));
  expect(container.querySelector('.document-title')).toBeNull();
  expect(container.querySelector<HTMLFieldSetElement>('.settings-title-fields')!.disabled).toBe(true);
  await act(async () => useWorkspace.getState().setEditorPreferences({ showFileTitle: true }));
  expect(container.querySelector<HTMLElement>('.document-title')!.style.fontSize).toBe('46px');
  expect(useWorkspace.getState().tabs[0].content).toBe(content);
  expect(useWorkspace.getState().tabs[0].savedContent).toBe(content);
  await act(async () => container.querySelector<HTMLDivElement>('#editor-settings')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(container.querySelector('#editor-settings')).toBeNull();
});
