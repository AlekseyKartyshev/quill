import { ArrowUpRight, BookOpen, FolderOpen, Plus } from 'lucide-react';
import { useWorkspace } from '../stores/workspace';

export function Welcome({ onNewFile }: { onNewFile: () => void }) {
  const { project, busy, openProject } = useWorkspace();
  return <div className="welcome-scroll"><div className="welcome">
    <div className="welcome-eyebrow"><span className="eyebrow-line" /> ПРОСТРАНСТВО ДЛЯ ВАШЕЙ КНИГИ</div>
    <div className="welcome-brand"><h1>Quill<span>.</span></h1></div>
    <h2>{project ? 'Время для новой главы.' : 'Большие истории\nначинаются с первого слова.'}</h2>
    <p className="welcome-description">{project ? `«${project.name}» уже здесь. Выберите главу в проводнике или создайте новую.` : 'Только вы, ваши мысли и чистая страница.\nСоберите главы в книгу — в своём темпе.'}</p>
    <div className="welcome-actions">
      <button className="welcome-action primary" disabled={busy} onClick={() => project ? onNewFile() : void openProject(true)}><Plus size={20} /><span>{project ? 'Создать главу' : 'Создать книгу'}<small>{project ? 'Новый файл Markdown' : 'Начать новую историю'}</small></span><ArrowUpRight size={18} /></button>
      <button className="welcome-action" disabled={busy} onClick={() => void openProject(false)}><FolderOpen size={20} /><span>Открыть папку<small>Продолжить начатое</small></span><ArrowUpRight size={18} /></button>
    </div>
    <div className="welcome-divider" />
    <div className="welcome-bottom"><div><BookOpen size={17} strokeWidth={1.4} /><span>Ваши слова остаются вашими.<small>Обычные файлы. Локальное хранение.</small></span></div><span className="welcome-version">MVP / 0.1.0</span></div>
    <div className="shortcut-hints"><span>Открыть папку <kbd>Ctrl O</kbd></span><span>Сохранить <kbd>Ctrl S</kbd></span><span>Новая глава <kbd>Ctrl N</kbd></span></div>
  </div></div>;
}
