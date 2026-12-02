import { useEffect, type RefObject } from 'react';
import type { Editor } from '@tiptap/core';

export function centerCaret(container: HTMLElement, caret: { top: number; bottom: number }): void {
  const bounds = container.getBoundingClientRect();
  const delta = (caret.top + caret.bottom) / 2 - (bounds.top + container.clientHeight * 0.4);
  if (Math.abs(delta) > 1) container.scrollTop += delta;
}

export function useTypewriter(editor: Editor | null, scroll: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useEffect(() => {
    if (!editor || !enabled || !scroll.current) return;
    const container = scroll.current;
    let frame = 0;
    let composingInput = false;
    const cancel = () => { cancelAnimationFrame(frame); };
    const center = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (editor.isDestroyed || !editor.isFocused || !editor.state.selection.empty || !container.clientHeight || editor.view.composing) return;
        centerCaret(container, editor.view.coordsAtPos(editor.state.selection.head));
      });
    };
    const resize = () => {
      // Enough space to center even the first and last lines of a chapter.
      container.style.setProperty('--typewriter-padding', `${container.clientHeight / 2}px`);
    };
    const input = (event: Event) => {
      const { inputType, isComposing } = event as InputEvent;
      // Follow actual writing, not formatting, paste, undo, focus or navigation.
      if (!/^(insertText|insertCompositionText|insertFromComposition|insertParagraph|insertLineBreak|deleteContentBackward|deleteContentForward)$/.test(inputType)) return;
      if (isComposing || editor.view.composing) { composingInput = true; return; }
      composingInput = false;
      center();
    };
    const compositionEnd = () => {
      if (composingInput) { composingInput = false; center(); }
    };
    const selection = () => { if (!editor.state.selection.empty) cancel(); };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    editor.on('selectionUpdate', selection);
    container.addEventListener('input', input);
    container.addEventListener('compositionend', compositionEnd);
    container.addEventListener('pointerdown', cancel);
    container.addEventListener('keydown', cancel);
    container.addEventListener('wheel', cancel, { passive: true });
    resize();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      editor.off('selectionUpdate', selection);
      container.removeEventListener('input', input);
      container.removeEventListener('compositionend', compositionEnd);
      container.removeEventListener('pointerdown', cancel);
      container.removeEventListener('keydown', cancel);
      container.removeEventListener('wheel', cancel);
      container.style.removeProperty('--typewriter-padding');
    };
  }, [editor, scroll, enabled]);
}
