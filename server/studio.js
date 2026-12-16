import { cloudEnabled, uploadImage } from './cloudinary.js';
import { productsFrom, Invalid, check, field, history } from './workflow-core.js';
import { e } from './rail.js';
import { attachment, all } from './workflow.js';

const read = async (b, k) => (await b.get(k))?.json();
const put = (b, k, v) =>
  b.put(k, JSON.stringify(v), { httpMetadata: { contentType: 'application/json' } });
const fields = {
  business: 'Business name',
  owner: 'Contact person',
  email: 'Email',
  phone: 'Phone',
  alternate: 'Alternate phone',
  address: 'Shop address',
  hours: 'Opening hours',
  announcement: 'Announcement',
  headline: 'Home headline',
  intro: 'Home description',
  shop: 'Shop photo heading',
  about: 'Shop description',
  seo: 'Home SEO title',
  description: 'Meta description',
  message: 'WhatsApp default message',
};
const defaults = {
  business: 'Aone Prints',
  email: 'aoneprints1810@gmail.com',
  phone: '+91 78084 26784',
  alternate: '+91 92059 77357',
  address: 'B-17, Harsh Vihar, Tanki Road, Meethapur, Badarpur, New Delhi – 110044',
  shop: 'Our shop & workspace',
};
const form = (tab, body) =>
  `<form method="post" enctype="multipart/form-data" action="/admin/studio"><input type="hidden" name="tab" value="${tab}">${body}</form>`;
const input = (key, label, value = '', attrs = '') =>
  `<label>${e(label)}<input name="${key}" value="${e(value)}" ${attrs}></label>`;
const select = (products, id) =>
  `<select name="product" required aria-label="Service"><option value="">Choose a service</option>${Object.entries(
    products,
  )
    .map(([k, p]) => `<option value="${k}" ${k === id ? 'selected' : ''}>${e(p.title)}</option>`)
    .join('')}</select>`;
const picker = (tab, products, id) =>
  `<form class="filters"><input type="hidden" name="tab" value="${tab}">${select(products, id)}<button>Open service</button></form>`;
const option = (key, item = {}) =>
  `<div class="option grid">${input(key, 'Name', item.name, 'required maxlength="100"')}<div>${input(key + 'Cost', 'Rate ₹', item.cost, 'required type="number" min="0" step=".01" max="1000000"')}<button type="button" data-remove class="danger">Remove</button></div></div>`;
const list = (key, title, items) =>
  `<h3>${title}</h3><div><template>${option(key)}</template>${items.map((i) => option(key, i)).join('')}</div><button type="button" data-add>+ Add ${key}</button>`;
function mediaEditor(tab, products, product, item = {}) {
  return form(
    tab,
    `<section class="sheet">${item.src ? `<img src="${e(item.src)}" height="185" alt=""><input type="hidden" name="id" value="${item.id}">` : '<h3>Add image</h3>'}
 ${tab === 'designs' ? select(products, product) : ''}
 ${input('title', 'Title', item.title, 'required maxlength="120"')}
 ${input('category', 'Category', item.category)}
 ${input('caption', 'Description', item.caption)}
 <label>Upload photo (JPEG, PNG or WebP, 1 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
 ${cloudEnabled() ? '<label><input type="checkbox" name="cloud"> Upload this file to Cloudinary</label>' : ''}
 ${input('url', 'Or paste an HTTPS image URL', item.src?.startsWith('https:') ? item.src : '', 'type="url"')}
 <button>Save image</button>${item.id ? '<button name="remove" formnovalidate class="danger">Delete image</button>' : ''}</section>`,
  );
}
export async function contentEditor(b, tab, url) {
  if (tab === 'settings') {
    const values = { ...defaults, ...(await read(b, 'site-content')) },
      settings = await read(b, 'settings');
    return `<div class="editor"><section class="sheet"><h2>Website content</h2>${form(
      tab,
      `<div id="site-fields">${Object.entries(fields)
        .map(([key, label]) =>
          input(key, label, values[key], key === 'email' ? 'type="email"' : 'maxlength="600"'),
        )
        .join('')}</div><button>Save site content</button>`,
    ).replace('<form ', '<form id="content" ')}
   <h3>Live business preview</h3><div id="preview"></div></section>
   <section class="sheet"><h2>WhatsApp</h2><form action="/admin/settings" method="post">${input('whatsapp', 'International number', settings?.whatsapp)}<label><input type="checkbox" name="confirmed" value="yes" ${settings?.whatsapp ? 'checked' : ''}> Confirm business number</label><button>Save WhatsApp</button></form></section>
   <h2>Shop photos</h2><div class="grid">${[{}, ...(await all(b, 'studio/shop/'))].map((i) => mediaEditor('shop', {}, '', i)).join('')}</div>
   <section class="sheet"><h2>Connection status</h2><p>Supabase connected · Photos stored in Supabase</p><p>Cloudinary · ${cloudEnabled() ? 'Configured' : 'Not configured'}<br>Enquiry email alerts · Not enabled</p><a class="open" href="/admin/work/settings/">Order settings & WhatsApp templates</a> <a class="open" href="/admin/work/team/">Manage staff</a>
   <details><summary>Environment variables</summary>SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, AONE_STORAGE_SECRET, ADMIN_ID, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET. Configure in Vercel. Apply SQL migrations in Supabase. Optional Cloudinary uploads use CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.</details></section></div>`;
  }
  const products = productsFrom(await b.catalog());
  const id = url.searchParams.get('product');
  const selected = Object.hasOwn(products, id) ? id : Object.keys(products)[0];
  if (tab === 'rates') {
    const cfg = (await read(b, 'rates/' + selected)) || {};
    return (
      picker(tab, products, selected) +
      `<div class="editor sheet"><h2>${e(products[selected].title)}</h2><p>Save a material rate to enable estimates on this product page.</p>${form(
        tab,
        `<input type="hidden" name="product" value="${selected}">${input('unit', 'Unit', cfg.unit || 'piece', 'required')}${input('quantities', 'Suggested quantities', cfg.quantities || '10, 50, 100')}
   <label><input type="checkbox" name="multiply" ${cfg.multiply ? 'checked' : ''}> Multiply finishing by quantity</label>
   ${list('material', 'Paper / material options', cfg.material || [{}])}${list('finishing', 'Finishing add-ons', cfg.finishing || [])}
   <p><button>Save calculator</button><button class="danger" name="reset" formnovalidate>Reset rates</button></p>`,
      )}</div>`
    );
  }
  const product = tab === 'designs' ? selected : '';
  const entries = await all(b, 'studio/' + tab + '/' + (product ? product + '/' : ''));
  return (
    (product
      ? picker(tab, products, product) +
        `<a class="open" href="/admin/work/catalog/?product=${product}">Edit service and demo visibility</a>`
      : '') +
    `<div class="grid editor">${[{}, ...entries].map((i) => mediaEditor(tab, products, product, i)).join('')}</div>`
  );
}
export async function mutate(b, data, url) {
  const id = field(data, 'id'),
    tab = field(data, 'tab');
  const go = (key, product = '') =>
    Response.redirect(
      new URL('/admin/?saved=1&tab=' + key + (product ? '&product=' + product : ''), url),
      303,
    );
  try {
    if (url.pathname === '/admin/archive') {
      check(/^(?:\d{13}-)?[a-f0-9-]{36}$/.test(id), 'Invalid record');
      const legacy = id.length > 36,
        key = (legacy ? 'quotes/' : 'work/') + id;
      const r = await read(b, key);
      check(r && !r.order && !r.quotes?.length, 'Only unquoted enquiries can be removed.');
      r.archived = true;
      if (legacy) await put(b, key, r);
      else {
        history(r, 'owner', 'Enquiry archived');
        check(await b.commit(key, r.revision, r, 'enquiries', 'owner'), 'Record changed, reload.');
      }
      return go('enquiries');
    }
    if (tab === 'visibility') {
      const products = productsFrom(await b.catalog());
      check(/^[a-z0-9-]{1,90}$/.test(id) && Object.hasOwn(products, id), 'Unknown product.');
      const p = products[id];
      const visibility = field(data, 'visibility');
      check(['Published', 'Archived'].includes(visibility), 'Invalid visibility.');
      check(
        await b.commit('products/' + id, p.revision || 0, { ...p, visibility }, 'catalog', 'owner'),
        'Product changed. Reload this page.',
      );
      return go(data.get('section') === 'services' ? 'services' : 'products');
    }
    if (tab === 'settings') {
      const values = Object.fromEntries(Object.keys(fields).map((k) => [k, field(data, k, 600)]));
      check(
        [values.phone, values.alternate].every((s) => !s || /^[+\d ()-]{7,24}$/.test(s)),
        'Check phone numbers.',
      );
      await put(b, 'site-content', values);
      return go(tab);
    }
    check(['designs', 'gallery', 'shop', 'rates'].includes(tab), 'Invalid section');
    const product = ['rates', 'designs'].includes(tab) ? field(data, 'product') : '';
    if (['rates', 'designs'].includes(tab))
      check(Object.hasOwn(productsFrom(await b.catalog()), product), 'Invalid product');
    if (tab === 'rates') {
      const key = 'rates/' + product;
      if (data.has('reset')) await b.delete(key);
      else {
        const rows = (name) =>
          data.getAll(name).map((v, i) => {
            const raw = data.getAll(name + 'Cost')[i];
            check(
              typeof v === 'string' && v.trim() && v.length <= 100 && /^\d{1,7}(\.\d{1,2})?$/.test(raw),
              'Check rate and label.',
            );
            return { name: v.trim(), cost: Number(raw) };
          });
        const material = rows('material'),
          finishing = rows('finishing');
        check(
          material.length && material.length + finishing.length <= 100,
          'Provide at least one material and up to 100 options.',
        );
        await put(b, key, {
          unit: field(data, 'unit', 50),
          quantities: field(data, 'quantities', 150),
          multiply: data.has('multiply'),
          material,
          finishing,
        });
      }
      return go(tab, product);
    }
    check(!id || /^[a-f0-9-]{36}$/.test(id), 'Invalid image');
    const uid = id || crypto.randomUUID(),
      key = 'studio/' + tab + '/' + (product ? product + '/' : '') + uid;
    const old = await read(b, key);
    check(!id || old, 'Image not found');
    if (data.has('remove')) await b.delete(key);
    else {
      const title = field(data, 'title', 120),
        category = field(data, 'category', 120),
        caption = field(data, 'caption', 600);
      const photo = await attachment(data.get('photo'));
      let src = field(data, 'url', 2000) || old?.src;
      check(title && (!photo || photo.mime.startsWith('image/')), 'Check title and image.');
      if (photo && data.has('cloud')) src = await uploadImage(photo);
      else if (photo) {
        src = '/studio-image/' + photo.id;
        await b.put(src.slice(1), Buffer.from(photo.data, 'base64'), {
          httpMetadata: { contentType: photo.mime },
        });
      }
      check(
        src &&
          ((src.startsWith('/studio-image/') && (!data.get('url') || photo)) ||
            /^https:\/\/[^/\s]+\/\S+$/i.test(src)),
        'Upload a photo or enter an HTTPS image URL.',
      );
      await put(b, key, { id: uid, title, category, caption, src });
      if (old?.src === src) return go(tab === 'shop' ? 'settings' : tab, product);
    }
    if (old?.src.startsWith('/studio-image/')) await b.delete(old.src.slice(1));
    return go(tab === 'shop' ? 'settings' : tab, product);
  } catch (err) {
    if (err instanceof Invalid) return new Response(err.message, { status: 400 });
    throw err;
  }
}
function gallery(title, items, about = '') {
  if (!items.length) return '';
  return `<section class="wrap section" data-gallery><h2>${e(title)}</h2><p>${e(about)}</p><div class="actions">${[...new Set(items.map((i) => i.category).filter(Boolean))].map((c, i) => (i ? '' : '<button class="btn small" data-category="">All</button>') + `<button class="btn small outline" data-category="${e(c)}">${e(c)}</button>`).join('')}</div><div class="cards">${items.map((i) => `<article class="card" data-kind="${e(i.category)}"><a href="${e(i.src)}" rel="noreferrer"><img loading="lazy" src="${e(i.src)}" alt="${e(i.title)}" style="width:100%;height:240px;object-fit:contain"></a><h3>${e(i.title)}</h3><p>${e(i.caption)}</p></article>`).join('')}</div></section>`;
}
export async function decorate(b, path, source) {
  const id = /^\/(?:printing|home-decor)\/([a-z0-9-]+)\/?$/.exec(path)?.[1];
  const [cfg, photos, shop, rates] = await Promise.all([
    read(b, 'site-content'),
    path === '/' ? all(b, 'studio/gallery/') : id ? all(b, 'studio/designs/' + id + '/') : [],
    path === '/' ? all(b, 'studio/shop/') : [],
    id ? read(b, 'rates/' + id) : null,
  ]);
  let extra =
    path === '/'
      ? gallery('Home Gallery', photos) + gallery(cfg?.shop || defaults.shop, shop, cfg?.about)
      : gallery('Design Templates', photos);
  if (rates) {
    extra += `<section class="wrap section"><h2>Quick cost calculator</h2><form class="form" data-estimate data-multiply="${rates.multiply}"><label>Material<select name="material">${rates.material.map((m) => `<option value="${m.cost}">${e(m.name)} · ₹${m.cost}</option>`).join('')}</select></label>
  <label>Quantity (${e(rates.unit)})<input name="qty" type="number" value="1" min="1" max="1000000" list="suggestions" required></label><datalist id="suggestions">${rates.quantities
    .split(',')
    .map((n) => `<option value="${e(n.trim())}"></option>`)
    .join('')}</datalist>
  ${rates.finishing.map((m) => `<label><input style="width:auto" type="checkbox" value="${m.cost}"> ${e(m.name)} + ₹${m.cost}</label>`).join('')}<output></output></form></section>`;
  }
  if (cfg) {
    if (path === '/') {
      if (cfg.seo) source = source.replace(/<title>.*?<\/title>/, () => `<title>${e(cfg.seo)}</title>`);
      if (cfg.description)
        source = source.replace(
          /<meta name="description"[^>]*>/,
          () => `<meta name="description" content="${e(cfg.description)}">`,
        );
      if (cfg.headline) source = source.replace(/<h1>.*?<\/h1>/, () => `<h1>${e(cfg.headline)}</h1>`);
      if (cfg.intro)
        source = source.replace(
          '<p>Complete Solution for Printing &amp; Home Decor</p>',
          () => `<p>${e(cfg.intro)}</p>`,
        );
    }
    if (cfg.announcement)
      source = source.replace(
        '<header class="site-head">',
        (s) =>
          `<div style="text-align:center;padding:8px;background:#ffcf37">${e(cfg.announcement)}</div>` +
          s,
      );
    if (cfg.email) source = source.replaceAll(defaults.email, () => e(cfg.email));
    for (const k of ['phone', 'alternate', 'address']) {
      if (!cfg[k]) continue;
      source = source.replaceAll(defaults[k], () => e(cfg[k]));
      if (k !== 'address')
        source = source.replaceAll(defaults[k].replace(/\D/g, ''), () =>
          cfg[k].replace(/\D/g, '').replace(/^(\d{10})$/, '91$1'),
        );
      else
        source = source.replace(
          /destination=[^"&]+/g,
          () => 'destination=' + encodeURIComponent(cfg.address),
        );
    }
    source = source.replace(
      '<div class="wrap footer-inner"><div>',
      (s) => s + `<p>${[cfg.business, cfg.owner, cfg.hours].filter(Boolean).map(e).join(' · ')}</p>`,
    );
  }
  return source.replace('</main>', () => extra + '</main>');
}
