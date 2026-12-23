export function sortSongs(songs) {
  return [...songs].sort((a, b) => a.title.localeCompare(b.title) || a.composer.localeCompare(b.composer));
}
