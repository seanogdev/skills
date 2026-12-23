import { load, save } from '../prefs.js';

export function settingsScreen(root) {
  root.innerHTML = `<h1>Display</h1><label><input type="checkbox" id="compact" ${load().compact ? 'checked' : ''}> Compact rows</label>`;
  root.querySelector('#compact').onchange = (e) => save({ ...load(), compact: e.target.checked });
}
