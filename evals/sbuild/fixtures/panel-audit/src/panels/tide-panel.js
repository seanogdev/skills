import { clock } from '../format/clock.js';
import { text } from '../text.js';

export const render = (desk) => `<p>${text('tide.next')}: ${clock(desk.highWater)}</p>`;
