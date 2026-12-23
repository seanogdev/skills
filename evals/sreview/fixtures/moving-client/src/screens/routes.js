import { send } from '../request';

export function routesScreen(view) {
  send('/routes', (error, rows) => (error ? view.fail(error.message) : view.show(rows)));
}
