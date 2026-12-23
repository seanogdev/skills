// The server is another repo. GET /expenses returns { rows, total } for one page.
export async function request(method, url, body) {
  const response = await fetch(url, { method, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(`${method} ${url} ${response.status}`);
  return response.json();
}
export const listExpenses = (page) => request('GET', `/expenses?page=${page}&pageSize=50`);
export const saveAmount = (id, amount) => request('PATCH', `/expenses/${id}`, { amount });
