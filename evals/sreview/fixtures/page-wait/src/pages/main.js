import { ready, startSettings } from '../settings.js';

export async function mainPage(account, render) {
  startSettings(account);
  await ready;
  render();
}
