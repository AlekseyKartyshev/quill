import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { watchStartup } from '../src/main/startup';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function fixture() {
  const reload = vi.fn();
  const onFailure = vi.fn();
  const isDirty = vi.fn(() => false);
  return { reload, onFailure, isDirty, guard: watchStartup({ reload, onFailure, isDirty }) };
}

it('retries a stalled first load exactly once, then reports a failure', () => {
  const { reload, onFailure } = fixture();
  vi.advanceTimersByTime(4000);
  expect(reload).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(20000);
  expect(reload).toHaveBeenCalledOnce();
  expect(onFailure).toHaveBeenCalledOnce();
});

it('does not reload an interface that already mounted', () => {
  const { guard, reload, onFailure } = fixture();
  guard.ready();
  vi.advanceTimersByTime(20000);
  expect(reload).not.toHaveBeenCalled();
  expect(onFailure).not.toHaveBeenCalled();
});

it('cancels the second timer when the retried page becomes ready', () => {
  const { guard, reload, onFailure } = fixture();
  vi.advanceTimersByTime(4000);
  guard.ready();
  vi.advanceTimersByTime(20000);
  expect(reload).toHaveBeenCalledOnce();
  expect(onFailure).not.toHaveBeenCalled();
});

it('does not reload a document with unsaved changes', () => {
  const { isDirty, reload } = fixture();
  isDirty.mockReturnValue(true);
  vi.advanceTimersByTime(20000);
  expect(reload).not.toHaveBeenCalled();
});

it('does not run after the window was closed', () => {
  const { guard, reload, onFailure } = fixture();
  guard.dispose();
  vi.advanceTimersByTime(20000);
  expect(reload).not.toHaveBeenCalled();
  expect(onFailure).not.toHaveBeenCalled();
});
