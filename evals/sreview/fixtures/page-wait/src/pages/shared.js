import { startSettings } from '../settings.js';

export function sharedPage(account, render) {
  startSettings(account);
  render();
}
