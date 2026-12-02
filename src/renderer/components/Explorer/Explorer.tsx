import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { EntryMenu } from './EntryMenu';
import { ChevronDown, ChevronRight, FilePlus2, FileText, FolderOpen, FolderPlus, MoreHorizontal, RefreshCw, LayoutTemplate } from 'lucide-react';
import type { TemplateId } from '../../../shared/templates';
import type { FileNode } from '../../../shared/types';
import { message, useWorkspace } from '../../stores/workspace';

export type EntryAction = 'file' | 'folder' | 'rename' | 'move' | 'delete' | TemplateId | `edit-${TemplateId}`;
interface Props { onAction: (action: EntryAction, node?: FileNode) => void }

const parentPath = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
const within = (path: string, parent: string) => path.toLowerCase() === parent.toLowerCase() || path.toLowerCase().startsWith(`${parent.toLowerCase()}/`);
const dragType = 'application/x-quill-entry';

function RenameInput({ node, close, move }: { node: FileNode; close: () => void; move: (from: string, to: string) => Promise<void> }) {
  const [name, setName] = useState(node.name);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.scrollIntoView?.({ block: 'nearest' });
    const extension = node.kind === 'file' ? node.name.match(/\.(md|markdown)$/i) : null;
    input.current?.setSelectionRange(0, extension ? node.name.length - extension[0].length : node.name.length);
  }, [node]);
  const submit = async () => {
    if (finished.current) return;
    if (name === node.name) { finished.current = true; close(); return; }
    if (!name.trim() || name.length > 180 || /[\\/\x00-\x1f<>:"|?*]/.test(name) || /[. ]$/.test(name) || name.startsWith('.') || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) {
      setError('Введите допустимое имя без служебных символов.'); input.current?.focus(); return;
    }
    if (node.kind === 'file' && !/\.(md|markdown)$/i.test(name)) {
      setError('Сохраните расширение .md или .markdown.'); input.current?.focus(); return;
    }
    finished.current = true;
    setSaving(true);
    try { await move(node.path, parentPath(node.path) ? `${parentPath(node.path)}/${name}` : name); close(); }
    catch (error) { finished.current = false; setError(message(error)); setSaving(false); input.current?.focus(); }
  };
  return <div className="tree-rename">
    <input ref={input} aria-label={`Новое имя: ${node.name}`} aria-invalid={Boolean(error)} aria-describedby={error ? 'rename-error' : undefined}
      value={name} readOnly={saving} onChange={event => { setName(event.target.value); setError(''); }}
      onBlur={() => void submit()} onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Enter') { event.preventDefault(); void submit(); }
        if (event.key === 'Escape' && !saving) { event.preventDefault(); finished.current = true; close(); }
      }} />
    {error && <span id="rename-error" className="tree-rename-error" role="alert">{error}</span>}
  </div>;
}

export function Explorer({ onAction }: Props) {
  const { project, selected, active, busy, openFile, refresh, pendingRename } = useWorkspace();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<string | null>(null);
  const [menuByHover, setMenuByHover] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelHover = useCallback(() => {
    if (hoverTimer.current !== null) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }, []);
  useEffect(() => { cancelHover(); return cancelHover; }, [project?.root, busy, cancelHover]);
  const menuAnchor = useRef<HTMLElement | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [renaming, setRenaming] = useState<FileNode | null>(null);
  const [dragged, setDragged] = useState<FileNode | null>(null);
  const dragSource = useRef<FileNode | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const explorer = useRef<HTMLElement>(null);
  useEffect(() => { setRenaming(null); setMenu(null); setCollapsed(new Set()); }, [project?.root]);
  useEffect(() => {
    if (!pendingRename || !project) return;
    setCollapsed(previous => new Set([...previous].filter(path => !within(pendingRename.path, path))));
    setMenu(null); setRenaming(pendingRename);
    useWorkspace.setState({ pendingRename: null });
  }, [pendingRename, project?.root]);
  useEffect(() => {
    if (dropTarget === null || !dragged) return;
    const timer = setTimeout(() => setCollapsed(previous => { const next = new Set(previous); next.delete(dropTarget); return next; }), 600);
    return () => clearTimeout(timer);
  }, [dropTarget, dragged]);
  const move = async (from: string, to: string) => {
    await useWorkspace.getState().moveEntry(from, to);
    setCollapsed(previous => new Set([...previous].map(path => within(path, from) ? to + path.slice(from.length) : path)));
    // Reveal the destination, including when a parent folder was collapsed.
    setCollapsed(previous => new Set([...previous].filter(path => !within(to, path))));
  };
  const startRename = (node: FileNode) => {
    if (busy) return;
    useWorkspace.setState({ selected: node.path });
    setMenu(null); setRenaming(node);
  };
  const stopRename = () => { setRenaming(null); explorer.current?.focus(); };
  const destination = (folder: string) => {
    const source = dragSource.current;
    if (!source || busy || renaming || within(folder, source.path) || parentPath(source.path).toLowerCase() === folder.toLowerCase()) return null;
    return folder ? `${folder}/${source.name}` : source.name;
  };
  const dragOver = (event: DragEvent, folder: string) => {
    event.stopPropagation();
    if (destination(folder) === null) { event.dataTransfer.dropEffect = 'none'; setDropTarget(null); return; }
    event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDropTarget(folder);
  };
  const drop = (event: DragEvent, folder: string) => {
    event.preventDefault(); event.stopPropagation();
    const source = dragSource.current;
    const to = destination(folder);
    setDropTarget(null); setDragged(null); dragSource.current = null;
    if (source && to) void move(source.path, to).catch(error => useWorkspace.setState({ error: message(error) }));
  };
  const render = (nodes: FileNode[], depth = 0) => nodes.map(node => {
    const expanded = !collapsed.has(node.path);
    const directory = node.kind === 'directory';
    return <div key={node.path}>
      <div className={`tree-row ${selected === node.path ? 'selected' : ''} ${active === node.path ? 'current' : ''} ${directory && dropTarget === node.path ? 'drop-target' : ''} ${dragged?.path === node.path ? 'is-dragging' : ''}`}
        draggable={!busy && !renaming}
        onDragStart={event => {
          if (busy || renaming) { event.preventDefault(); return; }
          event.stopPropagation(); dragSource.current = node; setDragged(node); setMenu(null);
          useWorkspace.setState({ selected: node.path });
          event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData(dragType, node.path);
        }}
        onDragEnd={() => { dragSource.current = null; setDragged(null); setDropTarget(null); }}
        onDragOver={event => dragOver(event, directory ? node.path : parentPath(node.path))}
        onDrop={event => drop(event, directory ? node.path : parentPath(node.path))}
        onContextMenu={event => { event.preventDefault(); cancelHover(); setMenuByHover(false); useWorkspace.setState({ selected: node.path }); menuAnchor.current = event.currentTarget.querySelector<HTMLElement>('.tree-more') ?? event.currentTarget; setMenu(node.path); }}>
        {renaming?.path === node.path ? <div className="tree-item tree-item-renaming" style={{ paddingLeft: 14 + depth * 16 }}>
          <span className="tree-symbol">{directory ? expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <FileText size={14} className="file-icon" />}</span>
          <RenameInput node={renaming} close={stopRename} move={move} />
        </div> : <>
        <button className="tree-item" disabled={busy} style={{ paddingLeft: 14 + depth * 16 }} title={node.path}
          aria-expanded={directory ? expanded : undefined}
          onClick={() => {
            useWorkspace.setState({ selected: node.path });
            setMenu(null);
            if (directory) setCollapsed(previous => { const next = new Set(previous); if (next.has(node.path)) next.delete(node.path); else next.add(node.path); return next; });
            else void openFile(node.path);
          }}>
          <span className="tree-symbol">{directory ? expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <FileText size={14} className="file-icon" />}</span>
          <span>{node.name}</span>
        </button>
        <button className="tree-more icon-button" aria-label={`Действия: ${node.name}`} disabled={busy}
          aria-haspopup="menu" aria-expanded={menu === node.path}
          onMouseEnter={event => {
            cancelHover();
            if (busy || renaming || dragged || menu === node.path) return;
            const anchor = event.currentTarget;
            hoverTimer.current = setTimeout(() => {
              hoverTimer.current = null;
              if (!anchor.isConnected || useWorkspace.getState().busy) return;
              menuAnchor.current = anchor; setMenuByHover(true); setMenu(node.path);
            }, 500);
          }}
          onMouseLeave={cancelHover} onMouseDown={cancelHover}
          onClick={event => { cancelHover(); useWorkspace.setState({ selected: node.path }); menuAnchor.current = event.currentTarget; setMenu(menu === node.path && !menuByHover ? null : node.path); setMenuByHover(false); }}><MoreHorizontal size={15} /></button>
        </>}
      </div>
      {menu === node.path && menuAnchor.current && <EntryMenu node={node} anchor={menuAnchor.current} busy={busy} close={closeMenu} focusMenu={!menuByHover}
        onAction={(action, target) => { if (action === 'rename') startRename(target); else onAction(action, target); }} />}
      {directory && expanded && node.children && render(node.children, depth + 1)}
    </div>;
  });
  return <section ref={explorer} className="explorer" aria-label="Проводник проекта" tabIndex={-1}
    onKeyDown={event => {
      if (event.key !== 'F2' || busy || renaming || event.target instanceof HTMLInputElement) return;
      const find = (nodes: FileNode[]): FileNode | undefined => {
        for (const node of nodes) { if (node.path === selected) return node; const found = node.children && find(node.children); if (found) return found; }
      };
      const node = find(project?.tree ?? []);
      if (node) { event.preventDefault(); startRename(node); }
    }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null); }}>
    <div className="panel-heading"><span>ПРОВОДНИК</span><span className="panel-tools">
      <button className="icon-button" title="Новая глава" aria-label="Новая глава" disabled={!project || busy} onClick={() => onAction('file')}><FilePlus2 size={15} /></button>
      <button className="icon-button" title="Новая папка" aria-label="Новая папка" disabled={!project || busy} onClick={() => onAction('folder')}><FolderPlus size={15} /></button>
      <button className="icon-button" title="Шаблоны" aria-label="Шаблоны" aria-haspopup="menu" aria-expanded={menu === ':templates'} disabled={!project || busy}
        onClick={event => { cancelHover(); setMenuByHover(false); menuAnchor.current = event.currentTarget; setMenu(menu === ':templates' ? null : ':templates'); }}><LayoutTemplate size={15} /></button>
      <button className="icon-button" title="Обновить дерево" aria-label="Обновить дерево" disabled={!project || busy} onClick={() => void refresh()}><RefreshCw size={14} /></button>
    </span></div>
    {menu === ':templates' && menuAnchor.current && <EntryMenu variant="templates" node={{ name: 'Шаблоны', path: '', kind: 'directory' }} anchor={menuAnchor.current} busy={busy} close={closeMenu}
      onAction={action => onAction(action)} />}
    {project ? <>
      <button className={`project-root ${dropTarget === '' ? 'drop-target' : ''}`} onDragOver={event => dragOver(event, '')} onDrop={event => drop(event, '')}
        onClick={() => { useWorkspace.setState({ selected: '' }); setMenu(null); }} title={project.root}><span>{project.name}</span><span className="local-dot" /></button>
      <div className={`file-tree ${dropTarget === '' ? 'drop-root' : ''}`} onDragOver={event => dragOver(event, '')} onDrop={event => drop(event, '')}>{render(project.tree)}{!project.tree.length && <p className="tree-empty">Папка пока пуста.<br />Создайте первую главу.</p>}</div>
      <div className="explorer-footer"><span className="local-dot" /> Локальная папка <span>Markdown</span></div>
    </> : <div className="explorer-empty"><FolderOpen size={25} strokeWidth={1.3} /><p>Откройте папку книги,<br />чтобы увидеть главы.</p></div>}
  </section>;
}
