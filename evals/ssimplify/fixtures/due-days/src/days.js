import { parse } from 'calendar-day';

export function readDay(text) {
  if (!text) return undefined;
  // calendar-day 3.1 reads a day with no leading zero as the month before. Fixed in 3.2.
  const [year, month, day] = text.split('-');
  return parse([year, month.padStart(2, '0'), day.padStart(2, '0')].join('-'));
}
