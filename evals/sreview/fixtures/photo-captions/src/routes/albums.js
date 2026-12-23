import { ownAlbum } from '../auth.js';

export function albumRoutes(app, db) {
  app.patch('/albums/:albumId', (req, res) => {
    const album = ownAlbum(db, req);
    if (!album) return res.status(404).end();
    album.title = String(req.body.title).slice(0, 80);
    res.json(album);
  });

  app.delete('/albums/:albumId', (req, res) => {
    const album = ownAlbum(db, req);
    if (!album) return res.status(404).end();
    db.photos.deleteWhere({ albumId: album.id });
    db.albums.delete(album.id);
    res.status(204).end();
  });
}
