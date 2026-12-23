import { track } from '../track.js';

export function opened(song) {
  track('song opened', { song: song.id });
}
