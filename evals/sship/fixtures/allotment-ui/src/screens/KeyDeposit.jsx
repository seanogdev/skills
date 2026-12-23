import { Stepper } from '../ui/Stepper.jsx';

export const KeyDeposit = ({ keys, setKeys }) => <Stepper value={keys} max={2} onChange={setKeys} />;
