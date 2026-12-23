import { startSettings } from '../settings.js';

export function invoicesPage(account, render) {
  startSettings(account);
  render();
}
