import type { TemplateId } from './templates.ts';
export interface FileNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  children?: FileNode[];
}
export interface BookDetails {
  author: string;
  subtitle: string;
  annotation: string;
  series: string;
  seriesNumber: number | null;
  genre: string;
  language: string;
  status: 'idea' | 'draft' | 'revision' | 'finished';
  cover: boolean;
}
export interface Project { name: string; root: string; tree: FileNode[]; preferences: BookPreferences; book: BookDetails; coverDataUrl: string | null }
export type BookPreferences = Pick<Preferences, 'sidebarWidth' | 'autosave' | 'editor'>;
export interface DocumentData { path: string; content: string; revision: string }
export interface EditorPreferences {
  paragraphSpacing: number;
  lineHeight: number;
  letterSpacing: number;
  firstLineIndent: boolean;
  indentSize: number;
  showFileTitle: boolean;
  titleSize: number;
  titleBold: boolean;
  titleItalic: boolean;
  titleAlignment: 'left' | 'center' | 'right';
  typewriterMode: boolean;
}
export interface Preferences {
  lastProject: string | null;
  sidebarWidth: number;
  autosave: boolean;
  editor: EditorPreferences;
  window: { width: number; height: number; x?: number; y?: number; maximized: boolean };
}
export type AppCommand = 'new-project' | 'open-project' | 'close-project' | 'new-file' | 'save' | 'save-all' | 'close-tab' | 'toggle-sidebar' | 'save-and-close';
export type NativeMenuAction = 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll' | 'resetZoom' | 'zoomIn' | 'zoomOut' | 'togglefullscreen' | 'toggleDevTools' | 'quit';
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export interface QuillAPI {
  saveBook(root: string, details: BookDetails): Promise<Result<BookDetails>>;
  renameBook(root: string, name: string): Promise<Result<Project>>;
  bookCover(root: string, action: 'choose' | 'remove'): Promise<Result<{ cover: boolean; dataUrl: string | null } | null>>;
  menuAction(action: NativeMenuAction): Promise<Result<void>>;
  rendererReady(): void;
  bootstrap(): Promise<Result<{ preferences: Preferences; project: Project | null; warning?: string }>>;
  openProject(create: boolean): Promise<Result<Project | null>>;
  closeProject(): Promise<Result<void>>;
  tree(): Promise<Result<FileNode[]>>;
  read(path: string): Promise<Result<DocumentData>>;
  readImage(root: string, documentPath: string, source: string): Promise<Result<string>>;
  importImage(root: string, bytes: ArrayBuffer): Promise<Result<string>>;
  write(path: string, content: string, revision: string): Promise<Result<DocumentData>>;
  create(parent: string, name: string, kind: FileNode['kind']): Promise<Result<FileNode>>;
  createNew(parent: string, kind: FileNode['kind'], template?: TemplateId): Promise<Result<FileNode>>;
  readTemplate(id: TemplateId): Promise<Result<DocumentData>>;
  writeTemplate(id: TemplateId, content: string, revision: string): Promise<Result<DocumentData>>;
  move(from: string, to: string): Promise<Result<void>>;
  trash(path: string): Promise<Result<boolean>>;
  preferences(patch: { projectRoot: string | null; sidebarWidth?: number; autosave?: boolean; editor?: EditorPreferences }): Promise<Result<void>>;
  confirmUnsaved(): Promise<Result<'save' | 'discard' | 'cancel'>>;
  setDirty(dirty: boolean): void;
  closeWindow(): void;
  onCommand(callback: (command: AppCommand) => void): () => void;
}
