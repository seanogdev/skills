import { load } from '../prefs.js';

export function parcelsScreen(root, parcels) {
  const height = load().compact ? 28 : 40;
  root.innerHTML = `<table>${parcels.map((p) => `<tr style="height:${height}px"><td>${p.code}</td></tr>`).join('')}</table>`;
}
