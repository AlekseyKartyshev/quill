import type { NodeViewRendererProps } from '@tiptap/core';
import type { NodeView, ViewMutationRecord } from '@tiptap/pm/view';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { editFieldLabel, isField, removeFieldBlock, toggleFieldLock } from './protectedFields';

function lockIcon(locked: boolean) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '15'); svg.setAttribute('height', '15');
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.7'); svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const rect = document.createElementNS(svg.namespaceURI, 'rect');
  for (const [key, value] of Object.entries({ x: '4', y: '11', width: '16', height: '10', rx: '2' })) rect.setAttribute(key, value);
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', locked ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2');
  svg.append(rect, path); return svg;
}

export function fieldNodeView({ node: initialNode, editor, getPos }: NodeViewRendererProps): NodeView {
  let node = initialNode;
  const field = isField(node);
  const pre = document.createElement('pre');
  const code = document.createElement('code'); pre.append(code);
  if (!field) {
    code.className = node.attrs.language ? `language-${node.attrs.language}` : '';
    return { dom: pre, contentDOM: code, update(next) {
      if (next.type !== node.type || isField(next)) return false;
      node = next; code.className = node.attrs.language ? `language-${node.attrs.language}` : ''; return true;
    } };
  }
  const dom = document.createElement('div'); dom.className = 'answer-field-card';
  const header = document.createElement('div'); header.className = 'answer-field-header'; header.contentEditable = 'false';
  const label = document.createElement('input'); label.className = 'field-label-input'; label.type = 'text'; label.maxLength = 500;
  label.placeholder = 'Подпись поля'; label.setAttribute('aria-label', 'Подпись поля');
  label.title = 'Нажмите, чтобы изменить подпись';
  const labelNotch = document.createElement('div'); labelNotch.className = 'field-label-notch'; labelNotch.append(label);
  const actions = document.createElement('div'); actions.className = 'field-actions';
  const button = (text: string, title: string) => {
    const result = document.createElement('button'); result.type = 'button'; result.className = 'field-action';
    result.textContent = text; result.title = title; result.setAttribute('aria-label', title); actions.append(result); return result;
  };
  const lock = button('', 'Защитить поле'); lock.classList.add('field-lock');
  const unwrap = button('Удалить блок', 'Удалить блок, оставив текст');
  const remove = button('Удалить всё', 'Удалить блок вместе с текстом'); remove.classList.add('field-delete');
  header.append(labelNotch, actions); dom.append(header, pre);
  pre.className = 'answer-field'; pre.dataset.placeholder = 'Введите ответ…'; code.className = 'language-field';
  const position = () => { const value = getPos(); return typeof value === 'number' ? value : null; };
  label.addEventListener('input', () => { const pos = position(); if (pos !== null) editFieldLabel(editor, pos, label.value); });
  label.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault(); const pos = position();
      if (pos !== null) { editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos + 1))); editor.view.focus(); }
    }
  });
  lock.addEventListener('click', () => { const pos = position(); if (pos !== null) toggleFieldLock(editor, pos); });
  unwrap.addEventListener('click', () => { const pos = position(); if (pos !== null) removeFieldBlock(editor, pos, true); });
  remove.addEventListener('click', () => { const pos = position(); if (pos !== null) removeFieldBlock(editor, pos, false); });
  const refresh = () => {
    const locked = Boolean(node.attrs.locked);
    if (label.value !== node.attrs.label) label.value = node.attrs.label || '';
    label.readOnly = locked || !editor.isEditable;
    pre.contentEditable = code.contentEditable = String(!locked && editor.isEditable);
    pre.setAttribute('aria-label', node.attrs.label || 'Поле для текста'); pre.setAttribute('aria-readonly', String(locked));
    dom.dataset.fieldLabel = node.attrs.label || ''; dom.dataset.fieldLocked = String(locked);
    dom.classList.toggle('is-locked', locked);
    lock.replaceChildren(lockIcon(locked));
    lock.title = locked ? 'Разблокировать поле' : 'Защитить поле'; lock.setAttribute('aria-label', lock.title); lock.setAttribute('aria-pressed', String(locked));
    for (const control of [lock, unwrap, remove]) control.disabled = !editor.isEditable;
  };
  editor.on('update', refresh); refresh();
  return {
    dom, contentDOM: code,
    update(next: ProseMirrorNode) { if (next.type !== node.type || !isField(next)) return false; node = next; refresh(); return true; },
    stopEvent(event) { return event.target instanceof Node && header.contains(event.target); },
    ignoreMutation(mutation: ViewMutationRecord) {
      if (mutation.type === 'selection') return header.contains(document.activeElement);
      return mutation.type === 'attributes' || !code.contains(mutation.target);
    },
    destroy() { editor.off('update', refresh); },
  };
}
