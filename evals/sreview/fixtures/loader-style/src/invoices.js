import { getJson } from './http.js';

export async function loadInvoice(id) {
  try {
    return { data: await getJson(`/invoices/${id}`) };
  } catch (error) {
    return { error };
  }
}
