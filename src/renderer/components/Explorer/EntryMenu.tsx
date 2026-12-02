import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FileNode } from '../../../shared/types';
import type { EntryAction } from './Explorer';

export function EntryMenu({ node, anchor, busy, close, onAction, focusMenu = true, variant }: {
  node: FileNode; anchor: HTMLElement; busy: boolean; close: () => void;
  onAction: (action: EntryAction, node: FileNode) => void;
  focusMenu?: boolean;
  variant?: 'templates';
}) {
  const popup = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const bounds = anchor.getBoundingClientRect();
    const menu = popup.current!.getBoundingClientRect();
    const right = bounds.right + 6;
    const left = right + menu.width <= window.innerWidth - 8 ? right : bounds.left - menu.width - 6;
    setPosition({ left: Math.max(8, Math.min(left, window.innerWidth - menu.width - 8)), top: Math.max(8, Math.min(bounds.top, window.innerHeight - menu.height - 8)) });
    if (focusMenu) popup.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [anchor, node.path, focusMenu]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !anchor.contains(event.target)) close();
    };
    const scroll = (event: Event) => { if (!(event.target instanceof Node && popup.current?.contains(event.target))) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !(event.target instanceof Node && popup.current?.contains(event.target))) close(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [anchor, close]);
  const dismiss = () => { close(); if (anchor.isConnected) anchor.focus({ preventScroll: true }); };
  const actions: [EntryAction, string][] = variant === 'templates' ? [
    ['character', 'Создать героя'], ['location', 'Создать локацию'], ['world', 'Создать мир'],
    ['edit-character', 'Шаблон героя…'], ['edit-location', 'Шаблон локации…'], ['edit-world', 'Шаблон мира…'],
  ] : [
    ...(node.kind === 'directory' ? [['file', 'Новый документ'], ['folder', 'Новая папка']] as [EntryAction, string][] : []),
    ...(node.kind === 'directory' ? [['character', 'Создать героя'], ['location', 'Создать локацию'], ['world', 'Создать мир']] as [EntryAction, string][] : []),
    ['rename', 'Переименовать'], ['move', 'Переместить'], ['delete', 'В корзину'],
  ];
  return createPortal(<div ref={popup} className="entry-menu" role="menu" aria-label={`Действия: ${node.name}`} style={position}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(); }
      else if (event.key === 'Tab') dismiss();
      else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const buttons = [...popup.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
        buttons[next]?.focus();
      }
    }}>
    {actions.map(([action, label]) => <button key={action} role="menuitem" tabIndex={-1} disabled={busy}
      onClick={() => { dismiss(); onAction(action, node); }}>{label}{action === 'rename' && <kbd>F2</kbd>}</button>)}
  </div>, document.body);
}
