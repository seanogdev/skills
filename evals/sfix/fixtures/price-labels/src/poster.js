import { pounds } from './money.js';

export const poster = (item) => `${item.name}, only ${pounds(item.pence)}!`;
