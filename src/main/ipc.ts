import { app, dialog, ipcMain, shell, type BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import type { Preferences, Result } from '../shared/types.ts';
import type { Projects } from './projects.ts';
import type { Settings } from './settings.ts';
import { normalizeEditorPreferences } from '../shared/editorPreferences.ts';
import { normalizeBookDetails } from '../shared/bookDetails.ts';
import { Templates } from './templates.ts';

export function registerIPC(window: BrowserWindow, projects: Projects, settings: Settings, lifecycle: { setDirty: (dirty: boolean) => void; close: () => void; ready: () => void }): () => void {
  let queue = Promise.resolve();
  const trusted = (event: IpcMainInvokeEvent) => event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame;
  const channels: string[] = [];
  const handle = (channel: string, fn: (...args: any[]) => unknown) => {
    channels.push(channel);
    ipcMain.handle(channel, (event, ...args): Promise<Result<unknown>> => {
      if (!trusted(event)) return Promise.resolve({ ok: false, error: 'Недопустимый отправитель.' });
      // Serialize reads, writes and project transitions to avoid races across roots.
      const result = queue.then(async (): Promise<Result<unknown>> => {
        try { return { ok: true, value: await fn(...args) }; }
        catch (error) { return { ok: false, error: explainError(error) }; }
      });
      queue = result.then(() => {});
      return result;
    });
  };
  handle('quill:menu-action', (action: unknown) => {
    const contents = window.webContents;
    switch (action) {
      case 'undo': contents.undo(); break;
      case 'redo': contents.redo(); break;
      case 'cut': contents.cut(); break;
      case 'copy': contents.copy(); break;
      case 'paste': contents.paste(); break;
      case 'selectAll': contents.selectAll(); break;
      case 'resetZoom': contents.setZoomLevel(0); break;
      case 'zoomIn': contents.setZoomLevel(Math.min(9, contents.getZoomLevel() + 0.5)); break;
      case 'zoomOut': contents.setZoomLevel(Math.max(-5, contents.getZoomLevel() - 0.5)); break;
      case 'togglefullscreen': window.setFullScreen(!window.isFullScreen()); break;
      case 'toggleDevTools': if (!app.isPackaged) contents.toggleDevTools(); break;
      case 'quit': app.quit(); break;
      default: throw new Error('Недопустимая команда меню.');
    }
  });
  handle('quill:bootstrap', async () => {
    let project = null;
    let warning: string | undefined;
    if (projects.files) {
      project = await projects.snapshot();
    } else if (settings.value.lastProject) {
      try { project = await projects.open(settings.value.lastProject); }
      catch (error) { warning = `Не удалось восстановить последнюю книгу: ${explainError(error)}`; }
    }
    return { preferences: settings.value, project, warning };
  });
  handle('quill:project-open', (create: unknown) => {
    if (typeof create !== 'boolean') throw new Error('Недопустимый аргумент.');
    return projects.choose(window, create);
  });
  handle('quill:project-close', () => projects.close());
  handle('quill:book-save', (root: unknown, details: unknown) => {
    projects.checkRoot(root);
    if (!details || typeof details !== 'object' || Array.isArray(details)) throw new Error('Недопустимые данные книги.');
    return projects.book!.save({ ...normalizeBookDetails(details), cover: projects.book!.value.cover });
  });
  handle('quill:book-rename', (root: unknown, name: unknown) => {
    projects.checkRoot(root);
    if (typeof name !== 'string') throw new Error('Недопустимое название книги.');
    return projects.rename(name);
  });
  handle('quill:book-cover', (root: unknown, action: unknown) => {
    projects.checkRoot(root);
    if (action !== 'choose' && action !== 'remove') throw new Error('Недопустимая команда обложки.');
    return projects.cover(window, action);
  });
  handle('quill:tree', () => projects.require().tree());
  handle('quill:read', (relative: string) => projects.require().read(relative));
  handle('quill:read-image', (root: unknown, documentPath: unknown, source: unknown) => {
    projects.checkRoot(root);
    return projects.require().readImage(documentPath, source);
  });
  handle('quill:import-image', (root: unknown, bytes: unknown) => {
    projects.checkRoot(root);
    return projects.require().importImage(bytes);
  });
  handle('quill:write', (relative: string, content: unknown, revision: unknown) => projects.require().write(relative, content, revision));
  handle('quill:create', (parent: string, name: string, kind: string) => projects.require().create(parent, name, kind));
  handle('quill:create-new', (parent: string, kind: unknown, template: unknown) => {
    const files = projects.require();
    if (template !== undefined) {
      if (kind !== 'file') throw new Error('Шаблон можно применить только к документу.');
      return new Templates(files).create(parent, template);
    }
    return files.createNew(parent, kind);
  });
  handle('quill:template-read', (id: unknown) => new Templates(projects.require()).read(id));
  handle('quill:template-write', (id: unknown, content: unknown, revision: unknown) => new Templates(projects.require()).write(id, content, revision));
  handle('quill:move', (from: string, to: string) => projects.require().move(from, to));
  handle('quill:trash', async (relative: string) => {
    const absolute = await projects.require().resolve(relative);
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning', title: 'Переместить в корзину?',
      message: `Переместить «${relative}» в корзину?`,
      detail: 'Папка будет перемещена вместе со всем содержимым. Восстановление доступно через системную корзину.',
      buttons: ['Отмена', 'В корзину'], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (response !== 1) return false;
    await shell.trashItem(absolute);
    return true;
  });
  handle('quill:preferences', (patch: unknown) => {
    if (!patch || typeof patch !== 'object') throw new Error('Недопустимые настройки.');
    const data = patch as Record<string, unknown>;
    if (data.projectRoot !== (projects.files?.root ?? null)) throw new Error('Книга уже сменилась. Откройте настройки заново.');
    const safe: Partial<Preferences> = {};
    if ('sidebarWidth' in data) {
      if (typeof data.sidebarWidth !== 'number' || !Number.isFinite(data.sidebarWidth)) throw new Error('Недопустимая ширина.');
      safe.sidebarWidth = Math.max(190, Math.min(480, data.sidebarWidth));
    }
    if ('autosave' in data) {
      if (typeof data.autosave !== 'boolean') throw new Error('Недопустимая настройка.');
      safe.autosave = data.autosave;
    }
    if ('editor' in data) {
      if (!data.editor || typeof data.editor !== 'object' || Array.isArray(data.editor)) throw new Error('Недопустимые настройки редактора.');
      safe.editor = normalizeEditorPreferences(data.editor);
    }
    return projects.bookSettings ? projects.bookSettings.update(safe) : settings.update(safe);
  });
  handle('quill:confirm-unsaved', async () => {
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning', title: 'Несохранённые изменения', message: 'Сохранить изменения перед продолжением?',
      detail: 'Некоторые документы ещё не сохранены на диске.',
      buttons: ['Сохранить всё', 'Не сохранять', 'Отмена'], defaultId: 0, cancelId: 2, noLink: true,
    });
    return (['save', 'discard', 'cancel'] as const)[response];
  });
  const dirtyListener = (event: Electron.IpcMainEvent, dirty: unknown) => {
    if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && typeof dirty === 'boolean') lifecycle.setDirty(dirty);
  };
  const closeListener = (event: Electron.IpcMainEvent) => {
    if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame) lifecycle.close();
  };
  ipcMain.on('quill:dirty', dirtyListener);
  const readyListener = (event: Electron.IpcMainEvent) => {
    if (event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame) lifecycle.ready();
  };
  ipcMain.on('quill:renderer-ready', readyListener);
  ipcMain.on('quill:close-window', closeListener);
  return () => {
    channels.forEach(channel => ipcMain.removeHandler(channel));
    ipcMain.removeListener('quill:dirty', dirtyListener);
    ipcMain.removeListener('quill:renderer-ready', readyListener);
    ipcMain.removeListener('quill:close-window', closeListener);
  };
}

export function explainError(error: unknown): string {
  const code = (error as NodeJS.ErrnoException)?.code;
  const messages: Record<string, string> = {
    ENOENT: 'Файл или папка больше не существует. Обновите проводник.',
    EEXIST: 'Элемент с таким именем уже существует.',
    EACCES: 'Нет прав доступа к файлу или папке.',
    EPERM: 'Операция запрещена. Возможно, файл открыт другой программой.',
    ENOSPC: 'На диске недостаточно свободного места.',
    EBUSY: 'Файл занят другой программой. Попробуйте ещё раз.',
  };
  return code && messages[code] || (error instanceof Error ? error.message : 'Не удалось выполнить операцию.');
}
