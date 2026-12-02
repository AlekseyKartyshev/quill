import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BookSettings, normalizeBookPreferences } from '../src/main/bookSettings.ts';
import { ProjectFiles } from '../src/main/filesystem.ts';

test('книги хранят независимые настройки в .quill и восстанавливают их после переноса', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-books-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  const a = path.join(directory, 'Книга А'); const b = path.join(directory, 'Книга Б');
  await fs.mkdir(a); await fs.mkdir(b);
  const filesA = await ProjectFiles.open(a); const filesB = await ProjectFiles.open(b);
  const first = new BookSettings(filesA); const second = new BookSettings(filesB);
  const seed = normalizeBookPreferences({ editor: { paragraphSpacing: 12, titleBold: true } });
  await first.load(seed); await second.load();
  await Promise.all([first.update({ sidebarWidth: 350 }), first.update({ autosave: false })]);
  assert.equal(first.value.editor.paragraphSpacing, 12);
  assert.equal(first.value.sidebarWidth, 350);
  assert.equal(first.value.autosave, false);
  assert.deepEqual(second.value, normalizeBookPreferences(null));
  const stored = JSON.parse(await fs.readFile(path.join(a, '.quill', 'settings.json'), 'utf8'));
  assert.deepEqual(stored, first.value);
  assert.equal('lastProject' in stored, false); assert.equal('window' in stored, false);
  assert.deepEqual(await filesA.tree(), []);
  for (const relative of ['.quill', '.quill/settings.json', '.QUILL/settings.json']) {
    await assert.rejects(filesA.resolve(relative), /настроек книги/);
  }
  const moved = path.join(directory, 'Перенесённая книга');
  await fs.rename(a, moved);
  const restored = new BookSettings(await ProjectFiles.open(moved));
  await restored.load(normalizeBookPreferences(null));
  assert.deepEqual(restored.value, first.value);
});

test('повреждённые настройки книги сохраняются в резервной копии', async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-book-damaged-'));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, '.quill'));
  await fs.writeFile(path.join(root, '.quill', 'settings.json'), '{broken');
  const settings = new BookSettings(await ProjectFiles.open(root));
  await settings.load();
  assert.deepEqual(settings.value, normalizeBookPreferences(null));
  const backup = (await fs.readdir(path.join(root, '.quill'))).find(name => name.startsWith('settings-damaged-'))!;
  assert.equal(await fs.readFile(path.join(root, '.quill', backup), 'utf8'), '{broken');
});

test('обновление сохраняет дополнительные поля конфигурации для будущих расширений', async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-book-extra-'));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, '.quill'));
  await fs.writeFile(path.join(root, '.quill', 'settings.json'), JSON.stringify({ plugins: ['example'], editor: { lineHeight: 1.4 } }));
  const settings = new BookSettings(await ProjectFiles.open(root)); await settings.load();
  await settings.update({ sidebarWidth: 290 });
  const data = JSON.parse(await fs.readFile(path.join(root, '.quill', 'settings.json'), 'utf8'));
  assert.deepEqual(data.plugins, ['example']); assert.equal(data.editor.lineHeight, 1.4);
});
