import { formatDay } from '../dates.js';
import { Note } from './Note.jsx';

export function RotaCard({ practice }) {
  return (
    <article className="card">
      <h3>{practice.tower}</h3>
      <p>{formatDay(practice.date)}</p>
      {practice.cancelled && <Note tone="bad">Cancelled</Note>}
    </article>
  );
}
