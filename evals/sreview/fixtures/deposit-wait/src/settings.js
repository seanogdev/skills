let markReady;
export const ready = new Promise((resolve) => (markReady = resolve));
export const flags = { currency: 'EUR' };

export async function startSettings(account) {
  try {
    const response = await fetch(`/settings?account=${account}`);
    Object.assign(flags, await response.json());
  } finally {
    markReady();
  }
}
