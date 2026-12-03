import BASE_PRODUCTS from '../worker/products.json' with {type:'json'};
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const contactLinks = [
  ['Mayank Roy', '917808426784'], ['Gaurav Singh', '919205977357']
];
export const permissions = ['enquiries','quotes','orders','payments','catalog','reports'];
export const sources = ['Website','WhatsApp','Phone','Shop'];
export const orderStatuses = ['Confirmed','Artwork Approval','In Production','Ready for Pickup','Out for Delivery','Completed','On Hold','Cancelled'];
export const methods = ['Cash','UPI','Bank transfer'];
export const templates = {
  quote: 'Hello, your Aone Prints quote {reference} is ready. Review it here: {link}',
  proof: 'Please review the artwork for Aone Prints order {reference}: {link}',
  payment: 'We received your payment for Aone Prints order {reference}. {link}',
  ready: 'Your Aone Prints order {reference} is ready. {link}',
  dispatched: 'Your Aone Prints order {reference} has been dispatched. {link}'
};
export const now = () => new Date().toISOString();
export const today = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const uuid = value => /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(value || '');
export const inr = paise => new Intl.NumberFormat('en-IN',{ style:'currency',currency:'INR' }).format(paise / 100);
export const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
export const field = (form, key, max = 250) => String(form.get(key) ?? '').trim().slice(0,max);

export class Invalid extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export const check = (condition, message, status) => { if (!condition) throw new Invalid(message,status); };

export function paise(value) {
  const raw = String(value || '0');
  check(/^\d{1,8}(\.\d{1,2})?$/.test(raw), 'Enter a valid INR amount.');
  const [whole, decimal = ''] = raw.split('.');
  return Number(whole) * 100 + Number(decimal.padEnd(2,'0'));
}

export function token(kind, id, version = '') {
  if (!process.env.ADMIN_SESSION_SECRET) throw new Error('Session secret unavailable');
  return createHmac('sha256',process.env.ADMIN_SESSION_SECRET).update(JSON.stringify(['workflow',kind,id,version])).digest('base64url');
}
export function verifies(expected, supplied) {
  return typeof supplied === 'string' && expected.length === supplied.length &&
    Buffer.byteLength(supplied) === expected.length && timingSafeEqual(Buffer.from(expected),Buffer.from(supplied));
}
export const link = (kind, id, version = '') => '/' + kind + '/' + id + (version ? '/' + version : '') + '/' + token(kind,id,version) + '/';
export function history(record, actor, event, detail = '') {
  record.audit.push({ at: now(), actor, event, detail });
}
export function paySummary(order) {
  const net = order.payments.reduce((sum, pay) => sum + pay.amount * (pay.kind === 'Refund' ? -1 : 1), 0);
  return { net, balance: order.total - net, status: net >= order.total ? 'Paid'
    : net > 0 ? 'Partially Paid' : order.payments.some(p => p.kind === 'Refund') ? 'Refunded' : 'Unpaid' };
}
export function newOrder(record, quote, approval) {
  check(!record.order, 'This enquiry already has an order.',409);
  const order = {
    number: 'AP-' + record.id.replaceAll('-','').slice(0,16).toUpperCase(),
    snapshot: structuredClone(quote), total: quote.total, advance: quote.advance, status:'Confirmed',
    approval, due: quote.completion, payments:[], proofs:[], assignee:'', notes:'', dispatch:'', tracking:'',
    fulfilment: structuredClone(record.fulfilment), timeline:[{status:'Confirmed',at:now()}]
  };
  record.order = order;
  return order;
}

export function makeQuote(form, record, actor, taxes = false) {
  const quantities = form.getAll('qty');
  const rates = form.getAll('rate');
  check(quantities.length === record.items.length && rates.length === record.items.length,'Enter a rate and quantity for every item.');
  const lines = record.items.map((item,i) => {
    const quantity = Number(quantities[i]);
    check(Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 100000,'Enter a valid quantity.');
    const rate = paise(rates[i]);
    return { name: item.title, spec: item.details, quantity, rate, total: quantity * rate };
  });
  const charges = ['Printing','Design','Packing','Delivery','Installation'].map(name =>
    ({name, amount:paise(field(form,'fee-' + name))})).filter(item => item.amount);
  const sub = lines.reduce((sum,item) => sum + item.total,0) + charges.reduce((sum,item) => sum + item.amount,0);
  const discount = paise(field(form,'discount'));
  const tax = paise(field(form,'tax'));
  check(!tax || taxes,'Configure taxes in business settings before adding tax.');
  const total = sub - discount + tax;
  const advance = paise(field(form,'advance'));
  const expiry = field(form,'expiry'), completion = field(form,'completion');
  check(discount <= sub && total > 0 && total <= 100000000000 && advance <= total,'Check quote totals, discount and advance.');
  check(date(expiry) && expiry >= today() && date(completion) && completion >= today(),'Enter valid expiry and completion dates.');
  return {id:randomUUID(),version:record.quotes.length+1,status:'Draft',lines,charges,discount,tax,total,advance,expiry,completion,terms:field(form,'terms',1200),actor,at:now()};
}

export function productsFrom(changes) {
  const products = { ...BASE_PRODUCTS };
  for (const [key, edit] of Object.entries(changes)) {
    if (!key.startsWith('products/')) continue;
    const id = key.slice(9);
    if (Object.hasOwn(products,id) || (edit.title && ['printing','home-decor'].includes(edit.section))) {
      products[id] = { ...products[id], ...edit };
    }
  }
  return products;
}
export const published = product => !['Draft','Archived'].includes(product?.visibility);
