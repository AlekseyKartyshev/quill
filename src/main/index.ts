import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { Settings } from './settings.ts';
import { Projects } from './projects.ts';
import { createWindow } from './window.ts';

if (!app.requestSingleInstanceLock()) {
  console.info('[Quill] Другой экземпляр приложения уже запущен. Второй экземпляр завершается.');
  app.quit();
}
else {
  app.setName('Quill');
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (window?.isMinimized()) window.restore();
    window?.show();
    window?.focus();
  });
  void app.whenReady().then(async () => {
    const settings = new Settings(path.join(app.getPath('userData'), 'config'));
    await settings.load();
    const projects = new Projects(settings);
    createWindow(settings, projects);
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(settings, projects); });
  }).catch(error => {
    console.error('[Quill startup]', error);
    dialog.showErrorBox('Ошибка запуска Quill', String(error));
    app.exit(1);
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
