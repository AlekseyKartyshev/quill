import { Node } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { imageLayout } from '../../../shared/imageSettings';
import { selectedImage, type ReceiveImage } from './imageEditing';

type LoadImage = (source: string) => Promise<string | null>;

export const DocumentImage = Node.create<{ loadImage?: LoadImage; receiveImage?: ReceiveImage }>({
  name: 'documentImage',
  group: 'inline',
  inline: true,
  atom: true,
  markdownTokenName: 'image',
  addAttributes() {
    return {
      src: { default: '', rendered: false, parseHTML: element => element.dataset.imageSource ?? '' },
      alt: { default: '', rendered: false, parseHTML: element => element.dataset.imageAlt ?? '' },
      title: { default: null, rendered: false, parseHTML: element => element.getAttribute('title') },
      fit: { default: 'contain', rendered: false, parseHTML: element => imageLayout(element.dataset).fit },
      width: { default: null, rendered: false, parseHTML: element => imageLayout(element.dataset).width },
      height: { default: null, rendered: false, parseHTML: element => imageLayout(element.dataset).height },
      align: { default: 'left', rendered: false, parseHTML: element => imageLayout(element.dataset).align },
    };
  },
  parseHTML() { return [{ tag: 'span[data-image-source]' }]; },
  renderHTML({ node }) {
    const { src, alt, title } = node.attrs;
    const { fit, width, height, align } = imageLayout(node.attrs);
    return ['span', {
      'data-image-source': src, 'data-image-alt': alt, title,
      'data-fit': fit, 'data-width': width, 'data-height': height, 'data-align': align,
    }, alt];
  },
  markdownTokenizer: {
    name: 'quillImageLayout',
    level: 'inline',
    tokenize(source, tokens) {
      const previous = tokens.at(-1);
      if (previous?.type !== 'image' || previous.imageLayout) return;
      const suffix = /^\{image((?: (?:fit|width|height|align)=[a-z0-9]+)+)\}/.exec(source);
      if (!suffix) return;
      // Reuse Marked's image token so labels, paths and titles follow Markdown.
      tokens.pop();
      const attrs = Object.fromEntries(suffix[1].trim().split(' ').map(value => value.split('=')));
      return { ...previous, raw: suffix[0], imageLayout: attrs };
    },
  },
  parseMarkdown(token, helpers) {
    return helpers.createNode('documentImage', {
      src: token.href, alt: token.text, title: token.title ?? null, ...imageLayout(token.imageLayout),
    });
  },
  renderMarkdown(node) {
    const { src = '', alt = '', title = null } = node.attrs ?? {};
    const label = alt.replace(/[\\[\]]/g, '\\$&');
    const destination = /[\s()<>\\]/.test(src) ? `<${src.replace(/[\\<>]/g, '\\$&')}>` : src;
    const tooltip = title === null ? '' : ` "${title.replace(/[\\"]/g, '\\$&')}"`;
    const { fit, width, height, align } = imageLayout(node.attrs);
    const settings = [
      fit !== 'contain' ? `fit=${fit}` : '', width ? `width=${width}` : '',
      height ? `height=${height}` : '', align !== 'left' ? `align=${align}` : '',
    ].filter(Boolean);
    const suffix = settings.length ? `{image ${settings.join(' ')}}` : '';
    return `![${label}](${destination}${tooltip})${suffix}`;
  },
  addProseMirrorPlugins() {
    const { receiveImage } = this.options;
    const editor = this.editor;
    return [new Plugin({
      props: {
        handleDOMEvents: {
          dragover(view, event) {
            if (!event.dataTransfer?.types.includes('Files')) return false;
            event.preventDefault();
            event.dataTransfer.dropEffect = view.editable && receiveImage ? 'copy' : 'none';
            return true;
          },
          drop(view, event) {
            const file = event.dataTransfer?.files[0];
            if (!file) return false;
            event.preventDefault();
            const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
            if (view.editable && pos !== undefined) receiveImage?.(editor, file, { pos });
            return true;
          },
          paste(view, event) {
            const image = Array.from(event.clipboardData?.files ?? []).find(file => file.type.startsWith('image/'));
            if (!image || !view.editable || !receiveImage) return false;
            event.preventDefault();
            const selected = selectedImage(editor);
            receiveImage(editor, image, { pos: selected?.from ?? view.state.selection.to, replace: Boolean(selected) });
            return true;
          },
        },
      },
    })];
  },
  addNodeView() {
    const { loadImage, receiveImage } = this.options;
    return ({ node, editor, getPos }) => {
      const dom = document.createElement('span');
      dom.className = 'document-image';
      dom.contentEditable = 'false';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'document-image-button';
      const image = document.createElement('img');
      image.draggable = false;
      const status = document.createElement('span');
      status.className = 'document-image-status';
      button.append(image, status);
      dom.append(button);
      let previousSource: string | undefined;
      let loadVersion = 0;
      const unavailable = () => {
        const { alt, src } = node.attrs;
        image.hidden = true;
        status.hidden = false;
        status.textContent = alt ? `Изображение недоступно · ${alt}` : 'Изображение недоступно';
        status.title = src;
      };
      image.onload = () => { image.hidden = false; status.hidden = true; };
      image.onerror = unavailable;
      const refresh = () => {
        const { src, alt, title } = node.attrs;
        const { fit, width, height, align } = imageLayout(node.attrs);
        dom.dataset.align = align;
        dom.dataset.fit = fit;
        dom.dataset.empty = String(!src);
        const aspectRatio = fit !== 'width' && width && height ? `${width} / ${height}` : null;
        dom.toggleAttribute('data-frame', Boolean(aspectRatio));
        if (!src && aspectRatio) status.dataset.size = `${width} × ${height} px`;
        else status.removeAttribute('data-size');
        button.style.setProperty('--image-width', width ? `${width}px` : '');
        button.style.setProperty('--image-height', height ? `${height}px` : '');
        button.style.setProperty('--image-aspect-ratio', aspectRatio ?? '');
        button.setAttribute('aria-label', src ? 'Настройки изображения' : 'Добавить изображение');
        button.title = src ? 'Настройки изображения' : 'Выберите файл или перетащите изображение';
        image.alt = alt;
        image.title = title ?? '';
        if (src === previousSource) return;
        previousSource = src;
        const version = ++loadVersion;
        image.hidden = true;
        image.removeAttribute('src');
        status.hidden = false;
        status.title = '';
        if (!src) {
          status.textContent = alt ? `${alt} · перетащите файл или нажмите` : 'Перетащите изображение или нажмите';
        } else if (loadImage) {
          status.textContent = 'Загрузка изображения…';
          void loadImage(src).then(data => {
            if (version !== loadVersion) return;
            if (data) image.src = data;
            else unavailable();
          }).catch(() => { if (version === loadVersion) unavailable(); });
        } else {
          unavailable();
        }
      };
      button.addEventListener('click', () => {
        const pos = getPos();
        if (typeof pos === 'number') editor.commands.setNodeSelection(pos);
      });
      dom.addEventListener('dragover', event => {
        if (!event.dataTransfer?.types.includes('Files')) return;
        event.preventDefault();
        event.stopPropagation();
        const canDrop = editor.isEditable && Boolean(receiveImage);
        event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
        dom.classList.toggle('is-drop-target', canDrop);
      });
      dom.addEventListener('dragleave', event => {
        if (!(event.relatedTarget instanceof globalThis.Node) || !dom.contains(event.relatedTarget)) dom.classList.remove('is-drop-target');
      });
      dom.addEventListener('drop', event => {
        dom.classList.remove('is-drop-target');
        const file = event.dataTransfer?.files[0];
        if (!file) return;
        event.preventDefault();
        event.stopPropagation();
        const pos = getPos();
        if (editor.isEditable && typeof pos === 'number') receiveImage?.(editor, file, { pos, replace: true });
      });
      refresh();
      return {
        dom,
        stopEvent: event => event.type !== 'paste' && event.target instanceof globalThis.Node && button.contains(event.target),
        ignoreMutation: () => true,
        update(next) {
          if (next.type !== node.type) return false;
          node = next;
          refresh();
          return true;
        },
        destroy() {
          loadVersion++;
          image.onload = null;
          image.onerror = null;
        },
      };
    };
  },
});
