export function Note({ children, tone }) {
  return <p className={`note note--${tone}`}>{children}</p>;
}
