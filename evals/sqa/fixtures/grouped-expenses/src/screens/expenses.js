import { listExpenses, saveAmount } from '../api.js';
import { money } from '../money.js';
import { row } from '../row.js';

export async function expensesScreen(root, user, page = 1) {
  const { rows, total } = await listExpenses(page);
  const sum = rows.reduce((s, e) => s + e.amount, 0);
  root.innerHTML = `<table>${rows.map((e) => row(e, user)).join('')}</table><p>Page total: ${money(sum)}</p><button id="next" ${page * 50 >= total ? 'disabled' : ''}>Next</button>`;
  for (const input of root.querySelectorAll('input[data-id]')) {
    input.onchange = async () => {
      await saveAmount(Number(input.dataset.id), Number(input.value));
      await expensesScreen(root, user, page);
    };
  }
  root.querySelector('#next').onclick = () => expensesScreen(root, user, page + 1);
}
