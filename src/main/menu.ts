import { Menu, type BrowserWindow } from 'electron';
import type { AppCommand } from '../shared/types.ts';

export function installMenu(window: BrowserWindow): void {
  const command = (value: AppCommand) => () => window.webContents.send('quill:command', value);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { id: 'file', label: 'Файл', submenu: [
      { label: 'Создать книгу…', accelerator: 'CmdOrCtrl+Shift+N', click: command('new-project') },
      { label: 'Открыть папку…', accelerator: 'CmdOrCtrl+O', click: command('open-project') },
      { label: 'Закрыть проект', click: command('close-project') },
      { type: 'separator' },
      { label: 'Новая глава…', accelerator: 'CmdOrCtrl+N', click: command('new-file') },
      { label: 'Сохранить', accelerator: 'CmdOrCtrl+S', click: command('save') },
      { label: 'Сохранить всё', accelerator: 'CmdOrCtrl+Shift+S', click: command('save-all') },
      { label: 'Закрыть вкладку', accelerator: 'CmdOrCtrl+W', click: command('close-tab') },
      { type: 'separator' }, { role: 'quit', label: 'Выйти' },
    ] },
    { id: 'edit', label: 'Правка', submenu: [
      { role: 'undo', label: 'Отменить' }, { role: 'redo', label: 'Повторить' },
      { type: 'separator' }, { role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' },
      { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выделить всё' },
    ] },
    { id: 'view', label: 'Вид', submenu: [
      { label: 'Боковая панель', accelerator: 'CmdOrCtrl+Shift+E', click: command('toggle-sidebar') },
      { type: 'separator' }, { role: 'resetZoom', label: 'Сбросить масштаб' },
      { role: 'zoomIn', label: 'Увеличить' }, { role: 'zoomOut', label: 'Уменьшить' },
      { role: 'togglefullscreen', label: 'Полный экран' },
      ...(!process.env.NODE_ENV || process.env.NODE_ENV !== 'production' ? [{ role: 'toggleDevTools' as const, label: 'Инструменты разработчика' }] : []),
    ] },
  ]));
}
