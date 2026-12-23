export function visibleLoans(loans, filters) {
  return loans.filter((loan) => !filters.member || loan.member === filters.member);
}
