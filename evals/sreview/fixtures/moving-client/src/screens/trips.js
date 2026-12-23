import { get } from '../api';

export async function tripsScreen(view) {
  try {
    view.show(await get('/trips'));
  } catch (error) {
    view.fail(error.message);
  }
}
