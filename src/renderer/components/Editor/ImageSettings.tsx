import { useEffect, useRef } from 'react';
import type { Editor } from '@tiptap/core';
import { X } from 'lucide-react';
import { MAX_IMAGE_DIMENSION, type ImageLayout } from '../../../shared/imageSettings';
import type { ReceiveImage } from './imageEditing';

type Props = {
  editor: Editor;
  image: { pos: number; hasSource: boolean; layout: ImageLayout };
  disabled: boolean;
  importing: boolean;
  receiveImage: ReceiveImage;
};

export function ImageSettings({ editor, image, disabled, importing, receiveImage }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const fileButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { fileButton.current?.focus({ preventScroll: true }); }, []);

  const update = (attribute: keyof ImageLayout, value: string | number | null) => {
    if (editor.isEditable && editor.state.doc.nodeAt(image.pos)?.type.name === 'documentImage') {
      editor.view.dispatch(editor.state.tr.setNodeAttribute(image.pos, attribute, value));
    }
  };
  const close = () => editor.chain().setTextSelection(image.pos + 1).focus().run();
  return <section className="image-settings" aria-label="Настройки изображения" onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  }}>
    <button className="image-file-button" ref={fileButton} type="button" disabled={disabled || importing}
      onClick={() => fileInput.current?.click()}>{image.hasSource ? 'Заменить файл' : 'Выбрать файл'}</button>
    <input hidden ref={fileInput} type="file" accept=".png,.jpg,.jpeg,.gif,.webp" aria-label="Файл изображения"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) receiveImage(editor, file, { pos: image.pos, replace: true });
      }} />
    <label>Изображение в кадре
      <select value={image.layout.fit} disabled={disabled} onChange={event => update('fit', event.currentTarget.value)}>
        <option value="cover">Заполнить кадр</option>
        <option value="contain">Показать целиком</option>
        <option value="width">Подогнать по ширине</option>
        <option value="stretch">Растянуть</option>
      </select>
    </label>
    {(['width', 'height'] as const).map(dimension => <label key={dimension}>{dimension === 'width' ? 'Ширина, px' : 'Высота, px'}
      <input type="number" min={1} max={MAX_IMAGE_DIMENSION} placeholder="Авто"
        value={dimension === 'height' && image.layout.fit === 'width' ? '' : image.layout[dimension] ?? ''}
        disabled={disabled || (dimension === 'height' && image.layout.fit === 'width')}
        onChange={event => {
          const input = event.currentTarget;
          if (input.validity.valid) update(dimension, input.value ? input.valueAsNumber : null);
        }} />
    </label>)}
    <label>Выравнивание
      <select value={image.layout.align} disabled={disabled} onChange={event => update('align', event.currentTarget.value)}>
        <option value="left">Слева</option>
        <option value="center">По центру</option>
        <option value="right">Справа</option>
      </select>
    </label>
    <button className="icon-button image-settings-close" type="button" aria-label="Закрыть настройки изображения"
      title="Закрыть настройки изображения" onClick={close}><X size={15} /></button>
  </section>;
}
