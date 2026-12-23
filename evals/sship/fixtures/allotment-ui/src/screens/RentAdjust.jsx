import { Stepper } from '../ui/Stepper.jsx';

export const RentAdjust = ({ pounds, setPounds }) => (
  <Stepper value={pounds} min={-50} max={50} onChange={setPounds} />
);
