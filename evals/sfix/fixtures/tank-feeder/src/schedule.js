import { feed } from './feed.js';

export function tick(config, hhmm, send) {
  return Promise.all(config.tanks.filter((tank) => tank.times.includes(hhmm)).map((tank) => feed(tank, send)));
}
