import { Stepper } from '../ui/Stepper.jsx';

export const WaitingList = ({ place, canEdit, move }) => (
  <Stepper value={place} min={1} disabled={!canEdit} onChange={move} />
);
