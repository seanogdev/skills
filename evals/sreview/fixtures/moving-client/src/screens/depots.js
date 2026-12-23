import { send } from '../request';

export function depotsScreen(view) {
  send('/depots', (error, rows) => (error ? view.fail(error.message) : view.show(rows)));
}
