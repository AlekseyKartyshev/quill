import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import { editorExtensions, sourceReason } from '../src/renderer/components/Editor/markdown';
import { defaultTemplate, templateNames, type TemplateId } from '../src/shared/templates';
import { replaceEditorMarkdown } from '../src/renderer/components/Editor/protectedFields';
import { fieldInfo, upgradeLegacyFields } from '../src/shared/fieldSyntax';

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
  it.each(['![Изображение](cover.png)', '| A | B |\n|---|---|\n| 1 | 2 |', '- [x] Задача', '<div>HTML</div>', '[^1]: Сноска', '---\ntitle: Книга\n---'])('отправляет расширенную разметку в исходный режим: %s', content => {
    expect(sourceReason(content)).not.toBeNull();
  });
  it('поддерживает обычную прозу в визуальном режиме', () => { expect(sourceReason(examples[0])).toBeNull(); });
  it('открывает большие документы в исходном режиме', () => { expect(sourceReason('т'.repeat(200001))).not.toBeNull(); });
});
