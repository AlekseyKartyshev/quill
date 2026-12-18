import * as fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { DocumentData, FileNode } from '../shared/types.ts';
import { MAX_IMAGE_BYTES } from '../shared/imageSettings.ts';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const revision = (content: string) => createHash('sha256').update(content).digest('hex');
export const isMarkdown = (name: string) => /\.(md|markdown)$/i.test(name);

function imageMime(bytes: Buffer): string | undefined {
  const header = bytes.subarray(0, 12).toString('latin1');
  if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (/^GIF8[79]a/.test(header)) return 'image/gif';
  if (/^RIFF[\s\S]{4}WEBP/.test(header)) return 'image/webp';
}

export async function atomicWrite(file: string, content: string | Uint8Array): Promise<void> {
  const temporary = path.join(path.dirname(file), `.quill-${randomUUID()}.tmp`);
  let mode = 0o600;
  try { mode = (await fs.stat(file)).mode; } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  try {
    const handle = await fs.open(temporary, 'wx', mode);
    try { await handle.writeFile(content, 'utf8'); await handle.sync(); }
    finally { await handle.close(); }
    // Never delete the original as a fallback: a failed replace leaves it intact.
    await fs.rename(temporary, file);
  } finally { await fs.rm(temporary, { force: true }); }
}

export class ProjectFiles {
  readonly root: string;
  private constructor(root: string) { this.root = root; }

  static async open(root: string): Promise<ProjectFiles> {
    const realRoot = await fs.realpath(root);
    if (!(await fs.stat(realRoot)).isDirectory()) throw new Error('Выберите папку проекта.');
    return new ProjectFiles(realRoot);
  }

  async resolve(relative: unknown, allowRoot = false, allowMissing = false, allowConfig = false): Promise<string> {
    if ((await fs.lstat(this.root)).isSymbolicLink()) throw new Error('Папка проекта заменена символической ссылкой.');
    if (typeof relative !== 'string' || relative.includes('\0') || relative.includes('\\') || path.isAbsolute(relative)) {
      throw new Error('Недопустимый путь.');
    }
    if (!relative && allowRoot) return this.root;
    const parts = relative.split('/');
    if (!allowConfig && parts[0].toLowerCase() === '.quill') throw new Error('Папка .quill предназначена для настроек книги.');
    if (!relative || parts.some(part => !part || part === '.' || part === '..' || /[<>:"|?*]/.test(part) || /[. ]$/.test(part))) {
      throw new Error('Недопустимый путь.');
    }
    const absolute = path.resolve(this.root, ...parts);
    const within = path.relative(this.root, absolute);
    if (within.startsWith('..') || path.isAbsolute(within)) throw new Error('Путь выходит за пределы проекта.');
    // Check every component, including junctions on Windows. Renderer cannot follow links.
    let cursor = this.root;
    for (let i = 0; i < parts.length; i++) {
      cursor = path.join(cursor, parts[i]);
      try {
        const entry = await fs.lstat(cursor);
        if (entry.isSymbolicLink()) throw new Error('Символические ссылки в проекте не поддерживаются.');
        if (i < parts.length - 1 && !entry.isDirectory()) throw new Error('Родительская папка не существует.');
      } catch (error) {
        if (allowMissing && i === parts.length - 1 && (error as NodeJS.ErrnoException).code === 'ENOENT') return absolute;
        throw error;
      }
    }
    return absolute;
  }

  async tree(): Promise<FileNode[]> {
    let count = 0;
    const walk = async (relative: string, depth: number): Promise<FileNode[]> => {
      if (depth > 40) throw new Error('Слишком большая глубина вложенности папок (максимум 40).');
      const directory = await this.resolve(relative, true);
      const entries = await fs.readdir(directory, { withFileTypes: true });
      const nodes: FileNode[] = [];
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
        if (++count > 10000) throw new Error('В проекте слишком много элементов (максимум 10 000).');
        const child = relative ? `${relative}/${entry.name}` : entry.name;
        if (entry.isDirectory()) nodes.push({ name: entry.name, path: child, kind: 'directory', children: await walk(child, depth + 1) });
        else if (entry.isFile() && isMarkdown(entry.name)) nodes.push({ name: entry.name, path: child, kind: 'file' });
      }
      return nodes.sort((a, b) => a.kind !== b.kind ? a.kind === 'directory' ? -1 : 1 : a.name.localeCompare(b.name, 'ru', { numeric: true }));
    };
    return walk('', 0);
  }

  async read(relative: string, allowConfig = false): Promise<DocumentData> {
    const absolute = await this.resolve(relative, false, false, allowConfig);
    if (!isMarkdown(relative)) throw new Error('Редактор поддерживает файлы .md и .markdown.');
    const stat = await fs.stat(absolute);
    if (!stat.isFile()) throw new Error('Выберите файл.');
    if (stat.size > MAX_DOCUMENT_BYTES) throw new Error('Документ больше 10 МБ. Откройте его в другом редакторе.');
    const bytes = await fs.readFile(absolute);
    if (bytes.length > MAX_DOCUMENT_BYTES) throw new Error('Документ больше 10 МБ.');
    // Preserve BOM and reject invalid UTF-8 rather than silently replacing characters.
    const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return { path: relative, content, revision: revision(content) };
  }

  async readImage(documentPath: unknown, source: unknown): Promise<string> {
    if (typeof documentPath !== 'string' || !isMarkdown(documentPath) || typeof source !== 'string') {
      throw new Error('Недопустимый путь к изображению.');
    }
    const imagePath = decodeURIComponent(source);
    if (imagePath.startsWith('//') || /[\\:\x00-\x1f]/.test(imagePath) || !/\.(png|jpe?g|gif|webp)$/i.test(imagePath)) {
      throw new Error('Укажите путь к PNG, JPEG, GIF или WebP в папке книги.');
    }
    await this.resolve(documentPath, false, false, true);
    const relative = imagePath.startsWith('/') ? imagePath.slice(1) : path.posix.join(path.posix.dirname(documentPath), imagePath);
    const absolute = await this.resolve(relative);
    const stat = await fs.stat(absolute);
    if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) throw new Error('Выберите изображение размером до 10 МБ.');
    const bytes = await fs.readFile(absolute);
    const mime = imageMime(bytes);
    if (!mime || bytes.length > MAX_IMAGE_BYTES) throw new Error('Не удалось прочитать изображение.');
    return `data:${mime};base64,${bytes.toString('base64')}`;
  }

  async importImage(input: unknown): Promise<string> {
    if (!(input instanceof ArrayBuffer) || !input.byteLength || input.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Выберите изображение размером до 10 МБ.');
    }
    const bytes = Buffer.from(input);
    const mime = imageMime(bytes);
    if (!mime) throw new Error('Выберите файл PNG, JPEG, GIF или WebP.');
    const directory = await this.resolve('images', false, true);
    try { await fs.mkdir(directory); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    const relative = `images/quill-${randomUUID()}.${mime.slice('image/'.length)}`;
    await atomicWrite(await this.resolve(relative, false, true), bytes);
    // A book-root link works from any document folder, including its templates.
    return `/${relative}`;
  }

  async write(relative: string, content: unknown, expectedRevision: unknown, allowConfig = false): Promise<DocumentData> {
    if (typeof content !== 'string' || Buffer.byteLength(content, 'utf8') > MAX_DOCUMENT_BYTES) throw new Error('Недопустимое содержимое или размер документа больше 10 МБ.');
    if (typeof expectedRevision !== 'string') throw new Error('Не указана версия документа.');
    const current = await this.read(relative, allowConfig);
    if (current.revision !== expectedRevision) throw new Error('Файл изменён вне Quill. Ваш текст остаётся во вкладке. Скопируйте его в новый файл или откройте исходный файл заново.');
    await atomicWrite(await this.resolve(relative, false, false, allowConfig), content);
    return { path: relative, content, revision: revision(content) };
  }

  async createNew(parent: string, kind: unknown, documentName = 'Новый документ', content = ''): Promise<FileNode> {
    if (kind !== 'file' && kind !== 'directory') throw new Error('Недопустимый тип элемента.');
    const directory = await this.resolve(parent, true);
    const used = new Set((await fs.readdir(directory)).map(name => name.toLowerCase()));
    const base = kind === 'file' ? documentName : 'Новая папка';
    const extension = kind === 'file' ? '.md' : '';
    for (let index = 0; index < 10000; index++) {
      const name = `${base}${index ? ` (${index})` : ''}${extension}`;
      if (used.has(name.toLowerCase())) continue;
      try { return await this.create(parent, name, kind, content); }
      catch (error) {
        // Another creator may claim this name after readdir; never overwrite it.
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        used.add(name.toLowerCase());
      }
    }
    throw new Error('Не удалось подобрать свободное имя. Переименуйте существующие элементы.');
  }

  async create(parent: string, name: unknown, kind: unknown, content = ''): Promise<FileNode> {
    if (typeof name !== 'string' || !name.trim() || name.length > 180 || /[\\/\x00-\x1f<>:"|?*]/.test(name) || /[. ]$/.test(name) || name.startsWith('.') || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) {
      throw new Error('Укажите допустимое имя без служебных символов.');
    }
    if (kind !== 'file' && kind !== 'directory') throw new Error('Недопустимый тип элемента.');
    if (kind === 'file' && !isMarkdown(name)) throw new Error('Имя файла должно оканчиваться на .md или .markdown.');
    const parentPath = await this.resolve(parent, true);
    if (!(await fs.stat(parentPath)).isDirectory()) throw new Error('Родительский элемент должен быть папкой.');
    const relative = parent ? `${parent}/${name}` : name;
    const absolute = await this.resolve(relative, false, true);
    if (kind === 'directory') await fs.mkdir(absolute);
    else await fs.writeFile(absolute, content, { flag: 'wx' });
    return { path: relative, name, kind, ...(kind === 'directory' ? { children: [] } : {}) };
  }

  async move(from: string, to: string): Promise<void> {
    const source = await this.resolve(from);
    const target = await this.resolve(to, false, true);
    if (from === to) return;
    const name = to.split('/').at(-1)!;
    if (name.startsWith('.') || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) throw new Error('Недопустимое имя.');
    if ((await fs.stat(source)).isFile() && (!isMarkdown(from) || !isMarkdown(to))) throw new Error('Файлы должны иметь расширение Markdown.');
    if (to.toLowerCase().startsWith(`${from.toLowerCase()}/`)) throw new Error('Нельзя переместить папку внутрь самой себя.');
    try { await fs.lstat(target); throw new Error('Элемент с таким именем уже существует.'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    await fs.rename(source, target);
  }
}
