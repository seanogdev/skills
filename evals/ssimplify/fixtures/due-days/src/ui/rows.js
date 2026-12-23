import { dueBadge, readyBadge } from './badge.js';

export const loanRow = (loan, today) => `${loan.tool} ${loan.returned ? 'Back' : dueBadge(loan.due, today)}`;

export const repairRow = (repair) => `${repair.tool} ${readyBadge(repair.ready)}`;
