import { Check, Circle, HardDrive, LoaderCircle } from 'lucide-react';
import { bookDirty, dirty, useWorkspace } from '../../stores/workspace';

export function StatusBar() {
  const state = useWorkspace();
  const { project, tabs, active, autosave, busy } = state;
  const tab = !state.bookVisible ? tabs.find(item => item.path === active) : undefined;
  const words = tab?.content.match(/[\p{L}\p{N}]+(?:[’'−-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  const characters = tab ? Array.from(tab.content).length : 0;
  const saving = tabs.some(item => item.saving) || state.bookSaving;
  const unsaved = tabs.some(dirty) || bookDirty(state);
  return <footer className="status-bar">
    <span><HardDrive size={12} />{project ? 'Локальный проект' : 'Всё начинается с истории'}</span>
    <span className="save-status" role="status">{saving || busy ? <><LoaderCircle size={12} className="spinning" />{saving ? 'Сохранение…' : 'Подождите…'}</> : unsaved ? <><Circle size={9} /> Есть изменения</> : project ? <><Check size={13} /> Сохранено</> : null}</span>
    <span className="status-spacer" />
    {tab && <><span>{words.toLocaleString('ru')} слов</span><span>{characters.toLocaleString('ru')} символов</span><span className="status-separator" /></>}
    <span title="Через 1,2 секунды после ввода">Автосохранение {autosave ? 'вкл.' : 'выкл.'}</span><span>UTF-8</span><span>Markdown</span>
  </footer>;
}
