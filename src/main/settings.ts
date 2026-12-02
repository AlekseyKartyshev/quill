import * as fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWrite } from './filesystem.ts';
import type { Preferences } from '../shared/types.ts';
import { defaultEditorPreferences, normalizeEditorPreferences } from '../shared/editorPreferences.ts';

export const defaults: Preferences = {
  lastProject: null, sidebarWidth: 264, autosave: true,
  editor: { ...defaultEditorPreferences },
  window: { width: 1280, height: 840, maximized: false },
};
export class Settings {
  value: Preferences = structuredClone(defaults);
  private pending = Promise.resolve();
  private readonly directory: string;
  constructor(directory: string) { this.directory = directory; }
  async load(): Promise<void> {
    await fs.mkdir(this.directory, { recursive: true });
    try {
      const data = JSON.parse(await fs.readFile(path.join(this.directory, 'settings.json'), 'utf8'));
      if (!data || typeof data !== 'object') throw new Error('Некорректные настройки.');
      const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
      this.value = {
        lastProject: typeof data.lastProject === 'string' ? data.lastProject : null,
        sidebarWidth: finite(data.sidebarWidth) ? Math.max(190, Math.min(480, data.sidebarWidth)) : defaults.sidebarWidth,
        autosave: typeof data.autosave === 'boolean' ? data.autosave : true,
        editor: normalizeEditorPreferences(data.editor),
        window: {
          width: finite(data.window?.width) ? Math.max(800, Math.min(4000, data.window.width)) : defaults.window.width,
          height: finite(data.window?.height) ? Math.max(550, Math.min(3000, data.window.height)) : defaults.window.height,
          ...(finite(data.window?.x) && finite(data.window?.y) ? { x: data.window.x, y: data.window.y } : {}),
          maximized: data.window?.maximized === true,
        },
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        // Keep a damaged settings file for diagnosis; do not overwrite it silently.
        await fs.copyFile(path.join(this.directory, 'settings.json'), path.join(this.directory, `settings-damaged-${Date.now()}.json`));
      }
    }
  }
  update(patch: Partial<Preferences>): Promise<void> {
    this.value = { ...this.value, ...patch };
    const snapshot = JSON.stringify(this.value, null, 2);
    const write = this.pending.then(() => atomicWrite(path.join(this.directory, 'settings.json'), snapshot));
    this.pending = write.catch(() => {});
    return write;
  }
  flush(): Promise<void> { return this.pending; }
}
