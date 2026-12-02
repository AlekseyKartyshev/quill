export function fieldInfo(label: string, locked = false): string {
  // Backtick fences forbid literal backticks in their info string.
  return `field label=${JSON.stringify(label).replace(/`/g, '\\u0060')} locked=${locked}`;
}

export function parseFieldInfo(info: string): { label: string; locked: boolean } | null {
  if (!/^field(?:\s|$)/.test(info)) return null;
  const match = /(?:^|\s)label\s*=\s*("(?:\\.|[^"\\])*"|'[^']*'|[^\s]+)/.exec(info);
  let label = '';
  if (match) {
    try { label = match[1].startsWith('"') ? JSON.parse(match[1]) : match[1].replace(/^'|'$/g, ''); }
    catch { label = ''; }
  }
  return { label: label.replace(/[\r\n]/g, ' ').slice(0, 500), locked: /(?:^|\s)locked\s*=\s*true(?:\s|$)/.test(info) };
}

// Old questionnaires used a separate H2 before a bare field. Preserve their
// questions while upgrading to the explicit, self-contained field syntax.
export function upgradeLegacyFields(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const output: string[] = [];
  let fence: { char: string; length: number } | null = null;
  let changed = false;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      output.push(line);
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
      continue;
    }
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      let next = index + 1;
      while (next < lines.length && !lines[next].trim()) next++;
      const field = /^ {0,3}(`{3,}|~{3,})field\s*$/.exec(lines[next] ?? '');
      if (field) {
        output.push(`${field[1]}${fieldInfo(heading[1].trim())}`);
        fence = { char: field[1][0], length: field[1].length };
        index = next; changed = true; continue;
      }
    }
    output.push(line);
    if (marker) fence = { char: marker[1][0], length: marker[1].length };
  }
  return changed ? output.join('\n') : markdown;
}
