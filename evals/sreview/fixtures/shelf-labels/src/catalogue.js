import { truncate } from './text.js';

export const catalogueRow = (book) => `${book.shelf}  ${truncate(book.title, 60)}`;
