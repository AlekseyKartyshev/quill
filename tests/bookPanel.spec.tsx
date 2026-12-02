import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Project, QuillAPI } from '../src/shared/types';
import { BookPanel } from '../src/renderer/components/Book/BookPanel';
import { Sidebar } from '../src/renderer/components/Sidebar/Sidebar';
import { useWorkspace } from '../src/renderer/stores/workspace';
import { defaultBookDetails } from '../src/shared/bookDetails';
import { normalizeBookPreferences } from '../src/main/bookSettings';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let project: Project;
beforeEach(async () => {
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  project = { root: 'C:/Книга', name: 'Книга', tree: [], preferences: normalizeBookPreferences(null), book: { ...defaultBookDetails, author: 'Автор' }, coverDataUrl: null };
  window.quill = { setDirty: vi.fn(), saveBook: vi.fn().mockImplementation(async (_root, details) => ({ ok: true, value: details })),
    renameBook: vi.fn().mockImplementation(async (_root, name) => ({ ok: true, value: { ...project, root: `C:/${name}`, name } })),
    bookCover: vi.fn().mockResolvedValue({ ok: true, value: { cover: true, dataUrl: 'data:image/png;base64,abc' } }),
  } as unknown as QuillAPI;
  useWorkspace.setState({ project, bookVisible: false, bookDraft: null, bookSaving: false, bookSaveError: false, busy: false, error: null, tabs: [] });
  await act(async () => root.render(<><Sidebar onAction={vi.fn()} /><BookPanel /></>));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });
const field = (label: string) => [...container.querySelectorAll<HTMLLabelElement>('.book-field')].find(item => item.firstElementChild?.textContent === label)!.querySelector<HTMLInputElement>('input, textarea')!;
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
it('вместо бокового логотипа открывает раздел книги и показывает сохранённые данные', async () => {
  expect(container.querySelector('.quill-logo')).toBeNull();
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="О книге"]')!.click());
  expect(useWorkspace.getState().bookVisible).toBe(true);
  expect(field('Автор').value).toBe('Автор'); expect(field('Название книги').value).toBe('Книга');
  expect(field('Аннотация')).not.toBeNull(); expect(field('Номер в серии')).not.toBeNull();
});
it('редактирует сведения независимо от имени папки и сохраняет их в текущую книгу', async () => {
  await type(field('Автор'), 'Новое имя');
  expect(useWorkspace.getState().bookDraft!.author).toBe('Новое имя');
  await act(async () => useWorkspace.getState().saveBook());
  expect(window.quill.saveBook).toHaveBeenCalledWith(project.root, { ...project.book, author: 'Новое имя' });
  expect(useWorkspace.getState().project!.name).toBe('Книга');
  expect(useWorkspace.getState().bookDraft).toBeNull();
});
it('переименовывает папку только отдельной командой', async () => {
  await type(field('Название книги'), 'Новая книга'); expect(window.quill.renameBook).not.toHaveBeenCalled();
  await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  expect(window.quill.renameBook).toHaveBeenCalledExactlyOnceWith('C:/Книга', 'Новая книга');
  expect(field('Название книги').value).toBe('Новая книга');
});
it('выбор обложки обновляет предпросмотр', async () => {
  await act(async () => container.querySelector<HTMLButtonElement>('.book-cover-button')!.click());
  expect(window.quill.bookCover).toHaveBeenCalledExactlyOnceWith('C:/Книга', 'choose');
  expect(container.querySelector<HTMLImageElement>('.book-cover img')!.src).toBe('data:image/png;base64,abc');
});
