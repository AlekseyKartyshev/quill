import * as fs from 'node:fs/promises';
import path from 'node:path';
import { dialog, nativeImage, type BrowserWindow } from 'electron';
import { ProjectFiles } from './filesystem.ts';
import type { Project } from '../shared/types.ts';
import type { Settings } from './settings.ts';
import { BookSettings } from './bookSettings.ts';
import { BookDocument, renameBookFolder } from './bookDetails.ts';

export class Projects {
  files: ProjectFiles | null = null;
  bookSettings: BookSettings | null = null;
  book: BookDocument | null = null;
  constructor(private settings: Settings) {}
  require(): ProjectFiles {
    if (!this.files) throw new Error('Сначала откройте папку книги.');
    return this.files;
  }
  async open(root: string): Promise<Project> {
    const files = await ProjectFiles.open(root);
    const tree = await files.tree();
    const bookSettings = new BookSettings(files);
    // Migrate the last opened book's existing preferences once, without
    // carrying its future changes over to other books.
    const previous = this.settings.value;
    const migrate = previous.lastProject && path.resolve(previous.lastProject).toLowerCase() === files.root.toLowerCase();
    await bookSettings.load(migrate ? previous : undefined);
    const book = new BookDocument(files);
    await book.load();
    const coverDataUrl = await book.coverDataUrl();
    await this.bookSettings?.flush();
    await this.settings.update({ lastProject: files.root });
    this.files = files;
    this.bookSettings = bookSettings;
    this.book = book;
    return { root: files.root, name: path.basename(files.root) || files.root, tree, preferences: bookSettings.value, book: book.value, coverDataUrl };
  }
  async snapshot(): Promise<Project> {
    const files = this.require();
    return { root: files.root, name: path.basename(files.root), tree: await files.tree(), preferences: this.bookSettings!.value, book: this.book!.value, coverDataUrl: await this.book!.coverDataUrl() };
  }
  checkRoot(root: unknown): void {
    if (root !== this.require().root) throw new Error('Книга уже сменилась. Откройте её данные заново.');
  }
  async rename(name: string): Promise<Project> {
    const original = this.require();
    await this.bookSettings?.flush();
    const root = await renameBookFolder(original.root, name);
    try { return await this.open(root); }
    catch (error) {
      if (root !== original.root) await fs.rename(root, original.root);
      await this.settings.update({ lastProject: original.root }).catch(console.error);
      throw error;
    }
  }
  async cover(window: BrowserWindow, action: 'choose' | 'remove'): Promise<{ cover: boolean; dataUrl: string | null } | null> {
    this.require();
    if (action === 'remove') { await this.book!.setCover(null); return { cover: false, dataUrl: null }; }
    const chosen = await dialog.showOpenDialog(window, { title: 'Выбрать обложку', properties: ['openFile'], filters: [{ name: 'Изображения', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (chosen.canceled) return null;
    const file = chosen.filePaths[0];
    if ((await fs.stat(file)).size > 10 * 1024 * 1024) throw new Error('Выберите изображение размером до 10 МБ.');
    const image = nativeImage.createFromBuffer(await fs.readFile(file));
    const size = image.getSize();
    if (image.isEmpty() || size.width * size.height > 20000000) throw new Error('Не удалось прочитать обложку. Выберите PNG, JPEG или WebP до 20 мегапикселей.');
    const png = image.toPNG();
    if (png.length > 20 * 1024 * 1024) throw new Error('Обложка слишком большая после обработки. Выберите изображение меньшего размера.');
    await this.book!.setCover(png);
    return { cover: true, dataUrl: await this.book!.coverDataUrl() };
  }
  async choose(window: BrowserWindow, create: boolean): Promise<Project | null> {
    if (create) {
      const result = await dialog.showSaveDialog(window, {
        title: 'Создать папку книги', buttonLabel: 'Создать книгу', defaultPath: 'Моя книга',
        properties: ['createDirectory', 'showOverwriteConfirmation'],
      });
      if (result.canceled || !result.filePath) return null;
      // mkdir without recursive refuses to overwrite an existing project.
      await fs.mkdir(result.filePath);
      await fs.mkdir(path.join(result.filePath, 'Рукопись'));
      await fs.mkdir(path.join(result.filePath, 'Заметки'));
      await fs.writeFile(path.join(result.filePath, 'Рукопись', 'Глава 1.md'), '# Глава 1\n\n', { flag: 'wx' });
      return this.open(result.filePath);
    }
    const result = await dialog.showOpenDialog(window, { title: 'Открыть папку книги', properties: ['openDirectory'] });
    return result.canceled ? null : this.open(result.filePaths[0]);
  }
  async close(): Promise<void> {
    await this.bookSettings?.flush();
    await this.settings.update({ lastProject: null });
    this.files = null;
    this.bookSettings = null;
    this.book = null;
  }
}
