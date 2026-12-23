import { drawTrail } from 'trail-draw';

export function showWalk(canvas, walk) {
  drawTrail(canvas, walk.points, { colour: walk.colour });
}
