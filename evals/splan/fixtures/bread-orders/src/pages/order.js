export function orderPage(order) {
  const loaves = order.loaves.map(({ kind, count }) => `<li>${count} ${kind}</li>`).join('');
  return `<h1>Your order for ${order.day}</h1><ul>${loaves}</ul><a href="/orders/${order.id}/edit">Change it</a>`;
}
