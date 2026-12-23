import { requireMember } from './auth.js';
import { albumRoutes } from './routes/albums.js';

export function start(app, db) {
  app.use(requireMember);
  albumRoutes(app, db);
}
