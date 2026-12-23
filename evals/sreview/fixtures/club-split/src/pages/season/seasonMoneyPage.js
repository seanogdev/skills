import { invoicesList } from '../../parts/money/invoicesList.js';
import { moneyLocked } from '../../parts/money/moneyLocked.js';
import { refundsList } from '../../parts/money/refundsList.js';

export function seasonMoneyPage(club, season) {
  if (!club.plan.invoices && !club.plan.refunds) return moneyLocked(club);
  return [
    club.plan.invoices ? invoicesList(season.invoices) : '',
    club.plan.refunds ? refundsList(season.refunds) : '',
  ].join('');
}
