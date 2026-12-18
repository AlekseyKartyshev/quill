import * as fs from 'node:fs/promises';
import type { ProjectFiles } from './filesystem.ts';
import { defaultTemplate, isTemplateId, templateNames, upgradeDefaultCharacterTemplate, type TemplateId } from '../shared/templates.ts';
import { upgradeLegacyFields } from '../shared/fieldSyntax.ts';

export const templatePath = (id: TemplateId) => `.quill/templates/${templateNames[id]}.md`;
export class Templates {
  private readonly files: ProjectFiles;
  constructor(files: ProjectFiles) { this.files = files; }
  private async ensure(): Promise<void> {
    const directory = await this.files.resolve('.quill/templates', false, true, true);
    try { await fs.mkdir(directory); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    for (const id of Object.keys(templateNames) as TemplateId[]) {
      const file = await this.files.resolve(templatePath(id), false, true, true);
      try { await fs.writeFile(file, defaultTemplate(id), { flag: 'wx' }); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
    }
  }
  async read(id: unknown) {
    if (!isTemplateId(id)) throw new Error('Неизвестный шаблон.');
    await this.ensure();
    const data = await this.files.read(templatePath(id), true);
    const content = upgradeLegacyFields(data.content);
    return { ...data, content: id === 'character' ? upgradeDefaultCharacterTemplate(content) : content };
  }
  async write(id: unknown, content: unknown, revision: unknown) {
    if (!isTemplateId(id)) throw new Error('Неизвестный шаблон.');
    await this.ensure();
    return this.files.write(templatePath(id), content, revision, true);
  }
  async create(parent: string, id: unknown) {
    if (!isTemplateId(id)) throw new Error('Неизвестный шаблон.');
    const template = await this.read(id);
    return this.files.createNew(parent, 'file', templateNames[id], template.content);
  }
}
