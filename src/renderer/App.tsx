import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Plus, Save, X, AlertCircle } from 'lucide-react';
import { Logo } from './components/Logo';
import { AppMenu } from './components/AppMenu';
import { BookPanel } from './components/Book/BookPanel';
import type { AppCommand, FileNode } from '../shared/types';
import { isTemplateId } from '../shared/templates';
import { message, useWorkspace } from './stores/workspace';
import { Sidebar } from './components/Sidebar/Sidebar';
import { Tabs } from './components/Tabs/Tabs';
import { Editor } from './components/Editor/Editor';
import { StatusBar } from './components/StatusBar/StatusBar';
import { Welcome } from './components/Welcome';
import { EntryDialog, type EntryDialogData } from './components/EntryDialog';
import type { EntryAction } from './components/Explorer/Explorer';
import { useWorkspaceLifecycle } from './hooks/useWorkspaceLifecycle';

function Workspace() {
  const state = useWorkspace();
  const [dialog, setDialog] = useState<EntryDialogData | null>(null);
  useEffect(() => { void useWorkspace.getState().initialize(); }, []);
  const entryAction = useCallback((action: EntryAction, node?: FileNode) => {
    const current = useWorkspace.getState();
    if (current.busy || !current.project) return;
    if (action.startsWith('edit-') && isTemplateId(action.slice(5))) {
      void current.openTemplate(action.slice(5) as 'character' | 'location' | 'world').catch(error => useWorkspace.setState({ error: message(error) }));
      return;
    }
    if (action === 'delete' && node) { void current.trashEntry(node.path).catch(error => useWorkspace.setState({ error: message(error) })); return; }
    if ((action === 'rename' || action === 'move') && node) {
      const parent = node.path.includes('/') ? node.path.slice(0, node.path.lastIndexOf('/')) : '';
      setDialog({
        title: action === 'rename' ? 'Переименовать' : 'Переместить',
        label: action === 'rename' ? 'Новое имя' : 'Новый путь от папки книги',
        initial: action === 'rename' ? node.name : node.path,
        hint: action === 'rename' ? 'Имя должно быть уникальным в текущей папке.' : 'Например: Рукопись/Часть 2/Глава 1.md. Папка назначения должна существовать.',
        submit: value => {
          if (action === 'rename' && /[\\/]/.test(value)) return Promise.reject(new Error('Введите имя без разделителей папок.'));
          return useWorkspace.getState().moveEntry(node.path, action === 'rename' ? (parent ? `${parent}/${value}` : value) : value);
        },
      });
      return;
    }
    const find = (nodes: FileNode[], path: string): FileNode | undefined => {
      for (const item of nodes) { if (item.path === path) return item; const match = item.children && find(item.children, path); if (match) return match; }
    };
    const selected = node ?? find(current.project.tree, current.selected);
    const parent = selected?.kind === 'directory' ? selected.path : selected?.path.includes('/') ? selected.path.slice(0, selected.path.lastIndexOf('/')) : '';
    const kind = action === 'folder' ? 'directory' : 'file';
    void current.createEntry(parent, kind, isTemplateId(action) ? action : undefined).catch(error => useWorkspace.setState({ error: message(error) }));
  }, []);
  const command = useCallback((value: AppCommand) => {
    const current = useWorkspace.getState();
    if (current.busy || dialog) return;
    switch (value) {
      case 'new-project': void current.openProject(true); break;
      case 'open-project': void current.openProject(false); break;
      case 'close-project': void current.closeProject(); break;
      case 'new-file': entryAction('file'); break;
      case 'save': if (current.bookVisible) void current.saveBook(); else if (current.active) void current.save(current.active); break;
      case 'save-all': void current.saveAll(); break;
      case 'close-tab': if (current.bookVisible) useWorkspace.setState({ bookVisible: false }); else if (current.active) void current.closeTab(current.active); break;
      case 'toggle-sidebar': useWorkspace.setState({ sidebarVisible: !current.sidebarVisible }); break;
      case 'save-and-close':
        useWorkspace.setState({ busy: true });
        void current.saveAll().then(saved => { if (saved) window.quill.closeWindow(); }).finally(() => useWorkspace.setState({ busy: false }));
        break;
    }
  }, [dialog, entryAction]);
  useWorkspaceLifecycle(command);
  return <div className="app">
    <header className="topbar"><div className="topbar-brand" aria-label="Quill"><Logo size={21} /></div>
      <AppMenu onCommand={command} />
      <div className="topbar-location">{state.project?.name ?? 'Новая история'}</div>
      <div className="topbar-actions"><button className="icon-button" title="Создать книгу" aria-label="Создать книгу" disabled={state.busy} onClick={() => command('new-project')}><Plus size={16} /></button><button className="icon-button" title="Открыть папку (Ctrl+O)" aria-label="Открыть папку" disabled={state.busy} onClick={() => command('open-project')}><FolderOpen size={16} /></button><button className="icon-button" title="Сохранить всё (Ctrl+Shift+S)" aria-label="Сохранить всё" disabled={state.busy || (!state.tabs.length && !state.project)} onClick={() => command('save-all')}><Save size={15} /></button></div>
    </header>
    {state.error && <div className="error-banner" role="alert"><AlertCircle size={16} /><span>{state.error}</span><button className="icon-button" aria-label="Закрыть уведомление" onClick={() => useWorkspace.setState({ error: null })}><X size={16} /></button></div>}
    <div className="workspace"><Sidebar onAction={entryAction} /><main className="main-area"><Tabs />
      {state.bookVisible && state.project && <BookPanel />}
      {!state.ready ? <div className="loading-screen">Открываем ваше пространство…</div> : state.tabs.length ? state.tabs.map(tab => <Editor key={tab.path} tab={tab} active={!state.bookVisible && state.active === tab.path} />) : !state.bookVisible && <Welcome onNewFile={() => entryAction('file')} />}
    </main></div><StatusBar />
    {dialog && <EntryDialog data={dialog} close={() => setDialog(null)} />}
  </div>;
}

export default function App() {
  useEffect(() => { window.quill?.rendererReady(); }, []);
  if (!window.quill) return <div className="bridge-missing"><h1>Quill</h1><p>Запустите десктопное приложение командой <code>npm start</code>.</p><p>Для доступа к папкам нужен Electron.</p></div>;
  return <Workspace />;
}
