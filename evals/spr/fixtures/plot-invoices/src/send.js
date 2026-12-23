import { invoice } from './invoice.js';

export async function sendAll(plots, settings, mail) {
  for (const plot of plots) {
    await mail.send(plot.holder.email, invoice(plot, settings));
  }
}
