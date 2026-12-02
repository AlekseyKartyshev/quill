interface StartupOptions {
  reload(): void;
  isDirty(): boolean;
  onFailure(): void;
  timeoutMs?: number;
}

// A stalled initial module load must not leave an empty window indefinitely.
// The guard stops permanently as soon as React reports its first commit.
export function watchStartup({ reload, isDirty, onFailure, timeoutMs = 4000 }: StartupOptions) {
  let stopped = false;
  let retried = false;
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => { stopped = true; clearTimeout(timer); };
  const check = () => {
    if (stopped) return;
    if (isDirty()) { stop(); return; }
    if (retried) { stop(); onFailure(); return; }
    retried = true;
    reload();
    if (!stopped) timer = setTimeout(check, timeoutMs);
  };
  timer = setTimeout(check, timeoutMs);
  return { ready: stop, dispose: stop };
}
