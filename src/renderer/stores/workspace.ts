import { create } from 'zustand';
import type { BookDetails, DocumentData, EditorPreferences, FileNode, Project, Result } from '../../shared/types';
import { normalizeBookDetails } from '../../shared/bookDetails';
import type { TemplateId } from '../../shared/templates';
import { defaultEditorPreferences, normalizeEditorPreferences } from '../../shared/editorPreferences';

export const unwrap = <T,>(result: Result<T>): T => {
  if (!result.ok) throw new Error(result.error);
  return result.value;
};
export const message = (error: unknown) => error instanceof Error ? error.message : String(error);
export interface Tab extends DocumentData {
  templateId?: TemplateId;
  savedContent: string;
  mode: 'visual' | 'source';
  saving: boolean;
  saveError: boolean;
}
interface Workspace {
  pendingRename: FileNode | null;
  bookVisible: boolean;
  bookDraft: BookDetails | null;
  bookSaving: boolean;
  bookSaveError: boolean;
  updateBook(patch: Partial<BookDetails>): void;
  saveBook(): Promise<boolean>;
  renameBook(name: string): Promise<void>;
  changeCover(action: 'choose' | 'remove'): Promise<void>;
  project: Project | null;
  tabs: Tab[];
  active: string | null;
  selected: string;
  ready: boolean;
  busy: boolean;
  error: string | null;
  autosave: boolean;
  editorPreferences: EditorPreferences;
  setEditorPreferences(patch: Partial<EditorPreferences>): Promise<void>;
  sidebarWidth: number;
  sidebarVisible: boolean;
  savedAt: number | null;
  initialize(): Promise<void>;
  openProject(create: boolean): Promise<void>;
  closeProject(): Promise<void>;
  refresh(): Promise<void>;
  openFile(path: string): Promise<void>;
  closeTab(path: string): Promise<void>;
  updateContent(path: string, content: string): void;
  save(path: string): Promise<boolean>;
  saveAll(): Promise<boolean>;
  confirm(paths?: string[]): Promise<boolean>;
  createEntry(parent: string, kind: FileNode['kind'], template?: TemplateId): Promise<void>;
  openTemplate(id: TemplateId): Promise<void>;
  moveEntry(from: string, to: string): Promise<void>;
  trashEntry(path: string): Promise<void>;
  setAutosave(value: boolean): Promise<void>;
  setSidebarWidth(value: number): void;
}
const inFlight = new Map<string, Promise<boolean>>();
let bookInFlight: Promise<boolean> | null = null;
const isWithin = (candidate: string, path: string) => candidate === path || candidate.startsWith(`${path}/`);
export const dirty = (tab: Tab) => tab.content !== tab.savedContent;
export const bookDirty = (state: Pick<Workspace, 'project' | 'bookDraft'>) => Boolean(state.project && state.bookDraft && JSON.stringify(state.bookDraft) !== JSON.stringify(state.project.book));

export const useWorkspace = create<Workspace>((set, get) => ({
  project: null, tabs: [], active: null, selected: '', ready: false, busy: false,
  pendingRename: null,
  bookVisible: false, bookDraft: null, bookSaving: false, bookSaveError: false,
  error: null, autosave: true, sidebarWidth: 264, sidebarVisible: true, savedAt: null,
  editorPreferences: { ...defaultEditorPreferences },
  async initialize() {
    try {
      const { project, preferences, warning } = unwrap(await window.quill.bootstrap());
      const scoped = project?.preferences ?? preferences;
      set({ project, pendingRename: null, bookDraft: null, bookSaveError: false, autosave: scoped.autosave, sidebarWidth: scoped.sidebarWidth, editorPreferences: normalizeEditorPreferences(scoped.editor), error: warning ?? null });
    } catch (error) { set({ error: message(error) }); }
    finally { set({ ready: true }); }
  },
  async openProject(create) {
    if (get().busy) return;
    set({ busy: true });
    try {
      if (!await get().confirm()) return;
      const project = unwrap(await window.quill.openProject(create));
      if (project) set({ project, pendingRename: null, bookVisible: false, bookDraft: null, bookSaveError: false, tabs: [], active: null, selected: '', savedAt: null,
        autosave: project.preferences.autosave, sidebarWidth: project.preferences.sidebarWidth, editorPreferences: normalizeEditorPreferences(project.preferences.editor) });
    } catch (error) { set({ error: message(error) }); }
    finally { set({ busy: false }); }
  },
  async closeProject() {
    if (get().busy || !get().project) return;
    set({ busy: true });
    try {
      if (!await get().confirm()) return;
      unwrap(await window.quill.closeProject());
      const { preferences } = unwrap(await window.quill.bootstrap());
      set({ project: null, pendingRename: null, bookVisible: false, bookDraft: null, bookSaveError: false, tabs: [], active: null, selected: '', savedAt: null,
        autosave: preferences.autosave, sidebarWidth: preferences.sidebarWidth, editorPreferences: normalizeEditorPreferences(preferences.editor) });
    } catch (error) { set({ error: message(error) }); }
    finally { set({ busy: false }); }
  },
  async refresh() {
    if (!get().project) return;
    const tree = unwrap(await window.quill.tree());
    set(state => ({ project: state.project ? { ...state.project, tree } : null }));
  },
  async openFile(path) {
    if (get().busy) return;
    if (get().tabs.some(tab => tab.path === path)) { set({ active: path, selected: path, bookVisible: false }); return; }
    set({ busy: true });
    try {
      const data = unwrap(await window.quill.read(path));
      set(state => ({ tabs: [...state.tabs, { ...data, savedContent: data.content, mode: 'visual', saving: false, saveError: false }], active: path, selected: path, bookVisible: false }));
    } catch (error) { set({ error: message(error) }); }
    finally { set({ busy: false }); }
  },
  async closeTab(path) {
    if (get().busy) return;
    set({ busy: true });
    try {
      if (!await get().confirm([path])) return;
      set(state => {
        const index = state.tabs.findIndex(tab => tab.path === path);
        const tabs = state.tabs.filter(tab => tab.path !== path);
        return { tabs, active: state.active === path ? tabs[Math.min(index, tabs.length - 1)]?.path ?? null : state.active };
      });
    } catch (error) { set({ error: message(error) }); }
    finally { set({ busy: false }); }
  },
  updateContent(path, content) {
    if (get().busy) return;
    set(state => ({ tabs: state.tabs.map(tab => tab.path === path ? { ...tab, content, saveError: false } : tab) }));
  },
  async save(path) {
    const pending = inFlight.get(path);
    if (pending) {
      if (!await pending) return false;
      return get().save(path);
    }
    const tab = get().tabs.find(tab => tab.path === path);
    if (!tab || !dirty(tab)) return true;
    const task = (async () => {
      set(state => ({ tabs: state.tabs.map(item => item.path === path ? { ...item, saving: true } : item) }));
      try {
        const saved = unwrap(await (tab.templateId
          ? window.quill.writeTemplate(tab.templateId, tab.content, tab.revision)
          : window.quill.write(path, tab.content, tab.revision)));
        set(state => ({ savedAt: Date.now(), tabs: state.tabs.map(item => item.path === path ? { ...item, revision: saved.revision, savedContent: saved.content, saving: false, saveError: false } : item) }));
        return true;
      } catch (error) {
        set(state => ({ error: message(error), tabs: state.tabs.map(item => item.path === path ? { ...item, saving: false, saveError: true } : item) }));
        return false;
      }
    })();
    inFlight.set(path, task);
    try { return await task; }
    finally { inFlight.delete(path); }
  },
  async saveAll() {
    if (!await get().saveBook()) return false;
    for (const tab of get().tabs) if (!await get().save(tab.path)) return false;
    return !get().tabs.some(dirty) && !bookDirty(get());
  },
  async confirm(paths) {
    // Wait for existing saves before asking or switching project roots.
    await Promise.all([...inFlight.values()]);
    if (bookInFlight) await bookInFlight;
    const affected = get().tabs.filter(tab => (!paths || paths.includes(tab.path)) && dirty(tab));
    const changedBook = !paths && bookDirty(get());
    if (!affected.length && !changedBook) return true;
    const choice = unwrap(await window.quill.confirmUnsaved());
    if (choice === 'cancel') return false;
    if (choice === 'save') {
      if (changedBook && !await get().saveBook()) return false;
      for (const tab of affected) if (!await get().save(tab.path)) return false;
    }
    return true;
  },
  async openTemplate(id) {
    if (get().busy || !get().project) return;
    const existing = get().tabs.find(tab => tab.templateId === id);
    if (existing) { set({ active: existing.path, bookVisible: false }); return; }
    set({ busy: true });
    try {
      const data = unwrap(await window.quill.readTemplate(id));
      set(state => ({ tabs: [...state.tabs, { ...data, templateId: id, savedContent: data.content, mode: 'source', saving: false, saveError: false }], active: data.path, bookVisible: false }));
    } finally { set({ busy: false }); }
  },
  async createEntry(parent, kind, template) {
    if (get().busy) return;
    set({ busy: true });
    let entry: FileNode | undefined;
    try {
      // A template edited in an open tab must be saved before making its copy.
      if (template && !await get().saveAll()) return;
      entry = unwrap(await (template ? window.quill.createNew(parent, kind, template) : window.quill.createNew(parent, kind)));
      await get().refresh();
      set({ selected: entry.path, sidebarVisible: true, bookVisible: false });
    } finally { set({ busy: false }); }
    if (entry?.kind === 'file') await get().openFile(entry.path);
    if (entry) set({ pendingRename: entry });
  },
  async moveEntry(from, to) {
    if (get().busy) return;
    set({ busy: true });
    try {
      // Saving first keeps in-flight writes tied to their original path.
      if (!await get().saveAll()) throw new Error('Перемещение отменено: сначала сохраните изменения во вкладках.');
      unwrap(await window.quill.move(from, to));
      const remap = (value: string) => isWithin(value, from) ? to + value.slice(from.length) : value;
      set(state => ({ tabs: state.tabs.map(tab => ({ ...tab, path: remap(tab.path) })), active: state.active ? remap(state.active) : null, selected: to }));
      await get().refresh();
    } finally { set({ busy: false }); }
  },
  async trashEntry(path) {
    if (get().busy) return;
    set({ busy: true });
    try {
      const affected = get().tabs.filter(tab => isWithin(tab.path, path)).map(tab => tab.path);
      if (!await get().confirm(affected)) return;
      if (!unwrap(await window.quill.trash(path))) return;
      set(state => {
        const tabs = state.tabs.filter(tab => !isWithin(tab.path, path));
        return { tabs, active: state.active && isWithin(state.active, path) ? tabs.at(-1)?.path ?? null : state.active, selected: '' };
      });
      await get().refresh();
    } finally { set({ busy: false }); }
  },
  async setAutosave(value) {
    const projectRoot = get().project?.root ?? null;
    unwrap(await window.quill.preferences({ projectRoot, autosave: value }));
    if ((get().project?.root ?? null) === projectRoot) set({ autosave: value });
  },
  updateBook(patch) {
    if (!get().project || get().busy) return;
    set(state => ({ bookDraft: normalizeBookDetails({ ...(state.bookDraft ?? state.project!.book), ...patch }), bookSaveError: false }));
  },
  async saveBook() {
    if (bookInFlight) {
      if (!await bookInFlight) return false;
      return get().saveBook();
    }
    const { project, bookDraft } = get();
    if (!project || !bookDraft || !bookDirty(get())) return true;
    set({ bookSaving: true });
    const task = (async () => {
      try {
        const saved = unwrap(await window.quill.saveBook(project.root, bookDraft));
        if (get().project?.root === project.root) set(state => ({
          project: { ...state.project!, book: saved },
          bookDraft: JSON.stringify(state.bookDraft) === JSON.stringify(bookDraft) ? null : state.bookDraft,
          bookSaving: false, bookSaveError: false, savedAt: Date.now(),
        }));
        return true;
      } catch (error) {
        set({ bookSaving: false, bookSaveError: true, error: `Не удалось сохранить данные книги: ${message(error)}` });
        return false;
      }
    })();
    bookInFlight = task;
    try { return await task; } finally { bookInFlight = null; }
  },
  async renameBook(name) {
    const project = get().project;
    if (!project || get().busy) return;
    set({ busy: true });
    try {
      if (!await get().saveAll()) throw new Error('Сначала сохраните изменения книги.');
      const renamed = unwrap(await window.quill.renameBook(project.root, name));
      set({ project: renamed, bookDraft: null });
    } finally { set({ busy: false }); }
  },
  async changeCover(action) {
    const project = get().project;
    if (!project || get().busy) return;
    set({ busy: true });
    try {
      if (!await get().saveAll()) return;
      const cover = unwrap(await window.quill.bookCover(project.root, action));
      if (cover) set(state => ({ project: { ...state.project!, book: { ...state.project!.book, cover: cover.cover }, coverDataUrl: cover.dataUrl }, bookDraft: null }));
    } catch (error) { set({ error: message(error) }); }
    finally { set({ busy: false }); }
  },
  async setEditorPreferences(patch) {
    const editor = normalizeEditorPreferences({ ...get().editorPreferences, ...patch });
    set({ editorPreferences: editor });
    const projectRoot = get().project?.root ?? null;
    try { unwrap(await window.quill.preferences({ projectRoot, editor })); }
    catch (error) { set({ error: `Не удалось сохранить настройки редактора: ${message(error)}` }); }
  },
  setSidebarWidth(value) { set({ sidebarWidth: Math.max(190, Math.min(480, value)) }); },
}));

// Notify main synchronously with store changes so closing cannot race a React effect.
useWorkspace.subscribe(state => {
  window.quill?.setDirty(state.tabs.some(dirty) || bookDirty(state));
});
