import { drawTrail } from 'trail-draw';

export function printWalk(canvas, walk) {
  drawTrail(canvas, walk.points, { colour: 'black' });
}
