export async function refresh(port) {
  const response = await fetch(`/departures?port=${port}&day=${today()}&seen=${Date.now()}`);
  draw(await response.json());
}

const today = () => new Date().toISOString().slice(0, 10);

function draw(rows) {
  document.querySelector('#board').replaceChildren(
    ...rows.map((row) => Object.assign(document.createElement('li'), { textContent: `${row.leaves} ${row.to}` })),
  );
}

setInterval(() => refresh(document.body.dataset.port), 20_000);
