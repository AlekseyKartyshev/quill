import { useEffect, useRef, useState } from 'react';
import { AlignLeft, AlignCenter, AlignRight, Bold, Italic, SlidersHorizontal, X } from 'lucide-react';
import { editorLimits, defaultEditorPreferences } from '../../../shared/editorPreferences';
import { useWorkspace } from '../../stores/workspace';

type NumericSetting = keyof typeof editorLimits;

function NumberSetting({ name, label, unit, value, disabled, onChange }: {
  name: NumericSetting; label: string; unit: string; value: number; disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const limits = editorLimits[name];
  return <label className={`setting-row ${disabled ? 'setting-disabled' : ''}`}>
    <span>{label}</span>
    <span className="setting-number"><input type="number" aria-label={label} {...limits} value={draft} disabled={disabled}
      onChange={event => {
        setDraft(event.target.value);
        const n = event.target.valueAsNumber;
        if (Number.isFinite(n) && n >= limits.min && n <= limits.max) onChange(n);
      }}
      onBlur={() => {
        const n = draft.trim() ? Number(draft) : NaN;
        const next = Number.isFinite(n) ? Math.max(limits.min, Math.min(limits.max, n)) : value;
        setDraft(String(next));
        if (next !== value) onChange(next);
      }}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      <span>{unit}</span>
    </span>
  </label>;
}

export function EditorSettings({ close }: { close: () => void }) {
  const preferences = useWorkspace(state => state.editorPreferences);
  const project = useWorkspace(state => state.project);
  const update = useWorkspace(state => state.setEditorPreferences);
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = panel.current!;
    dialog.showModal();
    return () => { dialog.close(); previous?.focus(); };
  }, [close]);
  const numeric = (name: NumericSetting, label: string, unit: string, disabled = false) =>
    <NumberSetting name={name} label={label} unit={unit} value={preferences[name]} disabled={disabled}
      onChange={value => void update({ [name]: value })} />;
  return <dialog ref={panel} id="editor-settings" className="settings-dialog" aria-labelledby="settings-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } }}>
    <div className="settings-header"><h2 id="settings-title">Настройки</h2>
      <button className="icon-button" aria-label="Закрыть настройки" onClick={close}><X size={16} /></button></div>
    <div className="settings-layout">
      <nav className="settings-tabs" role="tablist" aria-label="Разделы настроек" aria-orientation="vertical">
        <button id="editor-settings-tab" role="tab" aria-selected="true" aria-controls="editor-settings-panel"><SlidersHorizontal size={16} />Редактор</button>
      </nav>
      <div id="editor-settings-panel" className="settings-content" role="tabpanel" aria-labelledby="editor-settings-tab">
    <h3 className="settings-section-title">Текст и абзацы</h3>
    <p>{project ? `Оформление всех глав книги «${project.name}». Изменения применяются сразу.` : 'Оформление редактора без открытой книги. Изменения применяются сразу.'}</p>
    <div className="settings-fields">
      {numeric('paragraphSpacing', 'Интервал между абзацами', 'px')}
      {numeric('lineHeight', 'Межстрочный интервал', '×')}
      {numeric('letterSpacing', 'Интервал между символами', 'px')}
    </div>
    <div className="settings-indent">
      <label className="setting-row"><span>Красная строка<small>Отступ первой строки абзаца</small></span>
        <input type="checkbox" checked={preferences.firstLineIndent} onChange={event => void update({ firstLineIndent: event.target.checked })} /></label>
      {numeric('indentSize', 'Размер отступа', 'px', !preferences.firstLineIndent)}
    </div>
    <p>Межстрочный интервал задаётся множителем размера шрифта.</p>
    <section className="settings-section" aria-labelledby="file-title-settings">
      <h3 id="file-title-settings" className="settings-section-title">Название файла</h3>
      <label className="setting-row"><span>Показывать название над текстом<small>Без расширения файла</small></span>
        <input type="checkbox" checked={preferences.showFileTitle} onChange={event => void update({ showFileTitle: event.target.checked })} /></label>
      <fieldset className="settings-title-fields" disabled={!preferences.showFileTitle}>
        <legend className="sr-only">Оформление названия файла</legend>
        {numeric('titleSize', 'Размер названия', 'px', !preferences.showFileTitle)}
        <div className="setting-row"><span>Начертание</span><div className="settings-segmented" role="group" aria-label="Начертание названия">
          <button aria-label="Жирное название" aria-pressed={preferences.titleBold} onClick={() => void update({ titleBold: !preferences.titleBold })}><Bold size={16} /></button>
          <button aria-label="Курсивное название" aria-pressed={preferences.titleItalic} onClick={() => void update({ titleItalic: !preferences.titleItalic })}><Italic size={16} /></button>
        </div></div>
        <div className="setting-row"><span>Выравнивание по странице</span><div className="settings-segmented" role="group" aria-label="Выравнивание названия">
          {([{ value: 'left', label: 'По левому краю', icon: AlignLeft }, { value: 'center', label: 'По центру', icon: AlignCenter }, { value: 'right', label: 'По правому краю', icon: AlignRight }] as const).map(({ value, label, icon: Icon }) =>
            <button key={value} aria-label={label} aria-pressed={preferences.titleAlignment === value} onClick={() => void update({ titleAlignment: value })}><Icon size={16} /></button>)}
        </div></div>
      </fieldset>
    </section>
    <section className="settings-section" aria-labelledby="writing-settings">
      <h3 id="writing-settings" className="settings-section-title">Во время письма</h3>
      <label className="setting-row"><span>Следовать за строкой при вводе<small>Строка чуть выше центра редактора</small></span>
        <input type="checkbox" checked={preferences.typewriterMode} onChange={event => void update({ typewriterMode: event.target.checked })} /></label>
      <p>В режиме «Текст» прокрутка следует за курсором только при письме. При выделении, чтении и перемещении курсора поведение обычное.</p>
    </section>
    </div></div>
    <footer className="settings-footer"><span>{project ? 'Сохраняется в .quill/settings.json этой книги' : 'Настройки сохраняются автоматически'}</span>
    <button className="secondary-button settings-reset" onClick={() => void update(defaultEditorPreferences)}>Вернуть по умолчанию</button>
    </footer>
  </dialog>;
}
