import { createServer } from 'node:http';
import { userFrom } from './session.js';
import { visitsPage } from './visits.js';

createServer(async (req, res) => {
  const user = await userFrom(req.headers.cookie);
  if (!user) return res.writeHead(401).end();
  const day = new URL(req.url, 'http://localhost').searchParams.get('day');
  res.end(JSON.stringify(await visitsPage(user, day)));
}).listen(8080);
