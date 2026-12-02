import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { FileNode, QuillAPI } from '../src/shared/types';
import { Explorer } from '../src/renderer/components/Explorer/Explorer';
import { useWorkspace } from '../src/renderer/stores/workspace';
import { normalizeBookPreferences } from '../src/main/bookSettings';
import { defaultBookDetails } from '../src/shared/bookDetails';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let tree: FileNode[];
const action = vi.fn();
beforeEach(async () => {
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  tree = [
    { name: 'Часть', path: 'Часть', kind: 'directory', children: [{ name: 'Глава.md', path: 'Часть/Глава.md', kind: 'file' }] },
    { name: 'Архив', path: 'Архив', kind: 'directory', children: [] },
  ];
  window.quill = {
    setDirty: vi.fn(), move: vi.fn().mockResolvedValue({ ok: true }),
    tree: vi.fn().mockImplementation(async () => ({ ok: true, value: tree })),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project: { name: 'Книга', root: 'C:/Книга', tree, preferences: normalizeBookPreferences(null), book: { ...defaultBookDetails }, coverDataUrl: null }, bookDraft: null, bookVisible: false, bookSaving: false, bookSaveError: false, selected: 'Часть/Глава.md', active: 'Часть/Глава.md', busy: false, error: null,
    tabs: [{ path: 'Часть/Глава.md', content: 'Текст', savedContent: 'Текст', revision: 'r1', mode: 'visual', saving: false, saveError: false }] });
  await act(async () => root.render(<Explorer onAction={action} />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); });
const button = (path: string) => container.querySelector<HTMLButtonElement>(`button[title="${path}"]`)!;
async function rename() {
  await act(async () => button('Часть/Глава.md').dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true })));
  return container.querySelector<HTMLInputElement>('.tree-rename input')!;
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function key(input: HTMLElement, value: string) {
  await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true })));
}
function transfer() {
  const data = new Map<string, string>();
  return { effectAllowed: '', dropEffect: '', setData: (type: string, value: string) => data.set(type, value), getData: (type: string) => data.get(type) ?? '' };
}
async function drag(target: Element, type: string, dataTransfer: ReturnType<typeof transfer>) {
  await act(async () => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer }); target.dispatchEvent(event);
  });
}

it('F2 выделяет имя без расширения, Escape отменяет переименование', async () => {
  const input = await rename();
  expect(document.activeElement).toBe(input);
  expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe('Глава');
  await type(input, 'Другое.md'); await key(input, 'Escape');
  expect(container.querySelector('.tree-rename')).toBeNull();
  expect(window.quill.move).not.toHaveBeenCalled();
});

it('меню многоточия открывается справа поверх приложения, вне дерева файлов', async () => {
  const trigger = container.querySelector<HTMLButtonElement>('[aria-label="Действия: Часть"]')!;
  trigger.getBoundingClientRect = () => ({ left: 280, right: 302, top: 150, bottom: 173, width: 22, height: 23 }) as DOMRect;
  const rows = container.querySelectorAll('.tree-row').length;
  await act(async () => trigger.click());
  const menu = document.body.querySelector<HTMLDivElement>('.entry-menu')!;
  expect(menu.parentElement).toBe(document.body);
  expect(menu.style.left).toBe('308px'); expect(menu.style.top).toBe('150px');
  expect(container.querySelector('.entry-menu')).toBeNull();
  expect(container.querySelectorAll('.tree-row')).toHaveLength(rows);
  expect(document.activeElement).toBe(menu.querySelector('button'));
  await key(menu, 'Escape');
  expect(document.body.querySelector('.entry-menu')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('наведение открывает меню через полсекунды без перехвата фокуса, короткое наведение отменяется', async () => {
  vi.useFakeTimers();
  const trigger = container.querySelector<HTMLButtonElement>('[aria-label="Действия: Часть"]')!;
  const focused = button('Часть'); focused.focus();
  await act(async () => trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
  await act(async () => vi.advanceTimersByTime(300));
  expect(document.body.querySelector('.entry-menu')).toBeNull();
  await act(async () => trigger.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
  await act(async () => vi.advanceTimersByTime(500));
  expect(document.body.querySelector('.entry-menu')).toBeNull();
  await act(async () => trigger.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
  await act(async () => vi.advanceTimersByTime(500));
  expect(document.body.querySelector('.entry-menu')).not.toBeNull();
  expect(document.activeElement).toBe(focused);
  await act(async () => trigger.click());
  const menu = document.body.querySelector<HTMLDivElement>('.entry-menu')!;
  expect(menu).not.toBeNull(); expect(document.activeElement).toBe(menu.querySelector('button'));
  await key(menu, 'Escape');
  expect(document.body.querySelector('.entry-menu')).toBeNull();
});

it('всплывающее меню переименовывает в строке и закрывается по клику снаружи', async () => {
  const trigger = container.querySelector<HTMLButtonElement>('[aria-label="Действия: Глава.md"]')!;
  await act(async () => trigger.click());
  const rename = [...document.body.querySelectorAll<HTMLButtonElement>('.entry-menu button')].find(item => item.textContent?.startsWith('Переименовать'))!;
  await act(async () => rename.click());
  expect(document.body.querySelector('.entry-menu')).toBeNull();
  const input = container.querySelector<HTMLInputElement>('.tree-rename input')!;
  expect(document.activeElement).toBe(input);
  await key(input, 'Escape');
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Действия: Глава.md"]')!.click());
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(document.body.querySelector('.entry-menu')).toBeNull();
});

it('Enter переименовывает файл в текущей папке и обновляет открытую вкладку', async () => {
  const input = await rename(); await type(input, 'Финал.md');
  tree[0].children = [{ name: 'Финал.md', path: 'Часть/Финал.md', kind: 'file' }];
  await key(input, 'Enter');
  expect(window.quill.move).toHaveBeenCalledExactlyOnceWith('Часть/Глава.md', 'Часть/Финал.md');
  expect(useWorkspace.getState().tabs[0].path).toBe('Часть/Финал.md');
  expect(useWorkspace.getState().active).toBe('Часть/Финал.md');
  expect(useWorkspace.getState().tabs[0].content).toBe('Текст');
  expect(container.querySelector('.tree-rename')).toBeNull();
});

it('ошибка совпадения имени оставляет поле открытым и сохраняет старый путь', async () => {
  vi.mocked(window.quill.move).mockResolvedValue({ ok: false, error: 'Элемент с таким именем уже существует.' });
  const input = await rename(); await type(input, 'Занято.md'); await key(input, 'Enter');
  expect(container.querySelector('[role="alert"]')!.textContent).toContain('уже существует');
  expect(document.activeElement).toBe(input);
  expect(useWorkspace.getState().tabs[0].path).toBe('Часть/Глава.md');
});

it('запрещает ввод путей вместо имени', async () => {
  const input = await rename(); await type(input, '../Глава.md'); await key(input, 'Enter');
  expect(window.quill.move).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-invalid')).toBe('true');
});

it('перетаскивание переносит файл в папку и обновляет открытую вкладку', async () => {
  const data = transfer();
  await drag(button('Часть/Глава.md'), 'dragstart', data);
  await drag(button('Архив'), 'dragover', data);
  expect(button('Архив').closest('.tree-row')!.classList.contains('drop-target')).toBe(true);
  await drag(button('Архив'), 'drop', data);
  expect(window.quill.move).toHaveBeenCalledExactlyOnceWith('Часть/Глава.md', 'Архив/Глава.md');
  expect(useWorkspace.getState().active).toBe('Архив/Глава.md');
});

it('перетаскивание на пустое место возвращает файл в корень', async () => {
  const data = transfer(); await drag(button('Часть/Глава.md'), 'dragstart', data);
  await drag(container.querySelector('.file-tree')!, 'drop', data);
  expect(window.quill.move).toHaveBeenCalledExactlyOnceWith('Часть/Глава.md', 'Глава.md');
});

it('нельзя переместить папку в себя, а файл — в его текущую папку', async () => {
  const data = transfer(); await drag(button('Часть'), 'dragstart', data);
  await drag(button('Часть/Глава.md'), 'drop', data);
  expect(window.quill.move).not.toHaveBeenCalled();
  await drag(button('Часть/Глава.md'), 'dragstart', data);
  await drag(button('Часть'), 'drop', data);
  expect(window.quill.move).not.toHaveBeenCalled();
});

it('внешнее перетаскивание не перемещает файлы проекта', async () => {
  const data = transfer(); data.setData('text/plain', 'Часть/Глава.md');
  await drag(button('Архив'), 'drop', data);
  expect(window.quill.move).not.toHaveBeenCalled();
});
