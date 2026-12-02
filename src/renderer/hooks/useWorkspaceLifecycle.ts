import { useEffect } from 'react';
import { bookDirty, dirty, message, useWorkspace } from '../stores/workspace';
import type { AppCommand } from '../../shared/types';

export function useWorkspaceLifecycle(onCommand: (command: AppCommand) => void): void {
  useEffect(() => window.quill.onCommand(onCommand), [onCommand]);
  const tabs = useWorkspace(state => state.tabs);
  const autosave = useWorkspace(state => state.autosave);
  const busy = useWorkspace(state => state.busy);
  const bookDraft = useWorkspace(state => state.bookDraft);
  const bookSaveError = useWorkspace(state => state.bookSaveError);
  useEffect(() => {
    if (busy || bookSaveError || !bookDraft) return;
    const timer = setTimeout(() => { void useWorkspace.getState().saveBook(); }, 600);
    return () => clearTimeout(timer);
  }, [bookDraft, busy, bookSaveError]);
  useEffect(() => {
    if (!autosave || busy) return;
    const timer = setTimeout(() => {
      for (const tab of tabs) if (dirty(tab) && !tab.saving && !tab.saveError) void useWorkspace.getState().save(tab.path);
    }, 1200);
    return () => clearTimeout(timer);
  }, [tabs, autosave, busy]);
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      const state = useWorkspace.getState();
      if (state.tabs.some(dirty) || bookDirty(state)) { event.preventDefault(); event.returnValue = ''; }
    };
    const rejection = (event: PromiseRejectionEvent) => {
      event.preventDefault();
      useWorkspace.setState({ error: message(event.reason) });
    };
    window.addEventListener('beforeunload', handler);
    window.addEventListener('unhandledrejection', rejection);
    return () => { window.removeEventListener('beforeunload', handler); window.removeEventListener('unhandledrejection', rejection); };
  }, []);
}
