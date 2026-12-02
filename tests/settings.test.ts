import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { defaults, Settings } from '../src/main/settings.ts';
import { defaultEditorPreferences } from '../src/shared/editorPreferences.ts';

test('настройки переживают перезапуск и последовательные обновления', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-settings-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  const settings = new Settings(directory);
  await settings.load();
  assert.deepEqual(settings.value, defaults);
  await Promise.all([
    settings.update({ lastProject: 'C:/Books/Моя книга' }),
    settings.update({ sidebarWidth: 320 }),
    settings.update({ autosave: false }),
    settings.update({ editor: { ...defaultEditorPreferences, paragraphSpacing: 4, lineHeight: 1.5, letterSpacing: 0.3, firstLineIndent: true, indentSize: 32, titleSize: 44, titleBold: true, titleItalic: true, titleAlignment: 'right', typewriterMode: true } }),
  ]);
  const restored = new Settings(directory);
  await restored.load();
  assert.equal(restored.value.lastProject, 'C:/Books/Моя книга');
  assert.equal(restored.value.sidebarWidth, 320);
  assert.equal(restored.value.autosave, false);
  assert.deepEqual(restored.value.editor, { ...defaultEditorPreferences, paragraphSpacing: 4, lineHeight: 1.5, letterSpacing: 0.3, firstLineIndent: true, indentSize: 32, titleSize: 44, titleBold: true, titleItalic: true, titleAlignment: 'right', typewriterMode: true });
});

test('повреждённые настройки сохраняются отдельно, приложение получает значения по умолчанию', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-settings-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'settings.json'), '{broken');
  const settings = new Settings(directory);
  await settings.load();
  assert.deepEqual(settings.value, defaults);
  const backup = (await fs.readdir(directory)).find(name => name.startsWith('settings-damaged-'))!;
  assert.equal(await fs.readFile(path.join(directory, backup), 'utf8'), '{broken');
});

test('неверные значения настроек проверяются и ограничиваются', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-settings-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'settings.json'), JSON.stringify({ sidebarWidth: -100, autosave: 'false', window: { width: 1, height: 999999, x: 'offscreen' } }));
  const settings = new Settings(directory);
  await settings.load();
  assert.equal(settings.value.sidebarWidth, 190);
  assert.equal(settings.value.autosave, true);
  assert.equal(settings.value.window.width, 800);
  assert.equal(settings.value.window.height, 3000);
  assert.equal(settings.value.window.x, undefined);
  assert.deepEqual(settings.value.editor, defaults.editor);
});

test('настройки редактора ограничивают повреждённые значения и восстанавливают отсутствующие', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-settings-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'settings.json'), JSON.stringify({ editor: {
    paragraphSpacing: -8, lineHeight: 99, letterSpacing: 'bad', firstLineIndent: 'false', indentSize: 1000,
  } }));
  const settings = new Settings(directory);
  await settings.load();
  assert.deepEqual(settings.value.editor, { ...defaultEditorPreferences, paragraphSpacing: 0, lineHeight: 3, letterSpacing: 0, firstLineIndent: false, indentSize: 120 });
});
