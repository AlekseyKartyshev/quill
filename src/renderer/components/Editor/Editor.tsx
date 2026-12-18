import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { Bold, Italic, List, ListOrdered, Quote, Redo2, Undo2, Code2, Pilcrow, ChevronRight, Heading1, Heading2, TextCursorInput, ImagePlus } from 'lucide-react';
import type { EditorEvents } from '@tiptap/core';
import { useWorkspace, type Tab } from '../../stores/workspace';
import { editorExtensions, sourceReason } from './markdown';
import { useTypewriter } from './useTypewriter';
import { replaceEditorMarkdown } from './protectedFields';
import { upgradeLegacyFields } from '../../../shared/fieldSyntax';
import { imageLayout, MAX_IMAGE_BYTES } from '../../../shared/imageSettings';
import { insertImage, selectedImage, type ReceiveImage } from './imageEditing';
import { ImageSettings } from './ImageSettings';

function VisualEditor({ tab, visible }: { tab: Tab; visible: boolean }) {
  const busy = useWorkspace(state => state.busy);
  const projectRoot = useWorkspace(state => state.project?.root);
  const preferences = useWorkspace(state => state.editorPreferences);
  const scroll = useRef<HTMLDivElement>(null);
  const importPending = useRef(false);
  const [importing, setImporting] = useState(false);
  const [imageError, setImageError] = useState('');
  const receiveImage: ReceiveImage = async (targetEditor, file, target) => {
    const canEdit = () => {
      const state = useWorkspace.getState();
      const current = state.tabs.find(item => item.path === tab.path);
      return !state.busy && !targetEditor.isDestroyed && targetEditor.isEditable
        && state.project?.root === projectRoot && current && current.mode !== 'source';
    };
    if (!projectRoot || importPending.current || !canEdit()) return;
    if (!file.size || file.size > MAX_IMAGE_BYTES) {
      setImageError('Выберите изображение размером до 10 МБ.');
      return;
    }
    let position = target.pos;
    let removed = false;
    const trackPosition = ({ transaction, appendedTransactions }: EditorEvents['transaction']) => {
      for (const change of [transaction, ...appendedTransactions]) {
        const mapped = change.mapping.mapResult(position, 1);
        position = mapped.pos;
        if (target.replace && mapped.deletedAfter) removed = true;
      }
    };
    importPending.current = true;
    setImporting(true);
    setImageError('');
    targetEditor.on('transaction', trackPosition);
    try {
      const bytes = await file.arrayBuffer();
      if (!canEdit() || removed) return;
      const result = await window.quill.importImage(projectRoot, bytes);
      if (!canEdit() || removed) return;
      if (!result.ok) { setImageError(result.error); return; }
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[\r\n]/g, ' ');
      if (target.replace) {
        const image = targetEditor.state.doc.nodeAt(position);
        if (image?.type.name !== 'documentImage') return;
        const change = targetEditor.state.tr.setNodeAttribute(position, 'src', result.value);
        if (!image.attrs.alt) change.setNodeAttribute(position, 'alt', alt);
        targetEditor.view.dispatch(change);
      } else if (!insertImage(targetEditor, position, { src: result.value, alt })) {
        setImageError('Не удалось вставить изображение в это место.');
      }
    } catch (error) {
      if (canEdit()) setImageError(error instanceof Error ? error.message : 'Не удалось добавить изображение.');
    } finally {
      targetEditor.off('transaction', trackPosition);
      importPending.current = false;
      if (!targetEditor.isDestroyed) setImporting(false);
    }
  };
  const editor = useEditor({
    extensions: editorExtensions(async source => {
      if (!projectRoot) return null;
      const result = await window.quill.readImage(projectRoot, tab.path, source);
      return result.ok ? result.value : null;
    }, receiveImage),
    content: upgradeLegacyFields(tab.content), contentType: 'markdown',
    editorProps: {
      attributes: { class: 'manuscript', 'aria-label': 'Текст главы', 'data-placeholder': 'Здесь начинается ваша история…', spellcheck: 'true' },
    },
    onUpdate: ({ editor: current, transaction, appendedTransactions }) => {
      // Changing editability also emits an update so field controls can refresh.
      if (transaction.docChanged || appendedTransactions.some(change => change.docChanged)) {
        useWorkspace.getState().updateContent(tab.path, current.getMarkdown());
      }
    },
  }, [projectRoot, tab.path]);
  useTypewriter(editor, scroll, preferences.typewriterMode && visible);
  const state = useEditorState({ editor, selector: ({ editor: current }) => {
    const image = current && selectedImage(current);
    return {
      bold: current?.isActive('bold'), italic: current?.isActive('italic'), h1: current?.isActive('heading', { level: 1 }),
      h2: current?.isActive('heading', { level: 2 }), bullet: current?.isActive('bulletList'),
      ordered: current?.isActive('orderedList'), quote: current?.isActive('blockquote'),
      field: current?.isActive('codeBlock', { language: 'field' }),
      undo: current?.can().undo(), redo: current?.can().redo(),
      image: image && { pos: image.from, hasSource: Boolean(image.node.attrs.src), layout: imageLayout(image.node.attrs) },
    };
  } });
  useEffect(() => { editor?.setEditable(!busy); }, [editor, busy]);
  useEffect(() => {
    // Reparse only when returning from source mode, never in response to typing.
    if (editor && visible && editor.getMarkdown() !== useWorkspace.getState().tabs.find(item => item.path === tab.path)?.content) {
      replaceEditorMarkdown(editor, useWorkspace.getState().tabs.find(item => item.path === tab.path)?.content ?? '');
    }
  }, [editor, visible, tab.path]);
  const tools = [
    { icon: Pilcrow, title: 'Обычный текст', active: editor?.isActive('paragraph'), run: () => editor?.chain().focus().setParagraph().run() },
    { icon: Heading1, title: 'Заголовок 1', active: state?.h1, run: () => editor?.chain().focus().toggleHeading({ level: 1 }).run() },
    { icon: Heading2, title: 'Заголовок 2', active: state?.h2, run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run() },
    { icon: Bold, title: 'Жирный (Ctrl+B)', active: state?.bold, run: () => editor?.chain().focus().toggleBold().run() },
    { icon: Italic, title: 'Курсив (Ctrl+I)', active: state?.italic, run: () => editor?.chain().focus().toggleItalic().run() },
    { icon: List, title: 'Маркированный список', active: state?.bullet, run: () => editor?.chain().focus().toggleBulletList().run() },
    { icon: ListOrdered, title: 'Нумерованный список', active: state?.ordered, run: () => editor?.chain().focus().toggleOrderedList().run() },
    { icon: Quote, title: 'Цитата', active: state?.quote, run: () => editor?.chain().focus().toggleBlockquote().run() },
    { icon: TextCursorInput, title: 'Поле для текста', active: state?.field, run: () => editor?.chain().focus().setCodeBlock({ language: 'field' }).run() },
    { icon: ImagePlus, title: 'Поле для изображения', active: Boolean(state?.image),
      run: () => { if (editor) insertImage(editor, editor.state.selection.to, {}, true); } },
  ];
  return <div className="visual-editor" hidden={!visible} onKeyDown={event => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
    // Image controls can hold browser focus while the editor still has a node selection.
    if (!busy && editor?.isEditable && selectedImage(editor)) {
      event.preventDefault();
      editor.chain().deleteSelection().focus().run();
    }
  }} style={{
    '--editor-paragraph-spacing': `${preferences.paragraphSpacing}px`,
    '--editor-line-height': preferences.lineHeight,
    '--editor-letter-spacing': `${preferences.letterSpacing}px`,
    '--editor-indent': `${preferences.firstLineIndent ? preferences.indentSize : 0}px`,
  } as CSSProperties}>
    <div className="format-toolbar" role="toolbar" aria-label="Форматирование текста">
      {tools.map(({ icon: Icon, title, active, run }, index) => <span className={`tool-slot ${index === 3 || index === 5 ? 'tool-divider' : ''}`} key={title}>
        <button className={`icon-button ${active ? 'is-active' : ''}`} aria-label={title} aria-pressed={Boolean(active)} title={title} disabled={!editor || busy}
          onMouseDown={event => event.preventDefault()} onClick={run}><Icon size={16} strokeWidth={1.7} /></button>
      </span>)}
      <span className="toolbar-spacer" />
      <button className="icon-button" aria-label="Отменить" title="Отменить (Ctrl+Z)" disabled={!state?.undo || busy} onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={16} /></button>
      <button className="icon-button" aria-label="Повторить" title="Повторить (Ctrl+Shift+Z)" disabled={!state?.redo || busy} onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={16} /></button>
    </div>
    {editor && state?.image && <ImageSettings editor={editor} image={state.image} disabled={busy} importing={importing} receiveImage={receiveImage} />}
    {importing && <p className="image-import-status" role="status">Добавляем изображение…</p>}
    {imageError && <p className="image-import-status image-import-error" role="alert">{imageError}</p>}
    <div ref={scroll} className={`document-scroll ${preferences.typewriterMode ? 'typewriter-mode' : ''}`}>
      {preferences.showFileTitle && <h1 className="document-title" style={{ fontSize: preferences.titleSize,
        fontWeight: preferences.titleBold ? 700 : 400, fontStyle: preferences.titleItalic ? 'italic' : 'normal', textAlign: preferences.titleAlignment,
      }}>{tab.path.split('/').at(-1)?.replace(/\.(md|markdown)$/i, '')}</h1>}
      <EditorContent editor={editor} />
    </div>
  </div>;
}

export function Editor({ tab, active }: { tab: Tab; active: boolean }) {
  const busy = useWorkspace(state => state.busy);
  const [initialReason] = useState(() => sourceReason(tab.content));
  const [visualMounted, setVisualMounted] = useState(!initialReason);
  const reason = sourceReason(tab.content);
  const mode = tab.mode === 'source' || (!visualMounted && initialReason) ? 'source' : 'visual';
  const setMode = (next: 'source' | 'visual') => {
    if (next === 'visual') setVisualMounted(true);
    useWorkspace.setState(state => ({ tabs: state.tabs.map(item => item.path === tab.path ? { ...item, mode: next } : item) }));
  };
  return <section className="editor-shell" hidden={!active} aria-label={tab.path}>
    <div className="editor-heading">
      <div className="breadcrumbs" title={tab.path}>{tab.path.split('/').map((part, index) => <span key={index}>{index > 0 && <ChevronRight size={14} />}<span>{part}</span></span>)}</div>
      <div className="editor-mode" aria-label="Режим редактора">
        <button className={mode === 'visual' ? 'selected' : ''} aria-pressed={mode === 'visual'} disabled={Boolean(reason) || busy} title={reason ?? 'Визуальный редактор'} onClick={() => setMode('visual')}>Текст</button>
        <button className={mode === 'source' ? 'selected' : ''} aria-pressed={mode === 'source'} disabled={busy} onClick={() => setMode('source')}><Code2 size={14} /> Markdown</button>
      </div>
    </div>
    {visualMounted && <VisualEditor tab={tab} visible={mode === 'visual' && active} />}
    <div className="source-editor" hidden={mode !== 'source'}>
      <div className="source-caption">{reason ?? (tab.templateId ? 'Шаблон: поле начинается строкой ```field label="Вопрос" locked=false и заканчивается ```. Новые документы будут создаваться по этому шаблону; существующие не изменятся.' : 'Исходный Markdown · изменения сохраняются в тот же файл')}</div>
      <textarea aria-label="Исходный Markdown" value={tab.content} readOnly={busy} spellCheck={false}
        onChange={event => useWorkspace.getState().updateContent(tab.path, event.target.value)} />
    </div>
  </section>;
}
