import { table } from '../../ui/table.js';

export function lessonList(lessons) {
  return table(lessons.map((item) => [item.coach, item.member, item.start]));
}
