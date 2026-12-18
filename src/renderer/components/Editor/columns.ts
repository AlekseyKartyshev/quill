import { Node } from '@tiptap/core';

const groupStart = /^ {0,3}::::[ \t]+columns[ \t]*$/;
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
  if (firstLine < 0 || !groupStart.test(source.slice(0, firstLine))) return;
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
      if (groupEnd.test(text) && columns.length) return { raw: source.slice(0, end), columns };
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

export const Columns = Node.create({
  name: 'columns',
  group: 'block',
  content: 'column+',
  defining: true,
  parseHTML() { return [{ tag: 'div[data-columns]' }]; },
  renderHTML() { return ['div', { class: 'manuscript-columns', 'data-columns': '' }, 0]; },
  markdownTokenizer: {
    name: 'columns',
    level: 'block',
    start: source => source.search(/^ {0,3}::::[ \t]+columns[ \t]*$/m),
    tokenize(source, _tokens, lexer) {
      const group = readColumns(source);
      if (!group) return;
      return {
        type: 'columns',
        raw: group.raw,
        tokens: group.columns.map(column => ({ type: 'column', width: column.width, tokens: lexer.blockTokens(column.content) })),
      };
    },
  },
  parseMarkdown(token, helpers) {
    return helpers.createNode('columns', {}, helpers.parseChildren(token.tokens ?? []));
  },
  renderMarkdown(node, helpers) {
    return `:::: columns\n${helpers.renderChildren(node.content ?? [], '\n\n')}\n::::`;
  },
});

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
      ...(width ? { 'data-column-width': width, style: `--column-width: ${width}px` } : {}),
    }, 0];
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
