import type { Editor } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { dropPoint } from '@tiptap/pm/transform';

export type ImageTarget = { pos: number; replace?: boolean };
export type ReceiveImage = (editor: Editor, file: File, target: ImageTarget) => void;

export function selectedImage(editor: Editor) {
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.node.type.name === 'documentImage' ? selection : null;
}

export function insertImage(editor: Editor, pos: number, attrs: Record<string, unknown>, select = false): boolean {
  const { doc, schema, tr } = editor.state;
  const image = schema.nodes.documentImage.create(attrs);
  const location = doc.resolve(pos);
  let imagePos: number;
  if (location.parent.inlineContent && !location.parent.type.spec.code) {
    tr.insert(pos, image);
    imagePos = pos;
  } else {
    const paragraph = schema.nodes.paragraph.create(null, image);
    const boundary = location.parent.type.spec.code ? location.after() : pos;
    const target = dropPoint(doc, boundary, new Slice(Fragment.from(paragraph), 0, 0));
    if (target === null) return false;
    tr.insert(target, paragraph);
    imagePos = target + 1;
  }
  if (select) tr.setSelection(NodeSelection.create(tr.doc, imagePos)).scrollIntoView();
  editor.view.dispatch(tr);
  return editor.state.doc === tr.doc;
}
