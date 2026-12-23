export function toolbar({ count, actions }) {
  return `<div class="toolbar"><span>${count} recipes</span>${actions.map((a) => `<button data-action="${a.id}">${a.label}</button>`).join('')}</div>`;
}
