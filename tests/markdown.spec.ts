import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { editorExtensions, sourceReason } from '../src/renderer/components/Editor/markdown';
import { defaultTemplate, templateNames, type TemplateId } from '../src/shared/templates';
import { removeFieldBlock, replaceEditorMarkdown } from '../src/renderer/components/Editor/protectedFields';
import { fieldInfo, upgradeLegacyFields } from '../src/shared/fieldSyntax';
import { insertImage } from '../src/renderer/components/Editor/imageEditing';

describe('Markdown → TipTap → Markdown', () => {
  it('подпись, кавычки и замок переживают сохранение и повторное открытие', () => {
    const label = 'Имя «героя», "прозвище", `код` и путь C:\\Books';
    const content = `\`\`\`${fieldInfo(label, true)}\nОтвет\n\`\`\``;
    const editor = new Editor({ extensions: editorExtensions(), content, contentType: 'markdown' });
    try {
      expect(editor.state.doc.firstChild!.attrs.label).toBe(label);
      expect(editor.state.doc.firstChild!.attrs.locked).toBe(true);
      const before = editor.getJSON();
      replaceEditorMarkdown(editor, editor.getMarkdown());
      expect(editor.getJSON()).toEqual(before);
      const html = editor.getHTML();
      editor.commands.setContent('<p>Временный текст</p>');
      // Parse HTML separately to exercise clipboard/export attributes.
      const copy = new Editor({ extensions: editorExtensions(), content: html });
      try { expect(copy.getJSON()).toEqual(before); } finally { copy.destroy(); }
    } finally { editor.destroy(); }
  });
  it('обновляет старые вопросы, не трогая заголовки внутри ответов и обычных блоков кода', () => {
    const old = '## Имя\n\n```field\nОтвет\n## Внутри ответа\n```\n\n```md\n## Не переносить\n\n~~~field\n~~~\n```';
    const upgraded = upgradeLegacyFields(old);
    expect(upgraded).toContain('```field label="Имя" locked=false');
    expect(upgraded).toContain('Ответ\n## Внутри ответа');
    expect(upgraded).toContain('## Не переносить\n\n~~~field');
    expect(upgradeLegacyFields(upgraded)).toBe(upgraded);
  });
  it.each(Object.keys(templateNames) as TemplateId[])('шаблон %s отображает десять редактируемых полей и сохраняет ответы', id => {
    const markdown = defaultTemplate(id);
    expect(sourceReason(markdown)).toBeNull();
    const element = document.createElement('div');
    const editor = new Editor({ element, extensions: editorExtensions(), content: markdown, contentType: 'markdown' });
    try {
      expect(element.querySelectorAll('pre.answer-field')).toHaveLength(10);
      if (id === 'character') {
        expect(element.querySelectorAll('.manuscript-column pre.answer-field')).toHaveLength(3);
        expect(element.querySelector('[data-column-width="180"] .document-image-status')?.textContent)
          .toBe('Портрет героя · перетащите файл или нажмите');
        expect(element.querySelector('.document-image-status')?.getAttribute('data-size')).toBe('180 × 240 px');
        expect(element.querySelector('[data-column-width="180"] [data-fit="cover"][data-frame]')).not.toBeNull();
        expect(editor.view.dom.querySelectorAll(':scope > .answer-field-card')).toHaveLength(7);
      }
      let position = 0;
      editor.state.doc.descendants((node, pos) => { if (!position && node.type.name === 'codeBlock') position = pos + 1; });
      const answer = 'Ответ в несколько строк.\n**Жирный** и <div>обычный текст</div>\n```';
      editor.view.dispatch(editor.state.tr.insertText(answer, position));
      const before = editor.getJSON();
      const source = editor.getMarkdown();
      expect(source).toContain('````field');
      expect(sourceReason(source)).toBeNull();
      replaceEditorMarkdown(editor, source);
      expect(editor.getJSON()).toEqual(before);
      expect(element.querySelector('pre.answer-field')!.textContent).toBe(answer);
    } finally { editor.destroy(); }
  });
  const examples = [
    '# Глава 1\n\nОбычный текст с **жирным** и *курсивом*.',
    '## Заголовок 2\n\n### Заголовок 3\n\n> Цитата\n\nСледующий абзац.',
    '- Первый\n- Второй\n  - Вложенный\n\n1. Один\n2. Два',
    'Текст с [ссылкой](https://example.com), `кодом` и ~~зачёркиванием~~.',
    '```js\nconst answer = 42;\n```\n\n---\n\nКонец.',
    'Кириллица, длинное тире — кавычки «ёлочки», 🪶.\n\nПоследний абзац.',
  ];
  it.each(examples)('сохраняет структуру: %s', markdown => {
    const editor = new Editor({ extensions: editorExtensions(), content: markdown, contentType: 'markdown' });
    try {
      const before = editor.getJSON();
      editor.commands.setContent(editor.getMarkdown(), { contentType: 'markdown' });
      expect(editor.getJSON()).toEqual(before);
    } finally { editor.destroy(); }
  });
  it('сохраняет колонки, поля, портрет и текст за пределами колонок', async () => {
    const markdown = [
      '# Мира', '', ':::: columns', '::: column', '',
      '```field label="Роль" locked=false', 'Картограф', ':::', '```', '',
      ':::', '', '::: column width=180px', '',
      '![Мира \\[портрет\\]](<images/Мира Северная.jpg> "Мира")', '',
      ':::', '::::', '', '## Предыстория',
    ].join('\n');
    expect(sourceReason(markdown)).toBeNull();
    expect(sourceReason(markdown.replaceAll('\n', '\r\n'))).toBeNull();
    const loadImage = async () => 'data:image/png;base64,portrait';
    const element = document.createElement('div');
    const editor = new Editor({ element, extensions: editorExtensions(loadImage), content: markdown, contentType: 'markdown' });
    try {
      expect(element.querySelectorAll('.manuscript-columns > .manuscript-column')).toHaveLength(2);
      expect(element.querySelector('[data-column-width="180"] .document-image img')?.getAttribute('alt')).toBe('Мира [портрет]');
      await Promise.resolve();
      expect(element.querySelector('.document-image img')?.getAttribute('src')).toBe('data:image/png;base64,portrait');
      expect(editor.state.doc.lastChild?.type.name).toBe('heading');
      let fieldPosition = 0;
      editor.state.doc.descendants((node, pos) => { if (node.type.name === 'codeBlock') fieldPosition = pos; });
      editor.view.dispatch(editor.state.tr.insertText('Новый ', fieldPosition + 1));
      const before = editor.getJSON();
      const saved = editor.getMarkdown();
      expect(saved).toContain('Новый Картограф\n:::\n```');
      expect(sourceReason(saved)).toBeNull();
      replaceEditorMarkdown(editor, saved);
      expect(editor.getJSON()).toEqual(before);
      removeFieldBlock(editor, fieldPosition, false);
      expect(sourceReason(editor.getMarkdown())).toBeNull();
      expect(element.querySelectorAll('.manuscript-column')).toHaveLength(2);
    } finally { editor.destroy(); }
  });
  it.each([
    ':::: columns\n::: column\nТекст\n:::\n',
    ':::: columns\n::: column width=wide\nТекст\n:::\n::::',
    ':::: columns\n```text\nМежду колонками\n```\n::: column\nТекст\n:::\n::::',
  ])('сохраняет незавершённую разметку колонок в режиме Markdown', content => {
    expect(sourceReason(content)).toContain('Проверьте разметку колонок');
  });
  it('открывает старый блок с stretch=true без галочки и сохраняет портрет', () => {
    const element = document.createElement('div');
    const dossier = defaultTemplate('character').replace(':::: columns', ':::: columns stretch=true');
    const editor = new Editor({ element, extensions: editorExtensions(), content: dossier, contentType: 'markdown' });
    try {
      expect(element.querySelector('input[type="checkbox"]')).toBeNull();
      expect(element.querySelector('.manuscript-columns > [data-image-only] [data-frame]')).not.toBeNull();
      const source = editor.getMarkdown();
      expect(source).toContain(':::: columns stretch=true\n');
      expect(source).toContain('{image fit=cover width=180 height=240}');
      expect(sourceReason(source)).toBeNull();

      const before = editor.getJSON();
      replaceEditorMarkdown(editor, source);
      expect(editor.getJSON()).toEqual(before);
      const pasted = new Editor({ extensions: editorExtensions(), content: editor.getHTML() });
      try { expect(pasted.getJSON()).toEqual(editor.getJSON()); } finally { pasted.destroy(); }
    } finally { editor.destroy(); }
  });
  it('сохраняет оформление поля изображения, включая пустое поле и соседний текст', () => {
    const markdown = 'До ![Мира](<images/мой файл.jpg> "Портрет"){image fit=cover width=180 height=240 align=center} после.\n\n![](){image fit=width align=right}';
    const editor = new Editor({ extensions: editorExtensions(), content: markdown, contentType: 'markdown' });
    try {
      expect(editor.state.doc.firstChild?.child(1).attrs).toMatchObject({
        src: 'images/мой файл.jpg', fit: 'cover', width: 180, height: 240, align: 'center', title: 'Портрет',
      });
      expect(editor.state.doc.lastChild?.firstChild?.attrs).toMatchObject({ src: '', fit: 'width', align: 'right' });
      expect(editor.getMarkdown()).toBe(markdown);
      const before = editor.getJSON();
      replaceEditorMarkdown(editor, editor.getMarkdown());
      expect(editor.getJSON()).toEqual(before);
    } finally { editor.destroy(); }
  });
  it('вставляет поле между буквами или после защищённого ответа', () => {
    const editor = new Editor({
      extensions: editorExtensions(), content: 'До и после.\n\n```field label="Роль" locked=true\nОтвет\n```', contentType: 'markdown',
    });
    try {
      expect(insertImage(editor, 3, { src: '/images/моя-картинка.png' })).toBe(true);
      expect(editor.state.doc.firstChild?.child(1).attrs.src).toBe('/images/моя-картинка.png');
      const answer = editor.state.doc.lastChild!;
      expect(insertImage(editor, editor.state.doc.firstChild!.nodeSize + 2, {})).toBe(true);
      expect(editor.state.doc.child(1).eq(answer)).toBe(true);
      expect(editor.state.doc.lastChild?.firstChild?.type.name).toBe('documentImage');
    } finally { editor.destroy(); }
  });
  it.each(['| A | B |\n|---|---|\n| 1 | 2 |', '- [x] Задача', '<div>HTML</div>', '[^1]: Сноска', '---\ntitle: Книга\n---'])('отправляет расширенную разметку в исходный режим: %s', content => {
    expect(sourceReason(content)).not.toBeNull();
  });
  it('поддерживает обычную прозу в визуальном режиме', () => { expect(sourceReason(examples[0])).toBeNull(); });
  it('открывает большие документы в исходном режиме', () => { expect(sourceReason('т'.repeat(200001))).not.toBeNull(); });
});
