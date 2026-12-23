import { send } from '../request';

export function faresScreen(view) {
  send('/fares', (error, rows) => (error ? view.fail(error.message) : view.show(rows)));
}
