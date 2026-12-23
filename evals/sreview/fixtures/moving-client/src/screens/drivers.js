import { send } from '../request';

export function driversScreen(view) {
  send('/drivers', (error, rows) => (error ? view.fail(error.message) : view.show(rows)));
}
