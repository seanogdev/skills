import { startSettings } from '../settings.js';

export function mainPage(account, render) {
  startSettings(account);
  render();
}
