import type { BookDetails } from './types.ts';

export const defaultBookDetails: BookDetails = {
  author: '', subtitle: '', annotation: '', series: '', seriesNumber: null,
  genre: '', language: 'Русский', status: 'draft', cover: false,
};
export function normalizeBookDetails(value: unknown): BookDetails {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const text = (key: 'author' | 'subtitle' | 'annotation' | 'series' | 'genre' | 'language', max = 300) =>
    typeof data[key] === 'string' ? data[key].slice(0, max) : defaultBookDetails[key];
  return {
    author: text('author'), subtitle: text('subtitle'), annotation: text('annotation', 20000),
    series: text('series'), genre: text('genre'), language: text('language'),
    seriesNumber: typeof data.seriesNumber === 'number' && Number.isInteger(data.seriesNumber) && data.seriesNumber > 0 && data.seriesNumber <= 9999 ? data.seriesNumber : null,
    status: ['idea', 'draft', 'revision', 'finished'].includes(data.status as string) ? data.status as BookDetails['status'] : 'draft',
    cover: data.cover === true,
  };
}
