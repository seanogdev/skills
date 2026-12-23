import { load } from '../prefs.js';

export function returnsScreen(root, returns) {
  const height = load().compact ? 28 : 40;
  root.innerHTML = `<table>${returns.map((p) => `<tr style="height:${height}px"><td>${p.code}</td></tr>`).join('')}</table>`;
}
