import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { BookDocument, renameBookFolder } from '../src/main/bookDetails.ts';
import { ProjectFiles } from '../src/main/filesystem.ts';
import { BookSettings } from '../src/main/bookSettings.ts';
import { defaultBookDetails } from '../src/shared/bookDetails.ts';

test('данные и обложка сохраняются в книге и переезжают при смене названия папки', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-book-info-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, 'Первая книга'); await fs.mkdir(root);
  const files = await ProjectFiles.open(root); await new BookSettings(files).load();
  const book = new BookDocument(files); await book.load();
  await book.save({ ...defaultBookDetails, author: 'Автор', annotation: 'История', series: 'Цикл', seriesNumber: 2, genre: 'Роман', status: 'revision' });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
  await book.setCover(png);
  const nextRoot = await renameBookFolder(root, 'Новое название');
  const reopened = new BookDocument(await ProjectFiles.open(nextRoot)); await reopened.load();
  assert.equal(reopened.value.author, 'Автор'); assert.equal(reopened.value.seriesNumber, 2);
  assert.equal(reopened.value.status, 'revision');
  assert.equal(await reopened.coverDataUrl(), `data:image/png;base64,${png.toString('base64')}`);
  await reopened.setCover(null);
  assert.equal(await reopened.coverDataUrl(), null);
  const saved = JSON.parse(await fs.readFile(path.join(nextRoot, '.quill', 'book.json'), 'utf8'));
  assert.equal(saved.cover, false); assert.equal(saved.author, 'Автор');
});

test('переименование книги проверяет имя и не перезаписывает существующую папку', async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-book-rename-'));
  context.after(() => fs.rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, 'Книга'); await fs.mkdir(root);
  await fs.mkdir(path.join(directory, 'Занято'));
  for (const name of ['', '../Вне книги', 'CON', '.quill', 'Плохое.', 'Занято']) await assert.rejects(renameBookFolder(root, name));
  assert.equal((await fs.stat(root)).isDirectory(), true);
  assert.equal(await renameBookFolder(root, 'Книга'), root);
});

test('повреждённые данные книги сохраняются в резервной копии', async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'quill-book-info-damaged-'));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, '.quill')); await fs.writeFile(path.join(root, '.quill', 'book.json'), '{broken');
  const book = new BookDocument(await ProjectFiles.open(root)); await book.load();
  assert.deepEqual(book.value, defaultBookDetails);
  const backup = (await fs.readdir(path.join(root, '.quill'))).find(name => name.startsWith('book-damaged-'))!;
  assert.equal(await fs.readFile(path.join(root, '.quill', backup), 'utf8'), '{broken');
});
