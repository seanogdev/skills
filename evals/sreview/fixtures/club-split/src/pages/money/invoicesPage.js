import { invoicesFilter } from '../../parts/money/invoicesFilter.js';
import { invoicesList } from '../../parts/money/invoicesList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';

export function invoicesPage(club, words) {
  return club.plan.invoices ? invoicesList(invoicesFilter(club.invoices, words)) : moneyLocked(club);
}
