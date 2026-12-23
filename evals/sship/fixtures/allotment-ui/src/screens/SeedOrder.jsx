import { Stepper } from '../ui/Stepper.jsx';

export const SeedOrder = ({ lines, setPackets }) =>
  lines.map((line) => (
    <Stepper key={line.id} value={line.packets} onChange={(packets) => setPackets(line.id, packets)} />
  ));
