import { request } from './http.js';

export const sendFeedback = (text) => request('https://example.invalid/feedback', { method: 'POST', body: text });
