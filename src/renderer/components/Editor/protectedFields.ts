import { Extension, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, Selection, TextSelection } from '@tiptap/pm/state';
import { upgradeLegacyFields } from '../../../shared/fieldSyntax';

const markdownReplacement = 'quill:structure-from-markdown';
const fieldAction = 'quill:explicit-field-action';
export const isField = (node: ProseMirrorNode | null) => node?.type.name === 'codeBlock' && node.attrs.language === 'field';

export function editFieldLabel(editor: Editor, pos: number, label: string): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!editor.isEditable || !node || !isField(node) || node.attrs.locked) return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, label: label.replace(/[\r\n]/g, ' ').slice(0, 500) })
    .setMeta(fieldAction, { pos, action: 'attributes' }));
}

export function toggleFieldLock(editor: Editor, pos: number): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!editor.isEditable || !node || !isField(node)) return;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, locked: !node.attrs.locked })
    .setMeta(fieldAction, { pos, action: 'attributes' }));
}

export function removeFieldBlock(editor: Editor, pos: number, keepText: boolean): void {
  const node = editor.state.doc.nodeAt(pos);
  if (!editor.isEditable || !node || !isField(node)) return;
  const transaction = editor.state.tr.setMeta(fieldAction, { pos, action: 'remove' });
  if (keepText) {
    const content: ProseMirrorNode[] = [];
    node.textContent.split('\n').forEach((line, index) => {
      if (index) content.push(editor.schema.nodes.hardBreak.create());
      if (line) content.push(editor.schema.text(line));
    });
    transaction.replaceWith(pos, pos + node.nodeSize, editor.schema.nodes.paragraph.create(null, content));
  } else transaction.delete(pos, pos + node.nodeSize);
  transaction.setSelection(Selection.near(transaction.doc.resolve(Math.min(pos, transaction.doc.content.size))));
  editor.view.dispatch(transaction); editor.view.focus();
}

export const ProtectedFields = Extension.create({
  name: 'protectedFields', priority: 1000,
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('protectedFields'),
      filterTransaction(transaction, state) {
        if (!transaction.docChanged || transaction.getMeta(markdownReplacement)) return true;
        const explicit = transaction.getMeta(fieldAction) as { pos: number; action: 'attributes' | 'remove' } | undefined;
        let valid = true;
        state.doc.descendants((node, pos) => {
          if (!valid || !isField(node)) return;
          const mapped = transaction.mapping.mapResult(pos, 1);
          const next = transaction.doc.nodeAt(mapped.pos);
          if (explicit?.pos === pos) {
            if (explicit.action === 'remove') return;
            valid = Boolean(next && isField(next) && node.content.eq(next.content));
            return;
          }
          const end = transaction.mapping.mapResult(pos + node.nodeSize, -1);
          if (mapped.deletedAfter || end.deletedBefore || !isField(next)) { valid = false; return; }
          if (node.attrs.locked && !node.eq(next!)) valid = false;
        });
        return valid;
      },
      props: {
        handleKeyDown(view, event) {
          const selection = view.state.selection;
          if ((event.key === 'Backspace' || event.key === 'Delete') && selection instanceof NodeSelection && isField(selection.node)) {
            if (selection.node.attrs.locked) return true;
            const transaction = view.state.tr.delete(selection.from + 1, selection.to - 1);
            transaction.setSelection(TextSelection.create(transaction.doc, selection.from + 1));
            view.dispatch(transaction); return true;
          }
          return false;
        },
      },
    })];
  },
});

export function replaceEditorMarkdown(editor: Editor, content: string): void {
  editor.chain().command(({ tr }) => { tr.setMeta(markdownReplacement, true); return true; })
    .setContent(upgradeLegacyFields(content), { contentType: 'markdown', emitUpdate: false }).run();
}
