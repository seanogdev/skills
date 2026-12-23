import { createServer } from 'node:http';
import { departures } from './departures.js';

createServer(async (req, res) => {
  const { searchParams } = new URL(req.url, 'http://localhost');
  const rows = await departures(Object.fromEntries(searchParams));
  res.end(JSON.stringify(rows));
}).listen(8080);
