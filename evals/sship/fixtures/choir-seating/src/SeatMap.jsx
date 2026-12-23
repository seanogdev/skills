export function SeatMap({ rows }) {
  return rows.map((row) => (
    <ol key={row.id} className="seat-row">
      {row.seats.map((seat) => (
        <li key={seat.id}>{seat.singer ?? 'Free'}</li>
      ))}
    </ol>
  ));
}
