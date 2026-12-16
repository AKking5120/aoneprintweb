import { productsFrom, published, paySummary, inr } from './workflow-core.js';
import { all, nextStatuses } from './workflow.js';
import { contentEditor } from './studio.js';

import { sections, link, e, shell } from './rail.js';
const box = (title, body) => `<section class="sheet"><h2>${title}</h2>${body}</section>`;
const table = (labels, rows) =>
  `<div class="scroll"><table><thead><tr>${labels
    .split('|')
    .map((x) => `<th>${x}</th>`)
    .join(
      '',
    )}</tr></thead><tbody>${rows.join('')}</tbody></table><p class="empty" ${rows.length ? 'hidden' : ''}>No matching records.</p></div>`;
const date = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
const options = (values) => [...new Set(values)].map((v) => `<option>${e(v)}</option>`).join('');
function filters(rows) {
  return `<div class="filters"><input type="search" placeholder="Search name, phone, ID…" aria-label="Search records"><select aria-label="Service"><option value="">All services</option>${options(rows.flatMap((r) => r.items.map((i) => i.title)))}</select><select aria-label="Status"><option value="">All statuses</option>${options(rows.map((r) => r.state))}</select><input type="date" aria-label="Date"></div>`;
}
function normalize(r) {
  const legacy = !r.items;
  const items = r.items || [{ title: r.product, details: r.fields }];
  return {
    ...r,
    items,
    legacy,
    customer: r.customer || { name: r.Name, email: r.fields.Email, phone: r.fields.Phone },
    state: r.order?.status || r.quotes?.at(-1)?.status || r.status || 'New',
  };
}
function records(rows, online = false, recent = false) {
  return table(
    online
      ? 'Order|Customer|Total|Pay|Status|Action'
      : 'ID|Customer|Phone|Service|Qty|' + (recent ? '' : 'Order ID|') + 'Status|Date|Action',
    rows.map((r) => {
      const { customer: c, order: o, state, items } = r;
      const url = r.legacy
        ? '/admin/?tab=inbox&id=' + encodeURIComponent(r.id)
        : '/admin/work/' + encodeURIComponent(r.id) + '/';
      const status = `<span class="pill">${e(state)}</span>`;
      const services = items.map((i) => i.title);
      const choices = o ? nextStatuses(o) : [];
      const change = choices.length
        ? `<form method="post" action="${url}"><input type="hidden" name="action" value="Change status"><input type="hidden" name="revision" value="${r.revision}"><select name="status" aria-label="Order status" required><option value="">${e(state)}</option>${options(choices)}</select><input name="reason" placeholder="Hold / cancel reason" aria-label="Reason" hidden><button>Save</button></form>`
        : status;
      return `<tr data-state="${e(state)}" data-services="${e(JSON.stringify(services))}" data-date="${new Date(Date.parse(r.created) + 19800000).toISOString().slice(0, 10)}">
 ${
   online
     ? `<td>${e(o.number)}</td><td>${e(c.name)}<br>${e(c.phone)}</td><td>${inr(o.total)}</td><td>${e(paySummary(o).status)}<br>${e(o.payments.at(-1)?.method)}</td><td>${change}</td>`
     : `<td>${e(r.reference)}</td><td>${e(c.name)}</td><td>${e(c.phone || c.email)}</td><td>${services.map(e).join(', ')}</td><td>${items.map((i) => e(i.details.Quantity || i.details.Dimensions || '—')).join(', ')}</td>${recent ? '' : `<td>${e(o?.number || '—')}</td>`}<td>${status}</td><td>${date(r.created)}</td>`
 }
 <td><a class="open" href="${url}">${recent ? 'View' : 'Open'}</a>${!recent && !o && !r.quotes?.length ? `<form method="post" action="/admin/archive" data-confirm><input type="hidden" name="id" value="${e(r.id)}"><button class="danger">Delete</button></form>` : ''}</td></tr>`;
    }),
  );
}
function analytics(data) {
  if (!data) return box('Website analytics', 'Analytics unavailable. Check the analytics migration.');
  const list = (title, key) =>
    `<div><h3>${title}</h3>${(data[key] || []).map(([label, n]) => `<div class="rank"><span>${e(label)}</span><b>${n}</b></div>`).join('') || 'No activity yet.'}</div>`;
  return box(
    'Website analytics',
    `<div class="analytics"><div>Total public page views<strong>${data.views || 0}</strong></div><div>Shop searches with results<strong>${data.hits || 0}</strong></div><div>Shop searches with no results<strong>${data.misses || 0}</strong></div>
 ${list('Most viewed pages', 'pages')}${list('Most searched topics', 'topics')}${list('Top Shop search keywords', 'words')}${list('Catalog words in searches with no results', 'missing')}</div>`,
  );
}
const metrics = (counts) =>
  `<div class="stats">${Object.entries(counts)
    .map(([key, n]) => `<div>${key}<strong>${n}</strong></div>`)
    .join('')}</div>`;
export async function dashboard(bucket, url) {
  const tab = url.searchParams.get('tab') || 'dashboard';
  if (!Object.hasOwn(sections, tab)) return new Response('Not found', { status: 404 });
  let body = url.searchParams.has('saved') ? '<p role="status">Changes saved.</p>' : '';
  if (['services', 'products'].includes(tab)) {
    const catalog = await bucket.catalog();
    const services = tab === 'services';
    const products = Object.entries(productsFrom(catalog))
      .sort(([, a], [, b]) => (a.position ?? 999) - (b.position ?? 999))
      .filter(([, p]) => !services || p.section === 'printing');
    body +=
      `<p>Publish, edit or archive catalog items. Archived items are hidden from the shop.</p><a class="open" href="/admin/work/catalog/?product=new&tab=${tab}">+ Add ${services ? 'service' : 'product'}</a>` +
      box(
        sections[tab],
        '<div class="filters"><input type="search" placeholder="Search products" aria-label="Search products"></div>' +
          table(
            'Photo|Name|Category|Description|Status|Action',
            products.map(
              ([id, p]) =>
                `<tr><td>${catalog['photos/' + id] ? `<img src="/admin/work/catalog-photo/${id}/" loading="lazy" width="66" alt="">` : '—'}</td><td>${e(p.title)}</td><td>${e(p.category)}</td><td class="desc">${e(p.description)}</td><td>${published(p) ? 'Published' : e(p.visibility)}</td><td><a class="open" href="/admin/work/catalog/?product=${id}&tab=${tab}">Edit</a> <form method="post" action="/admin/studio"><input type="hidden" name="tab" value="visibility"><input type="hidden" name="section" value="${tab}"><input type="hidden" name="id" value="${id}"><button name="visibility" value="${published(p) ? 'Archived' : 'Published'}">${published(p) ? 'Hide' : 'Publish'}</button></form></td></tr>`,
            ),
          ),
      );
  } else if (['gallery', 'designs', 'rates', 'settings'].includes(tab)) {
    body += await contentEditor(bucket, tab, url);
  } else {
    const [work, legacy] = await Promise.all([all(bucket, 'work/'), all(bucket, 'quotes/')]);
    const rows = [...work, ...legacy]
      .filter((r) => !r.archived)
      .map(normalize)
      .sort((a, b) => b.created.localeCompare(a.created));
    if (tab === 'dashboard') {
      const count = (fn) => rows.filter(fn).length;
      const done = count((r) => ['Completed', 'Closed', 'Cancelled', 'Declined'].includes(r.state));
      body +=
        '<p>Overview of customer quotations and enquiries.</p>' +
        metrics({
          'Total Enquiries': rows.length,
          'New Enquiries': count((r) => r.state === 'New'),
          'Pending Enquiries': rows.length - done,
          'Completed Enquiries': count((r) => ['Completed', 'Closed'].includes(r.state)),
        }) +
        analytics(await bucket.metrics().catch(() => null)) +
        box(
          'Recent Enquiries <span>' + link('enquiries', 'View all') + '</span>',
          records(rows.slice(0, 5), false, true),
        ) +
        '<h2>Quick Actions</h2><div class="quick">' +
        ['services', 'rates', 'designs', 'gallery', 'settings', 'orders', 'enquiries']
          .map((k) => link(k))
          .join('') +
        '<a href="/admin/work/">Order operations</a></div>';
    } else if (tab === 'customers') {
      const customers = new Map();
      for (const r of rows) {
        const c = r.customer,
          key = c.phone || c.email?.toLowerCase() || r.id;
        if (!customers.has(key)) customers.set(key, { ...c, last: r.created, n: 0 });
        const entry = customers.get(key);
        entry.n++;
        entry.email ||= c.email;
      }
      body +=
        '<p>Customers from enquiry submissions.</p>' +
        box(
          'Customers',
          table(
            'Name|Phone|Email|Enquiries|Last enquiry',
            [...customers.values()].map(
              (c) =>
                `<tr><td>${e(c.name)}</td><td>${e(c.phone)}</td><td>${e(c.email)}</td><td>${c.n}</td><td>${date(c.last)}</td></tr>`,
            ),
          ),
        );
    } else {
      const online = tab === 'online';
      const visible = online
        ? rows.filter((r) => r.order && r.source === 'Website')
        : tab === 'orders'
          ? rows.filter((r) => !r.legacy)
          : rows;
      if (tab === 'orders') {
        const count = (fn) => visible.filter(fn).length;
        body +=
          '<p>Orders are created after customer approval.</p>' +
          metrics({
            New: count((r) => r.state === 'New'),
            'Quote sent': count((r) => r.state === 'Sent'),
            Confirmed: count((r) => r.state === 'Confirmed'),
            Ready: count((r) => ['Ready for Pickup', 'Out for Delivery'].includes(r.state)),
          }) +
          '<a class="open" href="/admin/work/new/">+ Add a WhatsApp enquiry</a>';
      }
      body +=
        (online ? '<p>Confirmed orders originating from website enquiries.</p>' : '') +
        filters(visible) +
        box(sections[tab], records(visible, online)) +
        '<a href="/admin/work/">All operations and history</a>';
    }
  }
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${sections[tab]} | A-One Prints</title><link rel="icon" href="/assets/aone.svg"></head><body>${shell(tab, sections[tab], body)}</body></html>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "frame-ancestors 'none'",
      },
    },
  );
}
