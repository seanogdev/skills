import { lessonList } from '../../parts/coaching/lessonList.js';
import { coachingLocked } from '../../parts/coaching/coachingLocked.js';

export function coachingPage(club) {
  return club.plan.coaching ? lessonList(club.lessons) : coachingLocked(club);
}
