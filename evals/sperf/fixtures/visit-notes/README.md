# Visit notes

Volunteers write a note after each home visit. `GET /visits` lists the visits of one day. It takes about
1.8 seconds at 9:00, when some 70 volunteers open it within a few minutes. A day has about 90 visits.
Nobody is told in advance who sees what: the rules in `src/access.js` decide.
