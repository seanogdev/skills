import { startSettings } from '../settings.js';

export function embedPage(account, render) {
  startSettings(account);
  render();
}
