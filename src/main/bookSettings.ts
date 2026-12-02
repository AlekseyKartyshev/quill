import * as fs from 'node:fs/promises';
import { atomicWrite, type ProjectFiles } from './filesystem.ts';
import { normalizeEditorPreferences } from '../shared/editorPreferences.ts';
import type { BookPreferences } from '../shared/types.ts';

export function normalizeBookPreferences(value: unknown): BookPreferences {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    sidebarWidth: typeof data.sidebarWidth === 'number' && Number.isFinite(data.sidebarWidth) ? Math.max(190, Math.min(480, data.sidebarWidth)) : 264,
    autosave: typeof data.autosave === 'boolean' ? data.autosave : true,
    editor: normalizeEditorPreferences(data.editor),
  };
}

export class BookSettings {
  value: BookPreferences = normalizeBookPreferences(null);
  private extra: Record<string, unknown> = {};
  private pending = Promise.resolve();
  private readonly files: ProjectFiles;
  constructor(files: ProjectFiles) { this.files = files; }

  async load(seed?: BookPreferences): Promise<void> {
    const directory = await this.files.resolve('.quill', false, true, true);
    try { await fs.mkdir(directory); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    const file = await this.files.resolve('.quill/settings.json', false, true, true);
    let raw: string;
    try { raw = await fs.readFile(file, 'utf8'); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      this.value = normalizeBookPreferences(seed);
      await this.update({});
      return;
    }
    try {
      const data: unknown = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Некорректные настройки книги.');
      this.extra = data as Record<string, unknown>;
      this.value = normalizeBookPreferences(data);
    } catch {
      const backup = await this.files.resolve(`.quill/settings-damaged-${Date.now()}.json`, false, true, true);
      await fs.writeFile(backup, raw, { flag: 'wx' });
      await this.update({});
    }
  }

  update(patch: Partial<BookPreferences>): Promise<void> {
    const write = this.pending.then(async () => {
      const value = normalizeBookPreferences({ ...this.value, ...patch });
      const file = await this.files.resolve('.quill/settings.json', false, true, true);
      await atomicWrite(file, JSON.stringify({ ...this.extra, ...value }, null, 2));
      this.value = value;
    });
    this.pending = write.catch(() => {});
    return write;
  }
  flush(): Promise<void> { return this.pending; }
}
