import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProjectFiles } from '../src/main/filesystem.ts';
import { BookSettings } from '../src/main/bookSettings.ts';
import { Templates } from '../src/main/templates.ts';
import { defaultTemplate, templateNames, type TemplateId } from '../src/shared/templates.ts';

test('шаблоны содержат десять вопросов, редактируются и не перезаписываются при открытии', async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-templates-'));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const files = await ProjectFiles.open(root); await new BookSettings(files).load();
  const templates = new Templates(files);
  for (const id of Object.keys(templateNames) as TemplateId[]) {
    const data = await templates.read(id);
    assert.equal(data.content, defaultTemplate(id));
    assert.equal(data.content.match(/^```field label=/gm)?.length, 10);
    assert.equal(data.content.match(/^```field/gm)?.length, 10);
  }
  const original = await templates.read('character');
  const withoutFrame = original.content.replace('{image fit=cover width=180 height=240}', '');
  const old = await templates.write('character', withoutFrame, original.revision);
  assert.equal((await templates.read('character')).content, defaultTemplate('character'));
  const customised = withoutFrame.replace('width=180px', 'width=220px');
  const custom = await templates.write('character', customised, old.revision);
  assert.equal((await templates.read('character')).content, customised);
  const edited = original.content + '\n```field label="Ещё один вопрос" locked=false\n\n```\n';
  await templates.write('character', edited, custom.revision);
  assert.equal((await new Templates(files).read('character')).content, edited);
  await assert.rejects(templates.write('character', 'Старый текст', original.revision), /изменён вне Quill/);
  const first = await templates.create('', 'character');
  const second = await templates.create('', 'character');
  assert.equal(first.name, 'Герой.md'); assert.equal(second.name, 'Герой (1).md');
  assert.equal((await files.read(first.path)).content, edited);
  await templates.write('character', 'Изменённый шаблон', (await templates.read('character')).revision);
  assert.equal((await files.read(first.path)).content, edited);
  await assert.rejects(templates.read('../settings.json'));
  await assert.rejects(files.read('.quill/templates/Герой.md'), /настроек книги/);
  assert.equal((await files.tree()).some(node => node.name === '.quill'), false);
});
