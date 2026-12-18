import { Node } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';

const groupStart = /^ {0,3}::::[ \t]+columns(?:[ \t]+stretch=(true|false))?[ \t]*$/;
const groupStartInDocument = new RegExp(groupStart.source, 'm');
const columnStart = /^ {0,3}:::[ \t]+column(?:[ \t]+width=([1-9]\d{0,3})px)?[ \t]*$/;
const columnEnd = /^ {0,3}:::[ \t]*$/;
const groupEnd = /^ {0,3}::::[ \t]*$/;
const columnDirective = /^ {0,3}:{3,}[ \t]+columns?\b/m;

export function* markdownLines(source: string) {
  let fence: string | undefined;
  for (const match of source.matchAll(/[^\n]*\n|[^\n]+$/g)) {
    const text = match[0].replace(/\n$/, '');
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    const code = Boolean(fence || marker);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
    } else {
      fence = marker?.[1];
    }
    yield { text, code, start: match.index, end: match.index + match[0].length };
  }
}

function readColumns(source: string) {
  const firstLine = source.indexOf('\n');
  if (firstLine < 0) return;
  const openingLine = groupStart.exec(source.slice(0, firstLine));
  if (!openingLine) return;
  const stretch = openingLine[1] === 'true';
  const columns: { width: number | null; content: string }[] = [];
  let previousEnd = firstLine + 1;
  let column: { width: number | null; start: number } | undefined;
  for (const { text, code, start, end } of markdownLines(source)) {
    if (start <= firstLine || code) continue;
    if (column) {
      if (columnEnd.test(text)) {
        columns.push({ width: column.width, content: source.slice(column.start, start) });
        column = undefined;
        previousEnd = end;
      } else if (groupEnd.test(text) || columnDirective.test(text)) {
        return;
      }
    } else if (text.trim()) {
      if (source.slice(previousEnd, start).trim()) return;
      if (groupEnd.test(text) && columns.length) return { raw: source.slice(0, end), columns, stretch };
      const opening = columnStart.exec(text);
      if (!opening) return;
      column = { width: opening[1] ? Number(opening[1]) : null, start: end };
    }
  }
}

export function hasIncompleteColumns(source: string): boolean {
  let groupEnd = 0;
  for (const { text, code, start } of markdownLines(source)) {
    if (code || start < groupEnd || !columnDirective.test(text)) continue;
    const group = readColumns(source.slice(start));
    if (!group) return true;
    groupEnd = start + group.raw.length;
  }
  return false;
}

function flowAroundPortrait(dom: HTMLElement, frame: Element | null) {
  // Measure at the regular column width, including any answer already shown full width.
  dom.removeAttribute('data-portrait-flow');
  const columns = dom.querySelectorAll(':scope > [data-column]');
  const [answers, portrait] = columns;
  if (!frame || columns.length !== 2 || !portrait.contains(frame)) return;
  answers.querySelector(':scope > [data-below-portrait]')?.removeAttribute('data-below-portrait');
  const cards = Array.from(answers.children);
  if (!cards.length || cards.some(card => !card.classList.contains('answer-field-card'))) return;
  const answersBox = answers.getBoundingClientRect();
  const portraitBox = portrait.getBoundingClientRect();
  if (!answersBox.width || Math.abs(answersBox.top - portraitBox.top) > 1) return;

  const frameBottom = frame.getBoundingClientRect().bottom;
  const firstWideCard = cards.find(card => card.getBoundingClientRect().bottom > frameBottom + 1);
  if (!firstWideCard) return;
  firstWideCard.setAttribute('data-below-portrait', '');
  dom.style.setProperty('--portrait-flow-width', `${portraitBox.width}px`);
  dom.style.setProperty('--portrait-flow-height', `${frameBottom - portraitBox.top}px`);
  dom.setAttribute('data-portrait-flow', '');
}

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column+',
  defining: true,
  addAttributes() {
    return { stretch: { default: false, rendered: false, parseHTML: element => element.hasAttribute('data-stretch') } };
  },
  parseHTML() { return [{ tag: 'div[data-columns]' }]; },
  renderHTML({ node }) {
    return ['div', { class: 'manuscript-columns', 'data-columns': '', 'data-stretch': node.attrs.stretch ? '' : null }, 0];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'manuscript-columns';
      dom.setAttribute('data-columns', '');
      let nextLayout = 0;
      let portrait: Element | null = null;
      const layout = () => {
        const nextPortrait = dom.querySelector(':scope > [data-column-width][data-image-only] .document-image-button');
        if (nextPortrait !== portrait) {
          if (portrait) observer?.unobserve(portrait);
          if (nextPortrait) observer?.observe(nextPortrait);
          portrait = nextPortrait;
        }
        flowAroundPortrait(dom, portrait);
      };
      const scheduleLayout = () => {
        cancelAnimationFrame(nextLayout);
        nextLayout = requestAnimationFrame(layout);
      };
      let width = 0;
      const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(entries => {
        if (entries.some(entry => entry.target !== dom || width !== entry.contentRect.width)) {
          width = dom.getBoundingClientRect().width;
          cancelAnimationFrame(nextLayout);
          layout();
        }
      });
      observer?.observe(dom);
      scheduleLayout();
      return {
        dom, contentDOM: dom,
        update(next) {
          if (next.type !== node.type) return false;
          scheduleLayout();
          return true;
        },
        ignoreMutation: mutation => mutation.type === 'attributes' && mutation.target === dom,
        destroy() {
          observer?.disconnect();
          cancelAnimationFrame(nextLayout);
        },
      };
    };
  },
  markdownTokenizer: {
    name: 'columns',
    level: 'block',
    start: source => source.search(groupStartInDocument),
    tokenize(source, _tokens, lexer) {
      const group = readColumns(source);
      if (!group) return;
      return {
        type: 'columns',
        raw: group.raw,
        stretch: group.stretch,
        tokens: group.columns.map(column => ({ type: 'column', width: column.width, tokens: lexer.blockTokens(column.content) })),
      };
    },
  },
  parseMarkdown(token, helpers) {
    return helpers.createNode('columns', { stretch: token.stretch === true }, helpers.parseChildren(token.tokens ?? []));
  },
  renderMarkdown(node, helpers) {
    const stretch = node.attrs?.stretch ? ' stretch=true' : '';
    return `:::: columns${stretch}\n${helpers.renderChildren(node.content ?? [], '\n\n')}\n::::`;
  },
});

function imageOnlyColumn(node: ProseMirrorNode): boolean {
  const paragraph = node.firstChild;
  return node.childCount === 1 && paragraph?.type.name === 'paragraph'
    && paragraph.childCount === 1 && paragraph.firstChild?.type.name === 'documentImage';
}

export const Column = Node.create({
  name: 'column',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      width: { default: null, rendered: false, parseHTML: element => {
        const width = element.dataset.columnWidth;
        return width && /^[1-9]\d{0,3}$/.test(width) ? Number(width) : null;
      } },
    };
  },
  parseHTML() { return [{ tag: 'div[data-column]' }]; },
  renderHTML({ node }) {
    const width = node.attrs.width;
    return ['div', {
      class: 'manuscript-column', 'data-column': '',
      'data-image-only': imageOnlyColumn(node) ? '' : null,
      ...(width ? { 'data-column-width': width, style: `--column-width: ${width}px` } : {}),
    }, 0];
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'manuscript-column';
      dom.setAttribute('data-column', '');
      const refresh = (column: ProseMirrorNode) => {
        const width = column.attrs.width;
        if (width) dom.dataset.columnWidth = String(width);
        else dom.removeAttribute('data-column-width');
        dom.style.setProperty('--column-width', width ? `${width}px` : '');
        dom.toggleAttribute('data-image-only', imageOnlyColumn(column));
      };
      refresh(node);
      return {
        dom, contentDOM: dom,
        update(next) {
          if (next.type !== node.type) return false;
          refresh(next);
          return true;
        },
        ignoreMutation: mutation => mutation.type === 'attributes' && mutation.target === dom,
      };
    };
  },
  parseMarkdown(token, helpers) {
    const content = helpers.parseChildren(token.tokens ?? []);
    return helpers.createNode('column', { width: token.width }, content.length ? content : [helpers.createNode('paragraph')]);
  },
  renderMarkdown(node, helpers) {
    const width = node.attrs?.width ? ` width=${node.attrs.width}px` : '';
    const content = helpers.renderChildren(node.content ?? [], '\n\n');
    return `::: column${width}\n${content ? `${content}\n` : ''}:::`;
  },
});
