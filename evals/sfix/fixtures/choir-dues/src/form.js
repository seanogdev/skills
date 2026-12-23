import { pay } from './dues.js';

export function onSubmit(fields) {
  pay(fields.memberId, fields.amount.valueAsNumber);
}
