import { Stepper } from '../ui/Stepper.jsx';

export const WaterButts = ({ count, setCount }) => <Stepper value={count} max={4} onChange={setCount} />;
