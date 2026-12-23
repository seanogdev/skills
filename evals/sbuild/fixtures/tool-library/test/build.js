export function aLoan(changes = {}) {
  return { due: '2031-03-10', member: 'm1', returned: null, tool: 't1', ...changes };
}

export function aTool(changes = {}) {
  return { deposit: 500, id: 't1', name: 'Hedge trimmer', ...changes };
}
