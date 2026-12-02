import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface EntryDialogData { title: string; label: string; initial: string; hint: string; submit: (value: string) => Promise<void> }
export function EntryDialog({ data, close }: { data: EntryDialogData; close: () => void }) {
  const [value, setValue] = useState(data.initial);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    input.current?.focus();
    const end = data.initial.lastIndexOf('.');
    input.current?.setSelectionRange(0, end > 0 && !data.initial.includes('/') ? end : data.initial.length);
    return () => element.close();
  }, [data]);
  return <dialog ref={dialog} className="entry-dialog" onCancel={event => { event.preventDefault(); if (!pending) close(); }}>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!value.trim() || pending) return;
      setPending(true); setError('');
      try { await data.submit(value.trim()); close(); }
      catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
      finally { setPending(false); }
    }}>
      <div className="dialog-title"><h2>{data.title}</h2><button type="button" className="icon-button" aria-label="Закрыть диалог" disabled={pending} onClick={close}><X size={18} /></button></div>
      <label htmlFor="entry-name">{data.label}</label>
      <input id="entry-name" ref={input} value={value} disabled={pending} onChange={event => setValue(event.target.value)} autoComplete="off" />
      <p className="dialog-hint">{data.hint}</p>
      {error && <p className="dialog-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="secondary-button" disabled={pending} onClick={close}>Отмена</button><button type="submit" className="primary-button" disabled={pending || !value.trim()}>{pending ? 'Подождите…' : 'Готово'}</button></div>
    </form>
  </dialog>;
}
