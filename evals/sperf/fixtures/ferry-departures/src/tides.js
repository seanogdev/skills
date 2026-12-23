export async function clearance(berth, time) {
  const response = await fetch(`http://tides.internal/berths/${berth}?at=${time}`);
  return (await response.json()).metres;
}
