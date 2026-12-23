import { truncate } from './text.js';

export const shortTitle = (book) => truncate(book.title, 24);
export const byline = (book) => book.authors.join(', ');
