import { byline, shortTitle } from './names.js';

export function printLabel(book, printer) {
  printer.line(shortTitle(book));
  printer.line(byline(book));
}
