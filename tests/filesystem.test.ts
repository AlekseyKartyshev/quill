import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { atomicWrite, MAX_DOCUMENT_BYTES, ProjectFiles } from '../src/main/filesystem.ts';

async function fixture(context: { after: (fn: () => Promise<void>) => void }) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-test-'));
  const root = path.join(directory, 'book');
  await fs.mkdir(root);
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  return { root, directory, files: await ProjectFiles.open(root) };
}

test('новые документы и папки получают свободные имена с числовым суффиксом', async context => {
  const { root, files } = await fixture(context);
  await files.create('', 'Рукопись', 'directory');
  await fs.writeFile(path.join(root, 'Рукопись', 'новый документ.md'), 'Существующий текст');
  await files.create('Рукопись', 'Новый документ (1).md', 'directory');
  const document = await files.createNew('Рукопись', 'file');
  assert.equal(document.path, 'Рукопись/Новый документ (2).md');
  assert.equal((await files.read(document.path)).content, '');
  assert.equal(await fs.readFile(path.join(root, 'Рукопись', 'новый документ.md'), 'utf8'), 'Существующий текст');
  assert.equal((await files.createNew('Рукопись', 'directory')).name, 'Новая папка');
  assert.equal((await files.createNew('Рукопись', 'directory')).name, 'Новая папка (1)');
  assert.equal((await files.createNew('', 'file')).name, 'Новый документ.md');
  await assert.rejects(files.createNew('../outside', 'file'));
});

test('одновременное создание не перезаписывает новые документы', async context => {
  const { files } = await fixture(context);
  const entries = await Promise.all(Array.from({ length: 4 }, () => files.createNew('', 'file')));
  assert.deepEqual(entries.map(entry => entry.name).sort(), ['Новый документ.md', 'Новый документ (1).md', 'Новый документ (2).md', 'Новый документ (3).md'].sort());
});

test('создание, чтение, безопасное сохранение и повторное открытие главы', async context => {
  const { root, files } = await fixture(context);
  await files.create('', 'Рукопись', 'directory');
  await files.create('Рукопись', 'Глава 1.md', 'file');
  const initial = await files.read('Рукопись/Глава 1.md');
  const text = '# Глава 1\n\nПривет, мир. **Жирный**, *курсив*. 🪶\n';
  const saved = await files.write(initial.path, text, initial.revision);
  const reopened = await (await ProjectFiles.open(root)).read(initial.path);
  assert.equal(reopened.content, text);
  assert.equal(saved.revision, reopened.revision);
  assert.notEqual(saved.revision, initial.revision);
  assert.deepEqual(await fs.readdir(path.join(root, 'Рукопись')), ['Глава 1.md']);
});

test('обнаружение внешнего изменения без перезаписи файла', async context => {
  const { root, files } = await fixture(context);
  await files.create('', 'Глава.md', 'file');
  const original = await files.read('Глава.md');
  await fs.writeFile(path.join(root, 'Глава.md'), 'Внешнее изменение');
  await assert.rejects(files.write(original.path, 'Мой текст', original.revision), /изменён вне Quill/);
  assert.equal((await files.read(original.path)).content, 'Внешнее изменение');
});

test('загружает портрет относительно анкеты и только внутри книги', async context => {
  const { root, directory, files } = await fixture(context);
  const document = await files.create('', 'Анкеты', 'directory');
  const profile = await files.create(document.path, 'Мира.md', 'file');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+foAAAAASUVORK5CYII=', 'base64');
  await fs.writeFile(path.join(root, 'Мира Северная.png'), png);
  await fs.writeFile(path.join(directory, 'outside.png'), png);
  await fs.writeFile(path.join(root, 'not-an-image.png'), 'Текст');
  assert.equal(await files.readImage(profile.path, '../Мира%20Северная.png'), `data:image/png;base64,${png.toString('base64')}`);
  const imported = await files.importImage(Uint8Array.from(png).buffer);
  assert.match(imported, /^\/images\/quill-[a-f0-9-]+\.png$/);
  assert.equal(await files.readImage(profile.path, imported), `data:image/png;base64,${png.toString('base64')}`);
  assert.equal(await files.readImage((await files.create('', 'Мира.md', 'file')).path, imported), await files.readImage(profile.path, imported));
  await assert.rejects(files.importImage(new TextEncoder().encode('Текст').buffer), /PNG, JPEG, GIF или WebP/);
  for (const source of ['../../outside.png', '..%2F..%2Foutside.png', 'https://example.com/image.png', '../not-an-image.png']) {
    await assert.rejects(files.readImage(profile.path, source));
  }
});

test('дерево показывает только Markdown, сортирует папки и номера глав', async context => {
  const { root, files } = await fixture(context);
  await files.create('', 'Заметки', 'directory');
  await files.create('', 'Глава 10.md', 'file');
  await files.create('', 'Глава 2.md', 'file');
  await fs.writeFile(path.join(root, 'image.png'), 'image');
  await fs.writeFile(path.join(root, '.hidden.md'), 'hidden');
  assert.deepEqual((await files.tree()).map(node => node.name), ['Заметки', 'Глава 2.md', 'Глава 10.md']);
});

test('запрет выхода из проекта и служебных путей', async context => {
  const { files } = await fixture(context);
  for (const value of ['../secret.md', '/secret.md', 'C:/secret.md', 'a/../b.md', 'a\\b.md', 'a//b.md', 'file.md:stream', 'a\0.md', '.', 'file.md.']) {
    await assert.rejects(files.resolve(value), /путь|пределы/);
  }
  await assert.rejects(files.resolve(123), /путь/);
  await assert.rejects(files.resolve(''), /путь/);
});

test('символические ссылки и junction не позволяют читать за пределами проекта', async context => {
  const { root, directory, files } = await fixture(context);
  const outside = path.join(directory, 'outside');
  await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, 'secret.md'), 'Секрет');
  try { await fs.symlink(outside, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (['EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) {
      context.skip('Среда не разрешает создавать символические ссылки / junction.');
      return;
    }
    throw error;
  }
  await assert.rejects(files.read('link/secret.md'), /ссылки/);
  assert.deepEqual(await files.tree(), []);
  await assert.rejects(files.create('link', 'new.md', 'file'), /ссылки/);
});

test('создание не перезаписывает существующую главу', async context => {
  const { root, files } = await fixture(context);
  await fs.writeFile(path.join(root, 'Глава.md'), 'Ценный текст');
  await assert.rejects(files.create('', 'Глава.md', 'file'), { code: 'EEXIST' });
  assert.equal((await files.read('Глава.md')).content, 'Ценный текст');
});

test('проверка расширений, имён и размера данных на записи', async context => {
  const { files } = await fixture(context);
  for (const name of ['CON.md', 'LPT1.md', '../secret.md', 'a/b.md', 'bad?.md', '.hidden.md', 'name.']) {
    await assert.rejects(files.create('', name, 'file'));
  }
  await assert.rejects(files.create('', 'file.exe', 'file'), /оканчиваться/);
  await files.create('', 'Глава.md', 'file');
  const data = await files.read('Глава.md');
  await assert.rejects(files.write(data.path, 'x'.repeat(MAX_DOCUMENT_BYTES + 1), data.revision), /10 МБ/);
  await assert.rejects(files.write(data.path, null, data.revision));
  assert.equal((await files.read(data.path)).content, '');
});

test('перемещение папки сохраняет вложенный текст и запрещает коллизии', async context => {
  const { root, files } = await fixture(context);
  await files.create('', 'Рукопись', 'directory');
  await files.create('', 'Архив', 'directory');
  await fs.writeFile(path.join(root, 'Рукопись', 'Глава.md'), 'Текст');
  await files.move('Рукопись', 'Архив/Часть 1');
  assert.equal((await files.read('Архив/Часть 1/Глава.md')).content, 'Текст');
  await files.create('Архив', 'Другая.md', 'file');
  await assert.rejects(files.move('Архив/Часть 1/Глава.md', 'Архив/Другая.md'), /существует/);
  await assert.rejects(files.move('Архив', 'Архив/Часть 1/Внутри'), /внутрь/);
});

test('ошибка атомарной замены не удаляет исходную цель и временный файл', async context => {
  const { root } = await fixture(context);
  const target = path.join(root, 'folder');
  await fs.mkdir(target);
  await fs.writeFile(path.join(target, 'keep.md'), 'Останется');
  await assert.rejects(atomicWrite(target, 'Нельзя записать поверх папки'));
  assert.equal(await fs.readFile(path.join(target, 'keep.md'), 'utf8'), 'Останется');
  assert.deepEqual(await fs.readdir(root), ['folder']);
});

test('UTF-8 BOM и CRLF сохраняются при чтении, неверный UTF-8 отклоняется', async context => {
  const { root, files } = await fixture(context);
  const content = '\uFEFF# Привет\r\n\r\nТекст\r\n';
  await fs.writeFile(path.join(root, 'bom.md'), content);
  const read = await files.read('bom.md');
  assert.equal(read.content, content);
  await files.write(read.path, content, read.revision);
  assert.equal(await fs.readFile(path.join(root, 'bom.md'), 'utf8'), content);
  await fs.writeFile(path.join(root, 'invalid.md'), Buffer.from([0xff, 0xfe, 0x80]));
  await assert.rejects(files.read('invalid.md'));
});

test('большой документ сохраняется без усечения', async context => {
  const { files } = await fixture(context);
  await files.create('', 'Книга.md', 'file');
  const data = await files.read('Книга.md');
  const content = '# Книга\n\n' + 'Большой абзац с кириллицей и символами.\n\n'.repeat(25000);
  await files.write(data.path, content, data.revision);
  assert.equal((await files.read(data.path)).content, content);
});
