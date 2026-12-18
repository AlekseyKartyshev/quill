import { Check, Circle, HardDrive, LoaderCircle } from 'lucide-react';
import { bookDirty, dirty, useWorkspace } from '../../stores/workspace';

const counts = new Intl.NumberFormat('ru');
const plurals = new Intl.PluralRules('ru');
const wordForms = { one: 'слово', few: 'слова', many: 'слов' };
const characterForms = { one: 'символ', few: 'символа', many: 'символов' };

function countLabel(value: number, forms: typeof wordForms) {
  const form = plurals.select(value);
  return `${counts.format(value)} ${form === 'one' || form === 'few' ? forms[form] : forms.many}`;
}

export function StatusBar() {
  const state = useWorkspace();
  const { project, tabs, active, autosave, busy } = state;
  const tab = !state.bookVisible ? tabs.find(item => item.path === active) : undefined;
  const words = tab?.content.match(/[\p{L}\p{N}]+(?:[’'−-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  const characters = tab ? Array.from(tab.content).length : 0;
  const saving = tabs.some(item => item.saving) || state.bookSaving;
  const unsaved = tabs.some(dirty) || bookDirty(state);
  return <footer className="status-bar">
    {project && <span className="status-local"><HardDrive size={14} />Локальный проект</span>}
    <span className="save-status" role="status">{saving || busy ? <><LoaderCircle size={12} className="spinning" />{saving ? 'Сохранение…' : 'Подождите…'}</> : unsaved ? <><Circle size={9} /> Есть изменения</> : project ? <><Check size={13} /> Сохранено</> : null}</span>
    <span className="status-spacer" />
    {tab && <><span>{countLabel(words, wordForms)}</span><span>{countLabel(characters, characterForms)}</span><span className="status-separator" /></>}
    {project && <span className="status-autosave" title="Через 1,2 секунды после ввода">Автосохранение {autosave ? 'вкл.' : 'выкл.'}</span>}
    {tab && <><span className="status-encoding">UTF-8</span><span>Markdown</span></>}
  </footer>;
}
