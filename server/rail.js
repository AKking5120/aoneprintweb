export const sections = {
  dashboard: 'Dashboard',
  online: 'Online orders',
  orders: 'Quote orders',
  enquiries: 'Quote enquiries',
  services: 'Services',
  products: 'Shop products',
  gallery: 'Home Gallery',
  designs: 'Design Templates',
  rates: 'Price Calculator',
  customers: 'Customers',
  settings: 'Settings',
};
const icons = [
  'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  'M4 7h16v14H4z M8 10V6a4 4 0 018 0v4',
  'M5 5h14v16H5z M9 3h6v4H9z M9 12h6m-6 4h6',
  'M3 5h18v14H3z M3 6l9 7 9-7',
  'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',
  'M3 9l2-6h14l2 6H3z M5 9v12h14V9 M10 21v-7h4v7',
  'M3 3h18v18H3z M3 18l7-7 4 4 3-3 4 4 M16 7h1v1h-1z',
  'M3 3h18v6H3z M3 13h7v8H3z M14 13h7v8h-7z',
  'M5 2h14v20H5z M8 6h8 M8 11h1m3 0h1m3 0h1 M8 16h1m3 0h1m3 0h1',
  'M4 21v-3a6 6 0 0112 0v3 M6 7a4 4 0 108 0 4 4 0 10-8 0 M17 5q6 4 0 7 M18 15q4 1 3 6',
  'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-9 2v4',
];
export const e = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const link = (key, title = sections[key]) => `<a href="/admin/?tab=${key}">${title}</a>`;
export function shell(tab, title, body, workflow = false) {
  return `<link rel="stylesheet" href="/assets/desk.css"><aside class="rail"><a class="identity" href="/"><img src="/assets/aone.svg" width="62" alt="">A-ONE PRINTS</a><small>ADMIN PANEL</small><nav>${Object.entries(
    sections,
  )
    .map(
      ([key, label], i) =>
        `<a href="/admin/?tab=${key}" ${key === tab ? 'aria-current="page"' : ''}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="${icons[i]}"/></svg>${label}</a>`,
    )
    .join('')}</nav>
  <form action="/admin/work/logout/" method="post"><button>↪　Logout</button></form></aside>
  <main class="desk ${workflow ? 'work-layout' : ''}"><h1>${e(title)}</h1>${body}</main>${workflow ? '' : '<script defer src="/assets/desk.js"></script>'}`;
}
