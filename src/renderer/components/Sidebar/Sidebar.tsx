import { BookOpen, NotebookPen, PanelLeftClose, Settings2 } from 'lucide-react';
import { useWorkspace, unwrap } from '../../stores/workspace';
import { Explorer, type EntryAction } from '../Explorer/Explorer';
import type { FileNode } from '../../../shared/types';
import { useCallback, useState } from 'react';
import { EditorSettings } from '../Editor/EditorSettings';

export function Sidebar({ onAction }: { onAction: (action: EntryAction, node?: FileNode) => void }) {
  const { project, bookVisible, sidebarVisible, sidebarWidth, setSidebarWidth } = useWorkspace();
  const [settingsVisible, setSettingsVisible] = useState(false);
  const closeSettings = useCallback(() => setSettingsVisible(false), []);
  return <>
    <nav className="activity-bar" aria-label="Разделы">
      <button className={`activity-item activity-book ${bookVisible ? 'active' : ''}`} title="О книге" aria-label="О книге" aria-pressed={bookVisible} disabled={!project}
        onClick={() => useWorkspace.setState({ bookVisible: !bookVisible })}><NotebookPen size={22} strokeWidth={1.5} /></button>
      <button className={`activity-item ${sidebarVisible ? 'active' : ''}`} title="Проводник (Ctrl+Shift+E)" aria-label="Показать или скрыть проводник" onClick={() => useWorkspace.setState({ sidebarVisible: !sidebarVisible })}><BookOpen size={22} strokeWidth={1.5} /></button>
      <div className="activity-spacer" />
      <button className={`activity-item ${settingsVisible ? 'active' : ''}`} title="Настройки" aria-label="Настройки" aria-controls="editor-settings" aria-expanded={settingsVisible} onClick={() => setSettingsVisible(!settingsVisible)}><Settings2 size={21} strokeWidth={1.5} /></button>
    </nav>
    {sidebarVisible && <aside className="sidebar" style={{ width: sidebarWidth }}>
      <Explorer onAction={onAction} />
      <div className="sidebar-note"><span>Одна глава за другой.</span><button className="icon-button" title="Скрыть панель" aria-label="Скрыть панель" onClick={() => useWorkspace.setState({ sidebarVisible: false })}><PanelLeftClose size={14} /></button></div>
      <div className="sidebar-resizer" role="separator" aria-label="Ширина проводника" aria-orientation="vertical" tabIndex={0}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            setSidebarWidth(sidebarWidth + (event.key === 'ArrowRight' ? 16 : -16));
            void window.quill.preferences({ projectRoot: useWorkspace.getState().project?.root ?? null, sidebarWidth: useWorkspace.getState().sidebarWidth }).then(unwrap);
          }
        }}
        onPointerDown={event => {
          const target = event.currentTarget;
          target.setPointerCapture(event.pointerId);
          const start = event.clientX;
          const width = sidebarWidth;
          const move = (moveEvent: PointerEvent) => setSidebarWidth(width + moveEvent.clientX - start);
          const end = () => {
            target.removeEventListener('pointermove', move);
            target.removeEventListener('pointerup', end);
            target.removeEventListener('pointercancel', end);
            void window.quill.preferences({ projectRoot: useWorkspace.getState().project?.root ?? null, sidebarWidth: useWorkspace.getState().sidebarWidth }).then(unwrap);
          };
          target.addEventListener('pointermove', move);
          target.addEventListener('pointerup', end);
          target.addEventListener('pointercancel', end);
        }} />
    </aside>}
    {settingsVisible && <EditorSettings close={closeSettings} />}
  </>;
}
