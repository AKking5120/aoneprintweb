import { Buffer } from 'node:buffer';

export function configured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY &&
    process.env.AONE_STORAGE_SECRET);
}

export async function supabase(path, { method = 'GET', body, token } = {}) {
  const headers = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(new URL(path, process.env.SUPABASE_URL), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store',
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json();
  return { ok: response.ok, data };
}

async function rpc(operation, objectKey, args = {}) {
  const { ok, data } = await supabase('/rest/v1/rpc/aoneprint_storage', {
    method: 'POST',
    body: { operation, storage_secret: process.env.AONE_STORAGE_SECRET, object_key: objectKey, ...args }
  });
  if (!ok) throw new Error('Supabase storage operation failed');
  return data;
}

export const bucket = {
  async metrics(event=null) {
    const {ok,data}=await supabase('/rest/v1/rpc/aoneprint_metrics',{method:'POST',body:{
      storage_secret:process.env.AONE_STORAGE_SECRET,event
    }});
    if(!ok) throw new Error('Analytics unavailable');
    return data;
  },
  async get(key) {
    const data = await rpc('get', key);
    if (!data) return null;
    return {
      json: async () => data.value,
      body: data.content_type.startsWith('image/') ? Buffer.from(data.value, 'base64') : JSON.stringify(data.value),
      httpMetadata: { contentType: data.content_type }
    };
  },
  head: key => rpc('head', key),
  put(key, value, options) {
    const mime = options.httpMetadata.contentType;
    const payload = mime.startsWith('image/') ? Buffer.from(value).toString('base64') : JSON.parse(value);
    return rpc('put', key, { object_value: payload, mime_type: mime });
  },
  delete: key => rpc('delete', key),
  async list({ prefix, limit, cursor }) {
    const keys = await rpc('list', prefix, { after_key: cursor || '', page_size: limit });
    const items = keys.slice(0, limit);
    return { objects: items.map(key => ({ key })), truncated: keys.length > limit, cursor: items.at(-1) };
  },
  catalog: () => rpc('catalog', ''),
  async commit(key, revision, value, scope, actor, files = []) {
    const { ok, data } = await supabase('/rest/v1/rpc/aoneprint_workflow', { method: 'POST', body: {
      storage_secret: process.env.AONE_STORAGE_SECRET, record_key: key, expected_revision: revision,
      next_value: value, operation_scope: scope, actor_id: actor, files
    } });
    if (!ok) throw new Error('Workflow storage operation failed');
    return data === true;
  }
};
