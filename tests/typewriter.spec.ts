import { expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Editor } from '@tiptap/core';
import { centerCaret, useTypewriter } from '../src/renderer/components/Editor/useTypewriter';

it('удерживает строку на 40% высоты области редактора', () => {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientHeight', { value: 600 });
  container.getBoundingClientRect = () => ({ top: 160 }) as DOMRect;
  container.scrollTop = 300;
  centerCaret(container, { top: 600, bottom: 620 });
  expect(container.scrollTop).toBe(510);
  centerCaret(container, { top: 250, bottom: 270 });
  expect(container.scrollTop).toBe(370);
});

it('не меняет прокрутку, когда строка уже на нужной высоте', () => {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientHeight', { value: 600 });
  container.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
  container.scrollTop = 200;
  centerCaret(container, { top: 330, bottom: 350 });
  expect(container.scrollTop).toBe(200);
});

it('следует только за вводом, пропускает выделение, навигацию и форматирование', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  let nextFrame = 0;
  const frames = new Map<number, FrameRequestCallback>();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const flush = () => { for (const [id, callback] of [...frames]) { frames.delete(id); callback(0); } };
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientHeight', { value: 600 });
  container.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
  const selection = { head: 5, empty: true };
  const handlers = new Map<string, () => void>();
  const editor = {
    isDestroyed: false, isFocused: true, state: { selection },
    view: { composing: false, coordsAtPos: vi.fn(() => ({ top: 500, bottom: 520 })) },
    on: (name: string, handler: () => void) => handlers.set(name, handler),
    off: (name: string) => handlers.delete(name),
  };
  const ref = { current: container };
  const host = document.createElement('div');
  const root = createRoot(host);
  function Probe() { useTypewriter(editor as unknown as Editor, ref, true); return null; }
  try {
    await act(async () => root.render(createElement(Probe)));
    flush(); expect(container.scrollTop).toBe(0);
    handlers.get('selectionUpdate')?.(); flush(); expect(container.scrollTop).toBe(0);
    expect(handlers.has('focus')).toBe(false);
    expect(handlers.has('update')).toBe(false);
    const input = (inputType: string) => container.dispatchEvent(new InputEvent('input', { inputType }));
    input('insertFromPaste'); flush(); expect(container.scrollTop).toBe(0);
    selection.empty = false;
    input('insertText'); flush(); expect(container.scrollTop).toBe(0);
    selection.empty = true;
    input('insertText'); flush(); expect(container.scrollTop).toBe(170);
    container.scrollTop = 0;
    input('insertText');
    container.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    flush(); expect(container.scrollTop).toBe(0);
    input('insertText');
    selection.empty = false; handlers.get('selectionUpdate')?.();
    flush(); expect(container.scrollTop).toBe(0);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
