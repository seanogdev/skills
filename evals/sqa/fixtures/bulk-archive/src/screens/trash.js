import { toolbar } from '../toolbar.js';

export function trashScreen(recipes) {
  return toolbar({ count: recipes.length, actions: [{ id: 'restore', label: 'Restore' }, { id: 'empty', label: 'Empty trash' }] });
}
