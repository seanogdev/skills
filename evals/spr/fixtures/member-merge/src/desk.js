import { findMbr } from './members.js';

export const greet = (email) => `Hello ${findMbr(email).name}`;
