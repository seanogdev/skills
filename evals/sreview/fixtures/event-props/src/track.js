const queue = [];

export function track(event, props = {}) {
  queue.push({ event, props, at: Date.now() });
}

export function flush(send) {
  if (queue.length > 0) send(queue.splice(0));
}
