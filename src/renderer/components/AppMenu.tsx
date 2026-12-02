import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { AppCommand, NativeMenuAction } from '../../shared/types';
import { message, unwrap, useWorkspace } from '../stores/workspace';

type Item = { label: string; shortcut?: string; command?: AppCommand; action?: NativeMenuAction; disabled?: boolean; checked?: boolean } | null;
const labels = ['Файл', 'Правка', 'Вид'];

export function AppMenu({ onCommand }: { onCommand: (command: AppCommand) => void }) {
  const { project, tabs, active, busy, sidebarVisible, bookVisible } = useWorkspace();
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const range = useRef<Range | null>(null);
  const menus: Item[][] = [
    [
      { label: 'Создать книгу…', shortcut: 'Ctrl+Shift+N', command: 'new-project', disabled: busy },
      { label: 'Открыть папку…', shortcut: 'Ctrl+O', command: 'open-project', disabled: busy },
      { label: 'Закрыть проект', command: 'close-project', disabled: busy || !project }, null,
      { label: 'Новая глава…', shortcut: 'Ctrl+N', command: 'new-file', disabled: busy || !project },
      { label: 'Сохранить', shortcut: 'Ctrl+S', command: 'save', disabled: busy || (!active && !bookVisible) },
      { label: 'Сохранить всё', shortcut: 'Ctrl+Shift+S', command: 'save-all', disabled: busy || (!tabs.length && !project) },
      { label: 'Закрыть вкладку', shortcut: 'Ctrl+W', command: 'close-tab', disabled: busy || (!active && !bookVisible) }, null,
      { label: 'Выйти', action: 'quit' },
    ],
    [
      { label: 'Отменить', shortcut: 'Ctrl+Z', action: 'undo', disabled: busy },
      { label: 'Повторить', shortcut: 'Ctrl+Shift+Z', action: 'redo', disabled: busy }, null,
      { label: 'Вырезать', shortcut: 'Ctrl+X', action: 'cut', disabled: busy },
      { label: 'Копировать', shortcut: 'Ctrl+C', action: 'copy' },
      { label: 'Вставить', shortcut: 'Ctrl+V', action: 'paste', disabled: busy },
      { label: 'Выделить всё', shortcut: 'Ctrl+A', action: 'selectAll' },
    ],
    [
      { label: 'Боковая панель', shortcut: 'Ctrl+Shift+E', command: 'toggle-sidebar', checked: sidebarVisible }, null,
      { label: 'Сбросить масштаб', shortcut: 'Ctrl+0', action: 'resetZoom' },
      { label: 'Увеличить', shortcut: 'Ctrl++', action: 'zoomIn' },
      { label: 'Уменьшить', shortcut: 'Ctrl+−', action: 'zoomOut' }, null,
      { label: 'Полный экран', shortcut: 'F11', action: 'togglefullscreen' },
      ...(import.meta.env.DEV ? [{ label: 'Инструменты разработчика', action: 'toggleDevTools' as const }] : []),
    ],
  ];
  const show = (index: number) => {
    if (open === null) {
      previous.current = document.activeElement as HTMLElement | null;
      const selection = window.getSelection();
      range.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    }
    setOpen(index); setSelected(menus[index].findIndex(item => item && !item.disabled));
  };
  const restore = () => {
    previous.current?.focus({ preventScroll: true });
    if (range.current && range.current.startContainer.isConnected && range.current.endContainer.isConnected) {
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range.current);
    }
  };
  const dismiss = (trigger = false) => {
    setOpen(null);
    if (trigger) nav.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"][aria-haspopup]')[open ?? 0]?.focus();
  };
  const run = (item: Item) => {
    if (!item || item.disabled) return;
    dismiss(); restore();
    if (item.command) onCommand(item.command);
    if (item.action) void window.quill.menuAction(item.action).then(unwrap).catch(error => useWorkspace.setState({ error: message(error) }));
  };
  useEffect(() => { if (open !== null) popup.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !nav.current?.contains(event.target)) setOpen(null); };
    const blur = () => setOpen(null);
    document.addEventListener('pointerdown', outside); window.addEventListener('blur', blur);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('blur', blur); };
  }, []);
  return <nav ref={nav} className="topbar-menu" aria-label="Меню приложения" role="menubar">
    {labels.map((label, index) => <div className="app-menu-slot" key={label}>
      <button role="menuitem" aria-haspopup="menu" aria-expanded={open === index} aria-controls={open === index ? 'app-menu-popup' : undefined}
        onMouseDown={event => event.preventDefault()} onClick={() => open === index ? dismiss(true) : show(index)}
        onMouseEnter={() => { if (open !== null && open !== index) show(index); }}
        onKeyDown={event => {
          if (['ArrowDown', 'Enter', ' '].includes(event.key)) { event.preventDefault(); show(index); }
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault(); const next = (index + (event.key === 'ArrowRight' ? 1 : 2)) % labels.length;
            nav.current?.querySelectorAll<HTMLButtonElement>('[aria-haspopup]')[next]?.focus();
          }
        }}>{label}</button>
      {open === index && <div ref={popup} id="app-menu-popup" className="app-menu-popup" role="menu" aria-label={label} tabIndex={-1}
        aria-activedescendant={`app-menu-item-${selected}`} onKeyDown={event => {
          if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault(); const available = menus[index].flatMap((item, i) => item && !item.disabled ? [i] : []);
            const position = available.indexOf(selected);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? available.length - 1 : (position + (event.key === 'ArrowDown' ? 1 : available.length - 1)) % available.length;
            setSelected(available[next]);
          } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault(); show((index + (event.key === 'ArrowRight' ? 1 : 2)) % labels.length);
          } else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(menus[index][selected]); }
          else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(true); }
          else if (event.key === 'Tab') dismiss();
        }}>
        {menus[index].map((item, i) => item ? <button id={`app-menu-item-${i}`} key={item.label} role={item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
          aria-checked={item.checked} aria-disabled={item.disabled || undefined} tabIndex={-1} className={selected === i ? 'menu-highlighted' : ''}
          onMouseEnter={() => { if (!item.disabled) setSelected(i); }} onMouseDown={event => event.preventDefault()} onClick={() => run(item)}>
          <span className="menu-check">{item.checked && <Check size={14} />}</span><span>{item.label}</span>
          {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
        </button> : <div className="app-menu-separator" role="separator" key={i} />)}
      </div>}
    </div>)}
  </nav>;
}
