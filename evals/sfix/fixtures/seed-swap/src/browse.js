import { listings } from './store.js';

export const available = () => [...listings.values()];
