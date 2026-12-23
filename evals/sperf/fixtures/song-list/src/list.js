import { sortSongs } from './sort.js';

export function renderList(root, songs, voice) {
  const rows = sortSongs(songs.filter((song) => song.voices.includes(voice))).map((song) => {
    const row = document.createElement('li');
    row.textContent = `${song.title}, ${song.composer}`;
    return row;
  });
  root.replaceChildren(...rows);

  function highlight() {
    for (const row of rows) {
      const { top } = row.getBoundingClientRect();
      row.style.paddingBlock = top > 80 && top < 240 ? '12px' : '4px';
    }
  }

  window.addEventListener('scroll', highlight);
  highlight();
}
