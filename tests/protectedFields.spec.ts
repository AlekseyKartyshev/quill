import { afterEach, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { editorExtensions } from '../src/renderer/components/Editor/markdown';
import { editFieldLabel, removeFieldBlock, replaceEditorMarkdown, toggleFieldLock } from '../src/renderer/components/Editor/protectedFields';

const editors: Editor[] = [];
function create(content = '```field label="Имя героя" locked=false\nОтвет\n```\n\n```field label="Прошлое" locked=false\n\n```') {
  const editor = new Editor({ extensions: editorExtensions(), content, contentType: 'markdown' });
  editors.push(editor); return editor;
}
function fields(editor: Editor) {
  const result: { pos: number; size: number; text: string }[] = [];
  editor.state.doc.descendants((node, pos) => { if (node.type.name === 'codeBlock' && node.attrs.language === 'field') result.push({ pos, size: node.nodeSize, text: node.textContent }); });
  return result;
}
function key(editor: Editor, value: string) {
  editor.view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
}
afterEach(() => { for (const editor of editors.splice(0)) editor.destroy(); });

it('позволяет менять и полностью очищать ответ, сохраняя оболочку поля', () => {
  const editor = create();
  const field = fields(editor)[0];
  editor.view.dispatch(editor.state.tr.insertText('Новый ответ\nВторая строка\n', field.pos + 1, field.pos + field.size - 1));
  expect(fields(editor)[0].text).toBe('Новый ответ\nВторая строка\n');
  expect(editor.view.dom.querySelector('.answer-field-card')?.hasAttribute('data-empty')).toBe(false);
  const updated = fields(editor)[0];
  editor.view.dispatch(editor.state.tr.delete(updated.pos + 1, updated.pos + updated.size - 1));
  expect(fields(editor)).toHaveLength(2); expect(fields(editor)[0].text).toBe('');
  expect(editor.view.dom.querySelector('.answer-field-card')?.hasAttribute('data-empty')).toBe(true);
  editor.view.dispatch(editor.state.tr.insertText('Другое имя', fields(editor)[0].pos + 1));
  expect(fields(editor)[0].text).toBe('Другое имя');
});

it('Delete по выделенному полю очищает ответ и оставляет само поле', () => {
  const editor = create();
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, fields(editor)[0].pos)));
  key(editor, 'Delete');
  expect(fields(editor)).toHaveLength(2); expect(fields(editor)[0].text).toBe('');
  expect(editor.state.selection.$from.parent.attrs.language).toBe('field');
  key(editor, 'Backspace'); key(editor, 'Delete');
  expect(fields(editor)).toHaveLength(2);
});

it('не позволяет удалить поля широким выделением или заменой всего документа', () => {
  const editor = create(); const before = editor.getJSON();
  editor.commands.selectAll(); editor.commands.deleteSelection();
  expect(editor.getJSON()).toEqual(before);
  editor.view.dispatch(editor.state.tr.insertText('Замена', 0, editor.state.doc.content.size));
  expect(editor.getJSON()).toEqual(before);
  const field = fields(editor)[0];
  editor.view.dispatch(editor.state.tr.delete(field.pos, field.pos + field.size));
  expect(editor.getJSON()).toEqual(before);
});

it('не позволяет превратить поле в абзац или другой блок кода', () => {
  const editor = create();
  editor.commands.setTextSelection(fields(editor)[0].pos + 1);
  editor.commands.setParagraph(); expect(fields(editor)).toHaveLength(2);
  editor.commands.toggleCodeBlock({ language: 'field' }); expect(fields(editor)).toHaveLength(2);
  editor.commands.setCodeBlock({ language: 'js' }); expect(fields(editor)).toHaveLength(2);
});

it('редактирует подпись в самом поле и сохраняет её в Markdown', () => {
  const editor = create();
  const input = editor.view.dom.querySelector<HTMLInputElement>('.field-label-input')!;
  expect(input.value).toBe('Имя героя');
  input.value = 'Имя, прозвище и возраст'; input.dispatchEvent(new Event('input', { bubbles: true }));
  expect(editor.state.doc.firstChild!.attrs.label).toBe(input.value);
  expect(editor.getMarkdown()).toContain('field label="Имя, прозвище и возраст" locked=false');
  expect(fields(editor)[0].text).toBe('Ответ');
});

it('замок защищает подпись и содержимое от ввода и удаления клавишами', () => {
  const editor = create(); const field = fields(editor)[0];
  toggleFieldLock(editor, field.pos);
  const before = editor.getJSON();
  expect(editor.view.dom.querySelector<HTMLInputElement>('.field-label-input')!.readOnly).toBe(true);
  expect(editor.view.dom.querySelector('pre.answer-field')!.getAttribute('aria-readonly')).toBe('true');
  editor.view.dispatch(editor.state.tr.insertText('Стереть ответ', field.pos + 1, field.pos + field.size - 1));
  expect(editor.getJSON()).toEqual(before);
  editFieldLabel(editor, field.pos, 'Другая подпись'); expect(editor.getJSON()).toEqual(before);
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, field.pos)));
  key(editor, 'Delete'); key(editor, 'Backspace'); expect(editor.getJSON()).toEqual(before);
  editor.commands.selectAll(); editor.commands.deleteSelection(); expect(editor.getJSON()).toEqual(before);
  toggleFieldLock(editor, field.pos);
  editor.view.dispatch(editor.state.tr.insertText('Можно менять', field.pos + 1, field.pos + field.size - 1));
  expect(fields(editor)[0].text).toBe('Можно менять');
});

it('явные кнопки удаления работают и при закрытом замке', () => {
  const editor = create('```field label="Имя" locked=true\nПервая строка\nВторая строка\n```\n\n```field label="Другое" locked=true\nСохранить\n```');
  editor.view.dom.querySelector<HTMLButtonElement>('[aria-label="Удалить блок, оставив текст"]')!.click();
  expect(fields(editor)).toHaveLength(1);
  expect(editor.state.doc.firstChild!.type.name).toBe('paragraph');
  expect(editor.state.doc.firstChild!.textContent).toBe('Первая строкаВторая строка');
  expect(editor.state.doc.firstChild!.child(1).type.name).toBe('hardBreak');
  expect(fields(editor)[0].text).toBe('Сохранить');
  editor.view.dom.querySelector<HTMLButtonElement>('[aria-label="Удалить блок вместе с текстом"]')!.click();
  expect(fields(editor)).toHaveLength(0);
  expect(editor.state.doc.textContent).not.toContain('Сохранить');
});

it('обычный H2 перед полем с явной подписью не становится label', () => {
  const editor = create('## Раздел анкеты\n\n```field label="Имя" locked=false\nОтвет\n```');
  expect(editor.view.dom.querySelector('h2')!.textContent).toBe('Раздел анкеты');
  expect(editor.view.dom.querySelector<HTMLInputElement>('.field-label-input')!.value).toBe('Имя');
  editor.view.dispatch(editor.state.tr.insertText('Новый раздел', 1, 14));
  expect(editor.state.doc.firstChild!.textContent).toContain('Новый раздел');
});

it('из Markdown можно менять вопросы и удалять или добавлять поля', () => {
  const editor = create();
  replaceEditorMarkdown(editor, 'Обычный текст без полей.');
  expect(fields(editor)).toHaveLength(0);
  replaceEditorMarkdown(editor, '## Новый вопрос\n\n```field\nСохранённый ответ\n```');
  expect(fields(editor)).toHaveLength(1);
  expect(editor.view.dom.querySelector<HTMLInputElement>('.field-label-input')!.value).toBe('Новый вопрос');
  expect(fields(editor)[0].text).toBe('Сохранённый ответ');
  editor.commands.selectAll(); editor.commands.deleteSelection();
  expect(fields(editor)).toHaveLength(1);
});

it('обычные абзацы и программный код остаются редактируемыми и удаляемыми', () => {
  const editor = create('## Обычный заголовок\n\n```js\nconst value = 1;\n```');
  expect(editor.view.dom.querySelector('.field-label')).toBeNull();
  editor.commands.selectAll(); editor.commands.deleteSelection();
  expect(editor.state.doc.textContent).toBe('');
});
