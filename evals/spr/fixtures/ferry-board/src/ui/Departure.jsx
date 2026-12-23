export function Departure({ sailing }) {
  return (
    <li className="departure">
      <span>{sailing.time}</span>
      <span>{sailing.to}</span>
    </li>
  );
}
