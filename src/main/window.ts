import path from 'node:path';
import { app, BrowserWindow, dialog, screen } from 'electron';
import type { Settings } from './settings.ts';
import type { Projects } from './projects.ts';
import { registerIPC } from './ipc.ts';
import { installMenu } from './menu.ts';
import { watchStartup } from './startup.ts';

export function createWindow(settings: Settings, projects: Projects): BrowserWindow {
  const saved = settings.value.window;
  const visible = saved.x !== undefined && saved.y !== undefined && screen.getAllDisplays().some(display => {
    const area = display.workArea;
    return saved.x! + saved.width > area.x + 100 && saved.x! < area.x + area.width - 100 && saved.y! >= area.y && saved.y! < area.y + area.height - 100;
  });
  const window = new BrowserWindow({
    width: saved.width, height: saved.height, minWidth: 800, minHeight: 550,
    ...(visible ? { x: saved.x, y: saved.y } : {}),
    title: 'Quill', backgroundColor: '#242220', show: true,
    icon: path.join(app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), 'assets'), 'quill.png'),
    titleBarStyle: 'hidden',
    // Leave the last pixel of the 40px header visible below native controls
    // so its bottom border continues across the entire window.
    titleBarOverlay: { color: '#1b1917', symbolColor: '#bfb6ad', height: 39 },
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      spellcheck: true, webSecurity: true,
    },
  });
  let dirty = false;
  const startup = MAIN_WINDOW_VITE_DEV_SERVER_URL ? watchStartup({
    reload: () => {
      console.info('[Quill] Интерфейс ещё не запустился. Повторяем загрузку страницы разработки.');
      window.webContents.reloadIgnoringCache();
    },
    isDirty: () => dirty,
    onFailure: () => console.error('[Quill] Интерфейс не сообщил о готовности после повторной загрузки.'),
  }) : undefined;
  let permitClose = false;
  let asking = false;
  let quitRequested = false;
  const onQuit = () => { quitRequested = true; };
  app.on('before-quit', onQuit);
  let geometryTimer: ReturnType<typeof setTimeout>;
  const persistGeometry = () => settings.update({ window: { ...window.getNormalBounds(), maximized: window.isMaximized() } });
  const scheduleGeometry = () => {
    clearTimeout(geometryTimer);
    geometryTimer = setTimeout(() => { void persistGeometry().catch(console.error); }, 300);
  };
  const unregister = registerIPC(window, projects, settings, {
    ready: () => startup?.ready(),
    setDirty: value => { dirty = value; window.setDocumentEdited(value); },
    close: () => { if (!dirty) window.close(); },
  });
  installMenu(window);
  window.setMenuBarVisibility(false);
  window.webContents.on('preload-error', (_event, file, error) => {
    console.error('[Quill preload]', file, error);
  });
  window.webContents.on('console-message', details => {
    if (details.level === 'error') console.error(`[Quill renderer] ${details.message} (${details.sourceId}:${details.lineNumber})`);
  });
  window.webContents.on('did-fail-load', (_event, code, description, url, mainFrame) => {
    if (mainFrame) console.error(`[Quill load] ${code}: ${description} (${url})`);
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Quill renderer exited]', details.reason, details.exitCode);
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  window.webContents.on('will-prevent-unload', event => { if (permitClose) event.preventDefault(); });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.webContents.session.setPermissionCheckHandler(() => false);
  window.on('resize', scheduleGeometry);
  window.on('move', scheduleGeometry);
  window.on('maximize', scheduleGeometry);
  window.on('unmaximize', scheduleGeometry);
  window.on('close', event => {
    if (permitClose) return;
    event.preventDefault();
    if (asking) return;
    asking = true;
    void (async () => {
      try {
        if (dirty) {
          const { response } = await dialog.showMessageBox(window, {
            type: 'warning', title: 'Закрыть Quill?', message: 'Сохранить изменения перед выходом?',
            buttons: ['Сохранить и выйти', 'Выйти без сохранения', 'Отмена'], defaultId: 0, cancelId: 2, noLink: true,
          });
          if (response === 2) { quitRequested = false; return; }
          if (response === 0) { window.webContents.send('quill:command', 'save-and-close'); return; }
        }
        await persistGeometry();
        await settings.flush();
        await projects.bookSettings?.flush();
        permitClose = true;
        if (quitRequested) app.quit();
        else window.close();
      } catch (error) { dialog.showErrorBox('Не удалось закрыть Quill', String(error)); }
      finally { asking = false; }
    })();
  });
  window.on('closed', () => { startup?.dispose(); clearTimeout(geometryTimer); app.removeListener('before-quit', onQuit); unregister(); });
  if (saved.maximized) window.maximize();
  const loading = MAIN_WINDOW_VITE_DEV_SERVER_URL
    ? window.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL)
    : window.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  void loading.catch(error => console.error('[Quill interface load failed]', error));
  return window;
}
