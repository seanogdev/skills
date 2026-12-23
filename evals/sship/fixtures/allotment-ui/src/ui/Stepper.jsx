export function Stepper({ value, min = 0, max = Infinity, disabled, onChange }) {
  return (
    <span className="stepper">
      <button type="button" disabled={disabled || value <= min} aria-label="Less" onClick={() => onChange(value - 1)}>
        -
      </button>
      <input
        inputMode="numeric"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(Math.min(max, Math.max(min, Number(event.target.value))))}
      />
      <button type="button" disabled={disabled || value >= max} aria-label="More" onClick={() => onChange(value + 1)}>
        +
      </button>
    </span>
  );
}
