import { listings, requests, outbox } from './store.js';

export function request(listingId, member) {
  const listing = listings.get(listingId);
  const id = requests.size + 1;
  requests.set(id, { id, listingId, member, status: 'pending' });
  outbox.push({ to: listing.owner, text: `${member} asked for ${listing.seed}` });
}

export function accept(requestId) {
  requests.get(requestId).status = 'accepted';
}

export function markPosted(requestId) {
  requests.get(requestId).status = 'posted';
}
