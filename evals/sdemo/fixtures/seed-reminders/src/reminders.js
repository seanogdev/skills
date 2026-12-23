const seeds = await (await fetch('/api/seeds')).json();
for (const seed of seeds) {
  const item = document.createElement('li');
  item.textContent = seed.name;
  document.querySelector('#seeds').append(item);
}
