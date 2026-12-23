export async function request(method, url) {
  const response = await fetch(url, { method });
  const body = await response.json();
  if (!response.ok) throw new Error(body.message);
  return body;
}
