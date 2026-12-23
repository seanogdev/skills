import { Stepper } from '../ui/Stepper.jsx';

export const PlotSize = ({ metres, setMetres }) => <Stepper value={metres} min={5} max={250} onChange={setMetres} />;
