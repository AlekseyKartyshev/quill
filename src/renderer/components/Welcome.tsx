import { FolderOpen, Plus } from 'lucide-react';
import { useWorkspace } from '../stores/workspace';
import { Logo } from './Logo';

export function Welcome({ onNewFile }: { onNewFile: () => void }) {
  const { project, busy, openProject } = useWorkspace();
  return <div className="welcome-scroll"><div className="welcome">
    <div className="welcome-copy">
      <h1>{project ? 'Рукопись' : 'Книги в Quill'}</h1>
      <p>{project ? 'Выберите главу в проводнике или создайте новую.' : 'Создайте книгу или откройте папку с рукописью.'}</p>
      <div className="welcome-actions">
        <button className="primary-button" disabled={busy} onClick={() => project ? onNewFile() : void openProject(true)}>
          <Plus size={16} />{project ? 'Создать главу' : 'Создать книгу'}
        </button>
        <button className="secondary-button" disabled={busy} onClick={() => void openProject(false)}><FolderOpen size={16} />Открыть папку</button>
      </div>
      <div className="shortcut-hints"><span>Открыть папку <kbd>Ctrl O</kbd></span><span>{project ? 'Новая глава' : 'Новая книга'} <kbd>{project ? 'Ctrl N' : 'Ctrl ⇧ N'}</kbd></span></div>
    </div>
    <div className="welcome-folio" aria-hidden="true">
      {project?.coverDataUrl ? <img className="welcome-cover" src={project.coverDataUrl} alt="" /> : <div className="folio-page">
        <Logo size={24} />
        <div className="folio-title">{project?.name ?? 'Рукопись'}</div>
        {project?.book.author && <p>{project.book.author}</p>}
      </div>}
    </div>
  </div></div>;
}
