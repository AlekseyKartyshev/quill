import { FileText, LayoutTemplate, NotebookPen, X } from 'lucide-react';
import { templateNames } from '../../../shared/templates';
import { bookDirty, dirty, useWorkspace } from '../../stores/workspace';

export function Tabs() {
  const state = useWorkspace();
  const { tabs, active, busy, closeTab, bookVisible } = state;
  return <div className="tabs" role="tablist" aria-label="Открытые документы">
    {bookVisible && <div className="tab active"><button role="tab" aria-selected="true"><NotebookPen size={14} /><span>О книге</span>{bookDirty(state) && <span className="dirty-dot" aria-label="Данные книги не сохранены" />}</button>
      <button className="tab-close" aria-label="Закрыть сведения о книге" onClick={() => useWorkspace.setState({ bookVisible: false })}><X size={13} /></button></div>}
    {tabs.map(tab => <div key={tab.path} className={`tab ${!bookVisible && active === tab.path ? 'active' : ''}`}>
      <button role="tab" aria-selected={!bookVisible && active === tab.path} disabled={busy} title={tab.path}
        onClick={() => useWorkspace.setState({ active: tab.path, selected: tab.path, bookVisible: false })}>
        {tab.templateId ? <LayoutTemplate size={14} /> : <FileText size={14} />}<span>{tab.templateId ? `Шаблон: ${templateNames[tab.templateId]}` : tab.path.split('/').at(-1)}</span>
        {dirty(tab) && <span className="dirty-dot" aria-label="Не сохранён" />}
      </button>
      <button className="tab-close" aria-label={`Закрыть ${tab.path}`} disabled={busy} onClick={() => void closeTab(tab.path)}><X size={13} /></button>
    </div>)}
    {!tabs.length && !bookVisible && <div className="tab-placeholder">Ваше пространство для письма</div>}
  </div>;
}
