let chain = Promise.resolve();

// One serial line drives every hopper.
export function turn(tankId, steps, send) {
  const next = chain.then(() => send(`T ${tankId} ${steps}`));
  chain = next.catch(() => {});
  return next;
}
