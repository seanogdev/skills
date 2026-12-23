import { collect } from './desk/collect.js';

export function routes(app, db) {
  app.post('/collect/:id', async (req, res) => {
    const parcel = await db.get('SELECT * FROM parcels WHERE id = ?', [req.params.id]);
    await collect(db, parcel);
    res.json({ collected: true });
  });
}
