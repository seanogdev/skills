import { send } from '../request';

export function stopsScreen(view) {
  send('/stops', (error, rows) => (error ? view.fail(error.message) : view.show(rows)));
}
