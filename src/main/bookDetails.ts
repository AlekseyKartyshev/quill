import * as fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite, type ProjectFiles } from './filesystem.ts';
import { defaultBookDetails, normalizeBookDetails } from '../shared/bookDetails.ts';
import type { BookDetails } from '../shared/types.ts';

export class BookDocument {
  value: BookDetails = { ...defaultBookDetails };
  private readonly files: ProjectFiles;
  constructor(files: ProjectFiles) { this.files = files; }
  async load(): Promise<void> {
    const file = await this.files.resolve('.quill/book.json', false, true, true);
    let raw: string;
    try { raw = await fs.readFile(file, 'utf8'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    try {
      const data: unknown = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Некорректные данные книги.');
      this.value = normalizeBookDetails(data);
    } catch {
      const backup = await this.files.resolve(`.quill/book-damaged-${Date.now()}.json`, false, true, true);
      await fs.writeFile(backup, raw, { flag: 'wx' });
    }
  }
  async save(details: BookDetails): Promise<BookDetails> {
    const value = normalizeBookDetails(details);
    await atomicWrite(await this.files.resolve('.quill/book.json', false, true, true), JSON.stringify(value, null, 2));
    this.value = value;
    return value;
  }
  async coverDataUrl(): Promise<string | null> {
    if (!this.value.cover) return null;
    try {
      const file = await this.files.resolve('.quill/cover.png', false, false, true);
      if ((await fs.stat(file)).size > 20 * 1024 * 1024) throw new Error('Обложка слишком большая.');
      return `data:image/png;base64,${(await fs.readFile(file)).toString('base64')}`;
    } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  }
  async setCover(png: Buffer | null): Promise<void> {
    if (png) {
      await atomicWrite(await this.files.resolve('.quill/cover.png', false, true, true), png);
    }
    // Keep an old cover on disk when removing it, so a failed metadata write
    // cannot leave the previously saved book pointing at a missing image.
    await this.save({ ...this.value, cover: png !== null });
  }
}

export async function renameBookFolder(root: string, name: string): Promise<string> {
  if (!name.trim() || name.length > 180 || /[\\/\x00-\x1f<>:"|?*]/.test(name) || /[. ]$/.test(name) || name.startsWith('.') || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) {
    throw new Error('Введите допустимое название книги без служебных символов.');
  }
  if (path.dirname(root) === root) throw new Error('Нельзя переименовать корень диска.');
  const target = path.join(path.dirname(root), name);
  if (target === root) return root;
  try {
    await fs.lstat(target);
    if (!(process.platform === 'win32' && target.toLowerCase() === root.toLowerCase())) throw new Error('Папка с таким названием уже существует.');
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  await fs.rename(root, target);
  return target;
}
