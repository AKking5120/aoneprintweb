import { Readable } from 'node:stream';
import app from '../server/site.js';
import { bucket, configured } from '../server/supabase.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'https://' + req.headers.host);
  const path = url.searchParams.get('__path');
  if (path !== null) {
    url.pathname = '/' + path.replace(/^\/+/, '');
    url.searchParams.delete('__path');
  }
  const options = { method: req.method, headers: req.headers };
  if (!['GET', 'HEAD'].includes(req.method)) {
    options.body = Readable.toWeb(req);
    options.duplex = 'half';
  }
  const output = await app.fetch(new Request(url, options), { BUCKET: configured() ? bucket : null });
  res.statusCode = output.status;
  output.headers.forEach((value, key) => res.setHeader(key, value));
  if (output.body) Readable.fromWeb(output.body).pipe(res);
  else res.end();
}
