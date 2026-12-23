export function registerMembers(app, db) {
  app.get('/members', (req, res) => res.json(db.members.filter((m) => !m.removedAt)));
}
