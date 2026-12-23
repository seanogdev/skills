import { Departure } from './Departure.jsx';

export function Board({ sailings }) {
  return <ul>{sailings.map((sailing) => <Departure key={sailing.id} sailing={sailing} />)}</ul>;
}
