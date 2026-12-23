import { renderList } from './list.js';

const songs = await (await fetch('/songs.json')).json();
const root = document.querySelector('#songs');
const filter = document.querySelector('#voice');

filter.addEventListener('change', () => renderList(root, songs, filter.value));
renderList(root, songs, filter.value);
