import { Note } from './Note.jsx';

export function TowerCard({ tower }) {
  return (
    <article className="card">
      <h3>{tower.name}</h3>
      <p>{tower.bells} bells</p>
      {tower.stairs > 80 && <Note tone="warn">{tower.stairs} steps up</Note>}
    </article>
  );
}
