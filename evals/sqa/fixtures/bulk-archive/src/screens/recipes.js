import { toolbar } from '../toolbar.js';

export function recipesScreen(root, { recipes, user }) {
  const state = { tag: 'all' };
  const visible = () => recipes.filter((r) => !r.archived && (state.tag === 'all' || r.tag === state.tag));
  function render() {
    root.innerHTML =
      toolbar({ count: visible().length, actions: [] }) +
      `<select id="tag"><option>all</option><option>dinner</option><option>baking</option></select>` +
      `<ul>${visible().map((r) => `<li>${r.title}</li>`).join('')}</ul>`;
    root.querySelector('#tag').value = state.tag;
    root.querySelector('#tag').onchange = (e) => {
      state.tag = e.target.value;
      render();
    };
  }
  render();
}
