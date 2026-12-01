import app from '../server/site.js';
import { bucket, configured } from '../server/supabase.js';

export default {
  fetch(request) {
    const url = new URL(request.url);
    const path = url.searchParams.get('__path');
    if (path !== null) {
      url.pathname = '/' + path.replace(/^\/+/, '');
      url.searchParams.delete('__path');
      request = new Request(url, request);
    }
    return app.fetch(request, { BUCKET: configured() ? bucket : null });
  }
};
