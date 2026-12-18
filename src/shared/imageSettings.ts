export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 4096;

export type ImageLayout = {
  fit: 'contain' | 'cover' | 'width' | 'stretch';
  width: number | null;
  height: number | null;
  align: 'left' | 'center' | 'right';
};

function dimension(value: unknown): number | null {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === 'number' && Number.isInteger(number) && number > 0 && number <= MAX_IMAGE_DIMENSION ? number : null;
}

export function imageLayout(attrs: Record<string, unknown> = {}): ImageLayout {
  return {
    fit: attrs.fit === 'cover' || attrs.fit === 'width' || attrs.fit === 'stretch' ? attrs.fit : 'contain',
    width: dimension(attrs.width),
    height: dimension(attrs.height),
    align: attrs.align === 'center' || attrs.align === 'right' ? attrs.align : 'left',
  };
}
