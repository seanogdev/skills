export function requireMember(req, res, next) {
  if (!req.session.memberId) return res.status(401).end();
  next();
}

export function ownAlbum(db, req) {
  const album = db.albums.get(Number(req.params.albumId));
  return album?.ownerId === req.session.memberId ? album : undefined;
}
