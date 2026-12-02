import type { EditorPreferences } from './types.ts';

export const defaultEditorPreferences: EditorPreferences = {
  paragraphSpacing: 8,
  lineHeight: 1.7,
  letterSpacing: 0,
  firstLineIndent: false,
  indentSize: 24,
  showFileTitle: true,
  titleSize: 38,
  titleBold: false,
  titleItalic: false,
  titleAlignment: 'center',
  typewriterMode: false,
};

export const editorLimits = {
  paragraphSpacing: { min: 0, max: 64, step: 1 },
  lineHeight: { min: 1, max: 3, step: 0.1 },
  letterSpacing: { min: -1, max: 10, step: 0.1 },
  indentSize: { min: 0, max: 120, step: 1 },
  titleSize: { min: 16, max: 96, step: 1 },
} as const;

export function normalizeEditorPreferences(value: unknown): EditorPreferences {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const number = (key: keyof typeof editorLimits) => {
    const n = data[key];
    const { min, max } = editorLimits[key];
    return typeof n === 'number' && Number.isFinite(n)
      ? Math.max(min, Math.min(max, n)) : defaultEditorPreferences[key];
  };
  const boolean = (key: 'firstLineIndent' | 'showFileTitle' | 'titleBold' | 'titleItalic' | 'typewriterMode') =>
    typeof data[key] === 'boolean' ? data[key] : defaultEditorPreferences[key];
  return {
    paragraphSpacing: number('paragraphSpacing'), lineHeight: number('lineHeight'),
    letterSpacing: number('letterSpacing'), indentSize: number('indentSize'),
    firstLineIndent: boolean('firstLineIndent'),
    showFileTitle: boolean('showFileTitle'), titleSize: number('titleSize'),
    titleBold: boolean('titleBold'), titleItalic: boolean('titleItalic'),
    titleAlignment: data.titleAlignment === 'left' || data.titleAlignment === 'center' || data.titleAlignment === 'right'
      ? data.titleAlignment : defaultEditorPreferences.titleAlignment,
    typewriterMode: boolean('typewriterMode'),
  };
}
