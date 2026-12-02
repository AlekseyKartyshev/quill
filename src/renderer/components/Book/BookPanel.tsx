import { useEffect, useState } from 'react';
import { BookImage, Check, ImagePlus, LoaderCircle, Save, Trash2 } from 'lucide-react';
import { bookDirty, message, useWorkspace } from '../../stores/workspace';
import type { BookDetails } from '../../../shared/types';

export function BookPanel() {
  const state = useWorkspace();
  const { project, bookDraft, bookSaving, bookSaveError, busy, updateBook, saveBook, changeCover, renameBook } = state;
  const [name, setName] = useState(project?.name ?? '');
  const [nameError, setNameError] = useState('');
  useEffect(() => { setName(project?.name ?? ''); setNameError(''); }, [project?.root, project?.name]);
  if (!project) return null;
  const details = bookDraft ?? project.book;
  const changed = bookDirty(state);
  const text = (key: 'author' | 'subtitle' | 'series' | 'genre' | 'language', label: string, placeholder?: string) =>
    <label className="book-field"><span>{label}</span><input value={details[key]} maxLength={300} disabled={busy}
      placeholder={placeholder} onChange={event => updateBook({ [key]: event.target.value })} /></label>;
  return <section className="book-panel" aria-label="Сведения о книге">
    <header className="book-panel-header"><div><h1>О книге</h1><p>Обложка и сведения о вашей истории</p></div>
      <div className="book-save"><span role="status">{bookSaving ? <><LoaderCircle className="spinning" size={14} />Сохраняем…</> : bookSaveError ? 'Не удалось сохранить' : changed ? 'Есть изменения' : <><Check size={14} />Сохранено</>}</span>
        <button className="secondary-button" disabled={busy || bookSaving || !changed} onClick={() => void saveBook()}><Save size={14} />Сохранить</button></div>
    </header>
    <div className="book-content">
      <aside className="book-cover-column" aria-label="Обложка книги">
        <div className="book-cover">{project.coverDataUrl ? <img src={project.coverDataUrl} alt={`Обложка книги «${project.name}»`} />
          : <div className="book-cover-placeholder"><BookImage size={36} strokeWidth={1} /><span>Обложка книги</span><small>Добавьте изображение</small></div>}</div>
        <button className="secondary-button book-cover-button" disabled={busy} onClick={() => void changeCover('choose')}><ImagePlus size={15} />{project.coverDataUrl ? 'Заменить обложку' : 'Добавить обложку'}</button>
        {details.cover && <button className="book-cover-remove" disabled={busy} onClick={() => void changeCover('remove')}><Trash2 size={13} />Убрать обложку</button>}
        <p>PNG, JPEG или WebP · до 10 МБ<br />Обложка хранится вместе с книгой.</p>
      </aside>
      <div className="book-fields">
        <section className="book-section" aria-labelledby="book-main-heading"><h2 id="book-main-heading">Основное</h2>
          <form className="book-name-form" onSubmit={async event => {
            event.preventDefault(); setNameError('');
            try { await renameBook(name); } catch (error) { setNameError(message(error)); }
          }}>
            <label className="book-field"><span>Название книги</span><div className="book-name-control"><input aria-label="Название книги" value={name} maxLength={180} disabled={busy}
              onChange={event => { setName(event.target.value); setNameError(''); }} /><button className="secondary-button" disabled={busy || !name.trim() || name === project.name}>Переименовать</button></div></label>
            <p className="book-field-hint">Название совпадает с именем папки. При переименовании изменится и папка книги.</p>
            {nameError && <p className="book-form-error" role="alert">{nameError}</p>}
          </form>
          {text('subtitle', 'Подзаголовок', 'Необязательно')}
          {text('author', 'Автор', 'Имя или псевдоним')}
          <label className="book-field"><span>Аннотация</span><textarea rows={7} maxLength={20000} value={details.annotation} disabled={busy}
            placeholder="О чём эта книга?" onChange={event => updateBook({ annotation: event.target.value })} /></label>
        </section>
        <section className="book-section" aria-labelledby="book-series-heading"><h2 id="book-series-heading">Серия</h2>
          <div className="book-field-grid">{text('series', 'Название серии', 'Если книга входит в серию')}
            <label className="book-field"><span>Номер в серии</span><input type="number" min={1} max={9999} step={1} value={details.seriesNumber ?? ''} disabled={busy}
              onChange={event => updateBook({ seriesNumber: event.target.value === '' ? null : event.target.valueAsNumber })} placeholder="—" /></label></div>
        </section>
        <section className="book-section" aria-labelledby="book-extra-heading"><h2 id="book-extra-heading">Дополнительно</h2>
          <div className="book-field-grid">{text('genre', 'Жанр', 'Например, фантастика')}{text('language', 'Язык')}</div>
          <label className="book-field"><span>Стадия работы</span><select value={details.status} disabled={busy} onChange={event => updateBook({ status: event.target.value as BookDetails['status'] })}>
            <option value="idea">Идея</option><option value="draft">Черновик</option><option value="revision">Редактура</option><option value="finished">Завершена</option>
          </select></label>
        </section>
        <p className="book-bottom-note">Сведения сохраняются автоматически и переносятся вместе с папкой книги.</p>
      </div>
    </div>
  </section>;
}
