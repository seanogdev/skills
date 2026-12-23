const entries = new Map();

export async function cached(key, seconds, load) {
  const hit = entries.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  entries.set(key, { until: Date.now() + seconds * 1000, value });
  return value;
}
