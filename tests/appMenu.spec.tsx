import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { QuillAPI } from '../src/shared/types';
import { AppMenu } from '../src/renderer/components/AppMenu';
import { useWorkspace } from '../src/renderer/stores/workspace';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const command = vi.fn();
beforeEach(async () => {
  command.mockClear();
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  window.quill = { setDirty: vi.fn(), menuAction: vi.fn().mockResolvedValue({ ok: true }) } as unknown as QuillAPI;
  useWorkspace.setState({ project: null, tabs: [], active: null, busy: false, sidebarVisible: true });
  await act(async () => root.render(<AppMenu onCommand={command} />));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const trigger = (label: string) => [...container.querySelectorAll<HTMLButtonElement>('[aria-haspopup]')].find(button => button.textContent === label)!;
const popup = () => container.querySelector<HTMLDivElement>('[role="menu"]')!;
const item = (label: string) => [...popup().querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes(label))!;
const click = async (target: HTMLElement) => { await act(async () => target.click()); };
const key = async (target: HTMLElement, value: string) => { await act(async () => target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }))); };

it('показывает стилизованное меню, команды и недоступные действия', async () => {
  await click(trigger('Файл'));
  expect(trigger('Файл').getAttribute('aria-expanded')).toBe('true');
  expect(item('Сохранить').getAttribute('aria-disabled')).toBe('true');
  expect(item('Открыть папку').textContent).toContain('Ctrl+O');
  await click(item('Открыть папку'));
  expect(command).toHaveBeenCalledExactlyOnceWith('open-project');
  expect(popup()).toBeNull();
});

it('стрелки пропускают недоступные команды, Escape возвращает фокус', async () => {
  await key(trigger('Файл'), 'ArrowDown');
  expect(document.activeElement).toBe(popup());
  await key(popup(), 'ArrowDown');
  expect(document.getElementById(popup().getAttribute('aria-activedescendant')!)!.textContent).toContain('Открыть папку');
  await key(popup(), 'ArrowDown');
  expect(document.getElementById(popup().getAttribute('aria-activedescendant')!)!.textContent).toBe('Выйти');
  await key(popup(), 'ArrowRight');
  expect(popup().getAttribute('aria-label')).toBe('Правка');
  await key(popup(), 'Escape');
  expect(popup()).toBeNull(); expect(document.activeElement).toBe(trigger('Правка'));
});

it('перед копированием возвращает фокус и выделение в текст', async () => {
  const editor = document.createElement('div'); editor.contentEditable = 'true'; editor.tabIndex = 0;
  editor.textContent = 'Копируем этот текст'; document.body.append(editor); editor.focus();
  const range = document.createRange(); range.setStart(editor.firstChild!, 0); range.setEnd(editor.firstChild!, 8);
  window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range);
  vi.mocked(window.quill.menuAction).mockImplementation(async action => {
    expect(action).toBe('copy'); expect(document.activeElement).toBe(editor);
    expect(window.getSelection()!.toString()).toBe('Копируем');
    return { ok: true, value: undefined };
  });
  try {
    await click(trigger('Правка')); await click(item('Копировать'));
    expect(window.quill.menuAction).toHaveBeenCalledExactlyOnceWith('copy');
  } finally { editor.remove(); }
});

it('показывает состояние боковой панели и закрывает меню по клику снаружи', async () => {
  await click(trigger('Вид'));
  expect(item('Боковая панель').getAttribute('aria-checked')).toBe('true');
  await click(item('Боковая панель')); expect(command).toHaveBeenCalledWith('toggle-sidebar');
  await click(trigger('Вид'));
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  expect(popup()).toBeNull();
});
