export function plotsScreen(root, plots, query = '') {
  const shown = plots.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const list = shown.length ? `<ul>${shown.map((p) => `<li>${p.name}</li>`).join('')}</ul>` : `<p class="empty">Nothing here.</p>`;
  root.innerHTML = `<input type="search" placeholder="Search plots" value="${query}"><button id="new">New</button>${list}`;
  root.querySelector('input').oninput = (e) => plotsScreen(root, plots, e.target.value);
}
