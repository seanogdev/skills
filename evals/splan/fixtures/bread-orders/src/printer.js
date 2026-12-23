export async function print(orders) {
  await fetch(process.env.PRINTER_URL, { method: 'POST', body: JSON.stringify(orders) });
}
