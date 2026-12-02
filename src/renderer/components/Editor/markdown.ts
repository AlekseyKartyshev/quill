import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import CodeBlock from '@tiptap/extension-code-block';
import { ProtectedFields } from './protectedFields';
import { fieldInfo, parseFieldInfo } from '../../../shared/fieldSyntax';
import { fieldNodeView } from './fieldNodeView';
import type { Attributes } from '@tiptap/core';

const FieldCodeBlock = CodeBlock.extend({
  addAttributes() {
    const inherited: Attributes = this.parent?.() ?? {};
    return { ...inherited,
      language: { ...inherited.language, parseHTML: element => element.classList.contains('answer-field-card') ? 'field' : inherited.language?.parseHTML?.(element) ?? null },
      label: { default: '', rendered: false, parseHTML: element => element.dataset.fieldLabel || '' },
      locked: { default: false, rendered: false, parseHTML: element => element.dataset.fieldLocked === 'true' },
    };
  },
  parseHTML() {
    return [
      { tag: 'div.answer-field-card', contentElement: 'pre code', preserveWhitespace: 'full', getAttrs: () => ({ language: 'field' }) },
      ...(this.parent?.() ?? []),
    ];
  },
  addNodeView() { return fieldNodeView; },
  parseMarkdown(token, helpers) {
    const info = typeof token.lang === 'string' ? token.lang : '';
    // Marked unescapes backslashes in `lang`; JSON attributes need the raw
    // opening line so quotes and Windows paths remain intact.
    const rawInfo = typeof token.raw === 'string' ? /^ {0,3}(?:`{3,}|~{3,})([^\r\n]*)/.exec(token.raw)?.[1].trim() : undefined;
    const field = parseFieldInfo(rawInfo ?? info);
    return helpers.createNode('codeBlock', { language: field ? 'field' : info || null, label: field?.label || '', locked: field?.locked || false },
      token.text ? [helpers.createTextNode(token.text)] : []);
  },
  renderHTML({ node, HTMLAttributes }) {
    const field = node.attrs.language === 'field';
    if (field) return ['div', { class: 'answer-field-card', 'data-field-label': node.attrs.label, 'data-field-locked': String(node.attrs.locked) },
      ['div', { class: 'answer-field-static-label' }, node.attrs.label || 'Поле для текста'],
      ['pre', { ...HTMLAttributes, class: 'answer-field', 'data-field-label': node.attrs.label, 'data-field-locked': String(node.attrs.locked), 'aria-label': node.attrs.label || 'Поле для текста' }, ['code', { class: 'language-field' }, 0]]];
    return ['pre', { ...HTMLAttributes, ...(field ? { class: 'answer-field', 'aria-label': 'Поле для текста', 'data-placeholder': 'Введите ответ…' } : {}) },
      ['code', { class: node.attrs.language ? `language-${node.attrs.language}` : null }, 0]];
  },
  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node.content ?? []);
    const longest = [...content.matchAll(/`+/g)].reduce((max, match) => Math.max(max, match[0].length), 0);
    const fence = '`'.repeat(Math.max(3, longest + 1));
    const info = node.attrs?.language === 'field' ? fieldInfo(node.attrs.label || '', Boolean(node.attrs.locked)) : node.attrs?.language ?? '';
    return `${fence}${info}\n${content}\n${fence}`;
  },
});

export const editorExtensions = () => [
  StarterKit.configure({
    underline: false,
    codeBlock: false,
    // A synthesized trailing paragraph changes Markdown on every parse/serialize cycle.
    trailingNode: false,
    link: { openOnClick: false, autolink: false },
  }),
  FieldCodeBlock,
  ProtectedFields,
  Markdown,
];

function outsideCodeFences(content: string): string {
  let fence: { char: string; length: number } | null = null;
  return content.split('\n').map(line => {
    const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!fence && match) { fence = { char: match[1][0], length: match[1].length }; return ''; }
    if (fence) {
      if (match && match[1][0] === fence.char && match[1].length >= fence.length && !match[2].trim()) fence = null;
      return '';
    }
    return line;
  }).join('\n');
}

export function sourceReason(content: string): string | null {
  if (content.length > 200_000) return 'Большой документ открыт в режиме Markdown для быстрого ввода.';
  // These constructs are not represented by the MVP schema. Keep the original source editable.
  if (/!\[[^\]]*\]\(|<\/?[a-z][^>]*>|^\s*\|.*\||^\s*[-*+]\s+\[[ xX]\]|^\s*\[\^[^\]]+\]|^---\s*\n[\s\S]*?\n---|\$\$|^\s*\[[^\]]+\]:/im.test(outsideCodeFences(content))) {
    return 'В документе есть расширенный Markdown. Режим исходного текста сохраняет его разметку.';
  }
  return null;
}
