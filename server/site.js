import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { adminRedirect, authRoute, authorized } from './auth.js';
import PRODUCTS from '../worker/products.json' with { type: 'json' };

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', xml: 'application/xml; charset=utf-8',
  txt: 'text/plain; charset=utf-8', webp: 'image/webp' };
const STATES = ['New', 'In progress', 'Closed'];
const PRINT_FIELDS = ['Quantity', 'Size', 'Required date', 'Artwork ready'];
const DECOR_FIELDS = ['Dimensions or estimated area', 'Preferred finish', 'Project location', 'Installation required'];
const MAX_PHOTO = 3 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const response = (body, type, status = 200) => new Response(body, {
  status, headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }
});
const json = (data, status) => response(JSON.stringify(data), 'application/json; charset=utf-8', status);
const html = (body, status) => response(body, 'text/html; charset=utf-8', status);

function sameOrigin(request, url) {
  return request.headers.get('Origin') === url.origin;
}

async function read(bucket, key) {
  const result = await bucket.get(key);
  return result ? result.json() : null;
}

function write(bucket, key, value) {
  return bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: 'application/json' } });
}

function adminPage(title, content) {
  return html(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${escape(title)} | Aone Prints</title><link rel="stylesheet" href="/assets/site.css"></head>
<body class="admin-body"><header class="site-head"><div class="wrap head-inner"><a class="brand" href="/admin/"><span class="mark" aria-hidden="true">A1</span>Aone Prints Admin</a><div class="actions"><a href="/">View website</a><form method="post" action="/admin/sign-out/"><button class="btn small outline">Sign out</button></form></div></div></header>
<main class="wrap section"><div class="admin-heading"><h1>${escape(title)}</h1></div><div class="admin-layout">${content}</div></main><script defer src="/assets/admin.js"></script></body></html>`);
}

function select(name, values, selected) {
  return `<select name="${name}" required>${values.map(([value, label]) =>
    `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select>`;
}

async function adminHome(env, url) {
  const bucket = env.BUCKET;
  const [settings, page] = await Promise.all([
    read(bucket, 'settings'), bucket.list({ prefix: 'quotes/', limit: 25, cursor: url.searchParams.get('cursor') || undefined })
  ]);
  const entries = (await Promise.all(page.objects.map(item => read(bucket, item.key)))).filter(Boolean);
  const notice = url.searchParams.has('saved') ? '<p class="admin-notice" role="status">Changes saved.</p>' : '';
  const messages = entries.map(entry => `<details data-quote data-status="${escape(entry.status)}">
<summary><span class="quote-person"><strong>${escape(entry.product)}</strong><span>${escape(entry.Name)} · ${escape(entry.reference || '')}</span></span><span class="quote-meta"><time datetime="${escape(entry.created)}">${escape(entry.created.slice(0, 10))}</time><span class="quote-badge">${escape(entry.status)}</span></span></summary>
<dl>${Object.entries(entry.fields).map(([key, val]) => `<dt>${escape(key)}</dt><dd>${escape(val)}</dd>`).join('')}</dl>
<form action="/admin/quote-status" method="post"><input type="hidden" name="id" value="${escape(entry.id)}">
<label class="field">Status${select('status', STATES.map(state => [state, state]), entry.status)}</label>
<div class="actions"><button class="btn small">Save status</button><a class="btn outline small" href="mailto:${escape(encodeURIComponent(entry.fields.Email))}?subject=${encodeURIComponent('Aone Prints quote ' + entry.reference)}">Reply by email</a></div></form>
</details>`).join('');
  const metrics = STATES.map(state => `<div><strong>${entries.filter(entry => entry.status === state).length}</strong><span>${escape(state)}</span></div>`).join('');
  const productOptions = ['printing', 'home-decor'].map(section =>
    `<optgroup label="${section === 'printing' ? 'Printing' : 'Home Décor'}">${Object.entries(PRODUCTS)
      .filter(([, product]) => product.section === section)
      .map(([id, product]) => `<option value="${id}">${escape(product.title)}</option>`).join('')}</optgroup>`).join('');
  return adminPage('Admin dashboard', `${notice}
<nav class="admin-nav" aria-label="Dashboard sections"><a href="#quotes">Quote inbox</a><a href="#products">Product catalog</a><a href="#whatsapp">WhatsApp</a></nav>
<div class="dashboard-grid">
<section id="quotes" class="admin-panel"><div class="admin-section-title"><h2>Quote inbox</h2><span>Up to 25 per page</span></div>
<div class="quote-metrics" aria-label="Quote counts on this page">${metrics}</div>
${entries.length ? `<div id="quote-filters" class="quote-filters" hidden><label class="field">Search this page<input id="quote-search" type="search" placeholder="Name, email, product or reference"></label>
<label class="field">Status${select('filter', [['', 'All statuses'], ...STATES.map(state => [state, state])])}</label></div>` : ''}
<div id="quote-list">${messages || '<p class="admin-empty">No quote requests yet.</p>'}</div>
<p id="quote-no-matches" class="admin-empty" role="status" hidden>No matching requests on this page.</p>
<div class="admin-pagination">${page.truncated ? `<a href="/admin/?cursor=${encodeURIComponent(page.cursor)}#quotes">Older requests</a>` : ''}
${url.searchParams.has('cursor') ? '<a href="/admin/#quotes">Newest requests</a>' : ''}</div></section>
<div class="dashboard-side">
<section id="products" class="form admin-panel"><h2>Product catalog</h2><p>Edit a description or update a product photo.</p><form action="/admin/product/" method="get">
<label class="field">Choose a product<select name="id" required><option value="">Select product</option>${productOptions}</select></label>
<button class="btn">Edit product</button></form></section>
<section id="whatsapp" class="form admin-panel"><div class="admin-section-title"><h2>WhatsApp</h2><span class="quote-badge ${settings?.whatsapp ? 'is-active' : ''}">${settings?.whatsapp ? 'Active' : 'Off'}</span></div>
<form action="/admin/settings" method="post"><label class="field">WhatsApp number<input name="whatsapp" type="tel" maxlength="24" value="${escape(settings?.whatsapp || '')}" placeholder="+91…"></label>
<label class="admin-check"><input type="checkbox" name="confirmed" value="yes"${settings?.whatsapp ? ' checked' : ''}> The business confirmed this number</label>
<p class="admin-hint">Clear the number to hide the website button.</p>
<button class="btn">Save WhatsApp settings</button></form></section></div></div>`);
}

async function adminProduct(bucket, id, saved) {
  if (!Object.hasOwn(PRODUCTS, id)) return html('Product not found', 404);
  const p = PRODUCTS[id];
  const [edit, photo] = await Promise.all([read(bucket, 'products/' + id), bucket.head('photos/' + id)]);
  return adminPage(p.title, `<p><a href="/admin/">Back to dashboard</a> · <a href="/${p.section}/${id}/">View product</a></p>
${saved ? '<p class="admin-notice" role="status">Changes saved.</p>' : ''}
<section class="form"><h2>Product description</h2><form method="post" action="/admin/description">
<input name="id" type="hidden" value="${id}">
<label class="field">Description<textarea name="description" required maxlength="600" rows="4">${escape(edit?.description || p.description)}</textarea></label>
<button class="btn">Save description</button></form></section>
<section class="form"><h2>Product photo</h2>
${photo ? `<img src="/product-photos/${id}" alt="${escape(p.title)}" style="max-height:220px;margin-bottom:12px">` : '<p>No real product photo uploaded.</p>'}
<form action="/admin/photo" method="post" enctype="multipart/form-data"><input name="id" type="hidden" value="${id}">
<label class="field">Upload JPEG, PNG or WebP up to 3 MB<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label>
<button class="btn">Upload photo</button></form>
${photo ? `<form class="actions" method="post" action="/admin/remove-photo"><input name="id" type="hidden" value="${id}"><button class="btn outline">Remove uploaded photo</button></form>` : ''}</section>`);
}

function validPhoto(bytes, type) {
  const view = new Uint8Array(bytes);
  const signature = (...values) => values.every((value, i) => view[i] === value);
  if (type === 'image/jpeg') return signature(255, 216, 255);
  if (type === 'image/png') return signature(137, 80, 78, 71, 13, 10, 26, 10);
  return signature(82, 73, 70, 70) && view[8] === 87 && view[9] === 69 && view[10] === 66 && view[11] === 80;
}

async function adminMutation(request, env, url) {
  if (!sameOrigin(request, url)) return html('Forbidden', 403);
  const length = Number(request.headers.get('Content-Length'));
  if (length > MAX_PHOTO + 65536) return html('Upload too large', 413);
  const form = await request.formData();
  const bucket = env.BUCKET;
  const id = String(form.get('id') || '');
  const redirect = path => Response.redirect(new URL(path, url), 303);
  if (url.pathname === '/admin/settings') {
    const number = String(form.get('whatsapp') || '').replace(/[+\s()-]/g, '');
    if (number && (!/^[1-9]\d{7,14}$/.test(number) || form.get('confirmed') !== 'yes')) {
      return html('Enter a valid international number and confirm it before saving.', 400);
    }
    await write(bucket, 'settings', { whatsapp: number });
    return redirect('/admin/?saved=1');
  }
  if (url.pathname === '/admin/quote-status') {
    const status = String(form.get('status') || '');
    if (!/^\d{13}-[a-f0-9-]{36}$/.test(id) || !STATES.includes(status)) return html('Invalid quote or status', 400);
    const key = 'quotes/' + id;
    const quote = await read(bucket, key);
    if (!quote) return html('Quote not found', 404);
    await write(bucket, key, { ...quote, status });
    return redirect('/admin/?saved=1');
  }
  if (!Object.hasOwn(PRODUCTS, id)) return html('Product not found', 404);
  if (url.pathname === '/admin/description') {
    const description = String(form.get('description') || '').trim();
    if (!description || description.length > 600) return html('Enter a description up to 600 characters.', 400);
    await write(bucket, 'products/' + id, { description });
  } else if (url.pathname === '/admin/photo') {
    const photo = form.get('photo');
    if (!(photo instanceof File) || !photo.size || photo.size > MAX_PHOTO || !PHOTO_TYPES.includes(photo.type)) {
      return html('Choose a JPEG, PNG or WebP image up to 3 MB.', 400);
    }
    const bytes = await photo.arrayBuffer();
    if (!validPhoto(bytes, photo.type)) return html('Invalid image file', 400);
    await bucket.put('photos/' + id, bytes, { httpMetadata: { contentType: photo.type } });
  } else if (url.pathname === '/admin/remove-photo') {
    await bucket.delete('photos/' + id);
  } else {
    return html('Not found', 404);
  }
  return redirect('/admin/product/?id=' + encodeURIComponent(id) + '&saved=1');
}

async function submitQuote(request, bucket, url) {
  if (!sameOrigin(request, url)) return json({ error: 'Forbidden' }, 403);
  if (Number(request.headers.get('Content-Length')) > 12000) return json({ error: 'Request too large' }, 413);
  const body = await request.text();
  if (body.length > 12000) return json({ error: 'Request too large' }, 413);
  let data;
  try { data = JSON.parse(body); } catch { return json({ error: 'Invalid request' }, 400); }
  const product = Object.values(PRODUCTS).find(item => item.title === data?.product);
  if (!product) return json({ error: 'Choose a product' }, 400);
  const projectFields = product.section === 'printing' ? PRINT_FIELDS : DECOR_FIELDS;
  const limits = { Name: 120, Email: 254, 'Additional details': 1800 };
  const fields = {};
  for (const key of ['Name', 'Email', ...projectFields, 'Additional details']) {
    const value = typeof data[key] === 'string' ? data[key].trim() : '';
    if ((!value && key !== 'Additional details') || value.length > (limits[key] || 250)) {
      return json({ error: 'Check ' + key }, 400);
    }
    if (value) fields[key] = value;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.Email)) return json({ error: 'Check your email' }, 400);
  if (product.section === 'printing' && (!/^[1-9]\d{0,8}$/.test(fields.Quantity) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fields['Required date']) ||
      !['Yes', 'No', 'In progress'].includes(fields['Artwork ready']))) return json({ error: 'Check printing details' }, 400);
  if (product.section !== 'printing' && !['Yes', 'No', 'Unsure'].includes(fields['Installation required'])) {
    return json({ error: 'Check installation details' }, 400);
  }
  const uuid = crypto.randomUUID();
  const id = (9999999999999 - Date.now()) + '-' + uuid;
  const reference = uuid.slice(0, 8).toUpperCase();
  await write(bucket, 'quotes/' + id, {
    id, reference, Name: fields.Name, product: product.title, fields, created: new Date().toISOString(), status: 'New'
  });
  return json({ reference }, 201);
}

function photoMarkup(id, product, detail) {
  const src = '/product-photos/' + id;
  const title = escape(product.title);
  if (!detail) return `<a class="card-photo" href="/${product.section}/${id}/" aria-label="View ${title}"><img src="${src}" alt="" loading="lazy" decoding="async"><span>Product photo</span></a>`;
  return `<figure class="product-figure"><button class="product-photo" type="button" aria-haspopup="dialog" aria-label="Enlarge ${title} photo"><img src="${src}" alt="${title}"></button><figcaption>Product photo · Tap or click to enlarge.</figcaption></figure><dialog id="photo-preview" aria-label="Product photo preview"><form method="dialog"><button class="btn small">Close preview</button></form><img alt=""></dialog>`;
}

async function renderCatalog(path, source, bucket) {
  const parts = path.split('/').filter(Boolean);
  const changes = await bucket.catalog();
  const detail = parts.length === 2;
  return source.replace(/<article[^>]*data-product="([a-z0-9-]+)"[^>]*>[\s\S]*?<\/article>/g, (article, id) => {
    const edit = changes['products/' + id];
    const photo = changes['photos/' + id];
    if (edit) {
      article = article.replace(/<p data-description>[\s\S]*?<\/p>/,
        () => '<p data-description>' + escape(edit.description) + '</p>');
      if (!detail) article = article.replace(/data-search="([^"]*)"/,
        (_, phrases) => 'data-search="' + phrases + ' ' + escape(edit.description.toLowerCase()) + '"');
    }
    if (photo) article = article.replace(/<div class="image-slot">[\s\S]*?<\/div>/,
      () => '<div class="image-slot">' + photoMarkup(id, PRODUCTS[id], detail) + '</div>');
    return article;
  });
}

async function staticFile(path) {
  if (!/^\/[a-z0-9./-]*$/.test(path) || path.split('/').some(part => ['.', '..'].includes(part))) return null;
  const relative = path.endsWith('/') ? path + 'index.html' : path;
  const type = TYPES[relative.split('.').at(-1)];
  if (!type) return null;
  try {
    return { type, bytes: await readFile(resolve('dist', '.' + relative)) };
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return null;
    throw error;
  }
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const bucket = env.BUCKET;
  if (['/admin/sign-in/', '/admin/sign-out/'].includes(path)) return authRoute(request, url);
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (!authorized(request)) return request.method === 'GET' ? adminRedirect(url) : html('Forbidden', 403);
    if (!bucket) return html('Storage unavailable', 503);
    if (request.method === 'POST') return adminMutation(request, env, url);
    if (request.method !== 'GET') return html('Method not allowed', 405);
    if (path === '/admin/product/') return adminProduct(bucket, url.searchParams.get('id'), url.searchParams.has('saved'));
    if (path === '/admin/' || path === '/admin') return adminHome(env, url);
    return html('Not found', 404);
  }
  if (path === '/api/quotes') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    return bucket ? submitQuote(request, bucket, url) : json({ error: 'Storage unavailable' }, 503);
  }
  if (!['GET', 'HEAD'].includes(request.method)) return html('Method not allowed', 405);
  if (path.startsWith('/product-photos/')) {
    const id = path.split('/')[2];
    if (!bucket || !Object.hasOwn(PRODUCTS, id)) return html('Not found', 404);
    const photo = await bucket.get('photos/' + id);
    return photo ? response(request.method === 'HEAD' ? null : photo.body, photo.httpMetadata.contentType) : html('Not found', 404);
  }
  if (path === '/assets/config.js' && bucket) {
    const settings = await read(bucket, 'settings').catch(() => null);
    return response('window.aoneConfig = ' + JSON.stringify({ whatsappNumber: settings?.whatsapp || '' }) + ';', 'text/javascript; charset=utf-8');
  }
  const asset = await staticFile(path);
  if (!asset) {
    if (!path.endsWith('/') && await staticFile(path + '/')) return Response.redirect(new URL(path + '/' + url.search, url), 308);
    return html('Page not found', 404);
  }
  if (request.method === 'HEAD') return response(null, asset.type);
  if (bucket && /^\/(printing|home-decor)\//.test(path) && asset.type.startsWith('text/html')) {
    try {
      return html(await renderCatalog(path, asset.bytes.toString('utf8'), bucket));
    } catch {
      return response(asset.bytes, asset.type);
    }
  }
  return response(asset.bytes, asset.type);
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (error) {
      console.error('Aone Prints request error', error.name);
      return new URL(request.url).pathname.startsWith('/api/')
        ? json({ error: 'Could not process your request' }, 503) : html('Temporarily unavailable', 503);
    }
  }
};
