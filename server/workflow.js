import { randomUUID, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { authRoute, authorized } from './auth.js';
import { contactLinks, permissions, sources, orderStatuses, methods, templates, now, today, uuid, inr, date, field, Invalid, check, paise, token, verifies, link, history, paySummary, newOrder, makeQuote, productsFrom, published } from './workflow-core.js';

const derive = promisify(scrypt);
const prefix = '/admin/work/';
const staffCookie = '__Host-aone-staff';
const cookieAttrs = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const address = 'B-17, Harsh Vihar, Tanki Road, Meethapur, Badarpur, New Delhi – 110044';
const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'"};
const row = (label, content) => `<label class="field">${e(label)}${content}</label>`;
const input = (name, value = '', attrs = '') => `<input name="${name}" value="${e(value)}" ${attrs}>`;
const option = (value, label = value, selected = false) => `<option value="${e(value)}"${selected ? ' selected' : ''}>${e(label)}</option>`;
const select = (name, list, value = '') => `<select name="${name}">${list.map(v=>option(v,v,v===value)).join('')}</select>`;
const area = (name,value='') => `<textarea name="${name}" rows="3" maxlength="1200">${e(value)}</textarea>`;
const action = name => `<button class="btn" name="action" value="${e(name)}">${e(name)}</button>`;
const panel = (title, content) => `<section class="admin-panel work-panel"><h2>${e(title)}</h2>${content}</section>`;
const moneyInput = name => input(name,'0','type="number" min="0" max="99999999" step=".01"');
const wa = text => `<div class="actions">${contactLinks.map(([name,number])=>`<a class="btn outline" href="https://wa.me/${number}?text=${e(encodeURIComponent(text))}" rel="noreferrer">WhatsApp ${name}</a>`).join('')}</div>`;
const owner = {id:'owner',name:'Owner',permissions};
const permitted = (staff, scope) => staff.id === 'owner' || staff.permissions.includes(scope);
const read = async (bucket,key) => (await bucket.get(key))?.json() ?? null;
const redirect = (path, cookie) => new Response(null,{status:303,headers:{...headers, Location:path,...(cookie?{'Set-Cookie':cookie}:{})}});
const form = (contents, target = '', upload = false) => `<form method="post" action="${e(target)}"${upload?' enctype="multipart/form-data"':''}>${contents}</form>`;

function page(title, body, admin = false, status = 200) {
  return new Response(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)} | Aone Prints</title><link rel="icon" href="/assets/aone.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/site.css"><script defer src="/assets/workflow.js"></script></head>
<body><header class="site-head"><div class="wrap head-inner"><a class="brand" href="/"><img class="shop-logo" src="/assets/aone.svg" alt="A-One Prints" width="100" height="76"></a><nav class="actions">${admin ? `<a href="${prefix}">Operations</a><a href="/admin/">Admin</a>${form(action('Sign out'),prefix+'logout/')}` : '<a href="/quote/">Request a Quote</a><a href="/track/">Track Order</a><a href="/contact/">Contact</a>'}</nav></div></header>
<main class="wrap section work-layout"><img class="shop-logo" src="/assets/aone.svg" alt="A-One Prints" width="100" height="76"><h1>${e(title)}</h1>${body}</main></body></html>`,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}

async function who(request,bucket) {
  if (authorized(request)) return owner;
  const value = (request.headers.get('Cookie') || '').split(';').map(v=>v.trim()).find(v=>v.startsWith(staffCookie+'='))?.slice(staffCookie.length+1);
  const match = /^([a-z0-9_-]{3,40})\.(\d{10})\.([\w-]{43})$/.exec(value || '');
  if (!match || Number(match[2]) <= Date.now()/1000) return null;
  const account = await read(bucket,'team/'+match[1]);
  if (!account?.active || !verifies(token('staff',account.id,match[2]+account.hash),match[3])) return null;
  return account;
}
const authAttempts = new Map();
async function staffLogin(request,bucket) {
  const ui = message => page('Staff sign in',panel('Sign in',message+form(row('Staff ID',input('id','','required autocomplete="username" maxlength="40"')) + row('Password',input('password','','type="password" required maxlength="128" autocomplete="current-password"'))+action('Sign in'))));
  if (request.method === 'GET') return ui('<p>Use your individual staff credentials. <a href="/admin/sign-in/">Owner sign in</a></p>');
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0] || 'unknown';
  const minute = Math.floor(Date.now()/60000);
  for (const [key,value] of authAttempts) if (value.minute !== minute) authAttempts.delete(key);
  const counter = authAttempts.get(ip) || {minute,count:0};
  check(counter.count < 6 && (authAttempts.has(ip) || authAttempts.size < 1024),'Too many sign-in attempts.',429);
  counter.count++;
  authAttempts.set(ip,counter);
  const data = await request.formData();
  const id = field(data,'id',40).toLowerCase();
  const raw = field(data,'password',129);
  check(raw.length <= 128,'Invalid credentials.',401);
  const account = /^[a-z0-9_-]{3,40}$/.test(id) ? await read(bucket,'team/'+id) : null;
  const [salt, hash] = (account?.hash || '0'.repeat(32)+':'+ '0'.repeat(128)).split(':');
  const trial = Buffer.from(await derive(raw,Buffer.from(salt,'hex'),64));
  if (!timingSafeEqual(trial,Buffer.from(hash,'hex')) || !account?.active) return ui('<p role="alert">Incorrect ID or password.</p>');
  authAttempts.delete(ip);
  const expiry=String(Math.floor(Date.now()/1000)+3600);
  return redirect(prefix,`${staffCookie}=${id}.${expiry}.${token('staff',id,expiry+account.hash)}; ${cookieAttrs}; Max-Age=3600`);
}

const fileAccept = 'application/pdf,image/jpeg,image/png,image/webp';
export async function attachment(file) {
  if (!(file instanceof File) || !file.size) return null;
  check(file.size <= 1024*1024 && fileAccept.split(',').includes(file.type),'Upload a PDF, JPEG, PNG or WebP up to 1 MB.');
  const bytes = Buffer.from(await file.arrayBuffer());
  const good = {
    'application/pdf':bytes.subarray(0,5).toString()==='%PDF-',
    'image/jpeg':bytes.subarray(0,3).toString('hex')==='ffd8ff',
    'image/png':bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a',
    'image/webp':bytes.subarray(0,4).toString()==='RIFF' && bytes.subarray(8,12).toString()==='WEBP'
  };
  check(good[file.type],'The uploaded file does not match its format.');
  return {id:randomUUID(),name:file.name.slice(0,120),mime:file.type,data:bytes.toString('base64')};
}
const fileMeta = ({data,...rest})=>rest;

async function enquiryForm(bucket,selected,staff,selectedId) {
  const catalog=await bucket.catalog();
  const products=Object.entries(productsFrom(catalog)).filter(([,product])=>published(product));
  const choices = option('','Choose a product') + products.map(([id,p])=>`<option value="${id}" data-section="${p.section}" data-question="${e(p.quoteQuestion || '')}" data-required="${p.quoteRequired?'yes':'no'}"${(selectedId?id===selectedId:p.title===selected)?' selected':''}>${e(p.title)}</option>`).join('');
  const item = `<fieldset class="work-item"><legend>Item</legend>
${row('Product',`<select name="item-product" required>${choices}</select>`)}
<div class="fields" data-print>${row('Quantity',input('item-quantity','','type="number" min="1" max="100000"'))}${row('Size',input('item-size'))}${row('Material or finish',input('item-material'))}${row('Required date',input('item-date','','type="date"'))}</div>
<div class="fields" data-decor>${row('Finish',input('item-finish'))}${row('Dimensions or approximate area',input('item-area'))}${row('Site location',input('item-site'))}${row('Installation requested?',select('item-install',['No','Yes','Unsure']))}</div>
<div data-extra>${row('Product-specific details',input('item-extra','','maxlength="250"'))}</div>
${row('Artwork (optional, up to 1 MB)',`<input type="file" name="item-artwork" accept="${fileAccept}">`)}
<button type="button" class="btn outline small" data-remove hidden>Remove item</button></fieldset>`;
  return form(panel('Your details',`<div class="fields">${row('Customer name',input('name','','required maxlength="120" autocomplete="name"'))}${row('Mobile number',input('phone','','type="tel" required maxlength="22" autocomplete="tel"'))}${row('Email (optional)',input('email','','type="email" maxlength="254" autocomplete="email"'))}${row('Preferred contact',select('contact',['WhatsApp','Phone','Email']))}${staff?row('Enquiry source',select('source',sources.slice(1),'WhatsApp')):''}</div>`) +
    panel('Items',`<div id="work-items">${item}</div><template id="work-item-template">${item}</template><button class="btn outline" type="button" id="add-work-item" hidden>Add another item</button>`) +
    panel('Fulfilment',`${row('Pickup or delivery',select('fulfilment',['Shop pickup','Delivery request']))}<div data-delivery>${row('Delivery address',area('delivery'))}</div>${row('Notes (optional)',area('notes'))}<p><label><input type="checkbox" name="art-help" class="work-check"> I need help with artwork</label></p>`) +
    action(staff?'Save enquiry':'Send quote request'),'',true);
}

async function createEnquiry(request,bucket,staff) {
  if (staff) check(permitted(staff,'enquiries'),'Permission denied.',403);
  const data=await request.formData();
  const name=field(data,'name',120), phone=field(data,'phone',22).replace(/[\s()-]/g,'');
  const email=field(data,'email',254), contact=field(data,'contact');
  check(name && /^\+?\d{10,15}$/.test(phone),'Enter a name and valid mobile number.');
  check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email address.');
  check(['Phone','WhatsApp','Email'].includes(contact) && (contact!=='Email'||email),'Choose an available contact method.');
  const selection=data.getAll('item-product'), catalog=productsFrom(await bucket.catalog());
  check(selection.length>=1 && selection.length<=5,'Choose between one and five products.');
  const files=[];
  const items=[];
  const values = name => data.getAll('item-'+name).map(v=>String(v).trim().slice(0,250));
  const providedFiles=data.getAll('item-artwork');
  for (const [i,id] of selection.entries()) {
    check(Object.hasOwn(catalog,id) && published(catalog[id]),'Choose an available product.');
    const p=catalog[id];
    let details;
    if (p.section==='printing') {
      const quantity=values('quantity')[i], size=values('size')[i], required=values('date')[i];
      check(/^\d{1,6}$/.test(quantity||'') && Number(quantity)>0 && Number(quantity)<=100000 && size && date(required),'Printing requires quantity, size and a valid required date.');
      details={Quantity:quantity,Size:size,Material:values('material')[i]||'', 'Required date':required};
      if (p.rawCard) details['Raw card']='Yes';
    } else {
      const area=values('area')[i], site=values('site')[i], install=values('install')[i];
      check(area && site && ['No','Yes','Unsure'].includes(install),'Décor requires dimensions, site location and installation preference.');
      details={Finish:values('finish')[i]||'',Dimensions:area,Site:site,Installation:install};
    }
    const extra=values('extra')[i]||'';
    check(!p.quoteRequired||extra,'Enter '+(p.quoteQuestion||'the product-specific details')+'.');
    if (p.quoteQuestion) details['Additional requirement']=p.quoteQuestion+': '+extra;
    const file=await attachment(providedFiles[i]);
    if (file) files.push(file);
    items.push({product:id,title:p.title,section:p.section,details,artwork:file?fileMeta(file):null});
  }
  check(files.reduce((sum,f)=>sum+f.data.length,0)<2800000,'Upload up to 2 MB of artwork per enquiry.');
  const fulfilment=field(data,'fulfilment'), delivery=field(data,'delivery',1200);
  check(fulfilment==='Shop pickup' || fulfilment==='Delivery request' && delivery,'Provide a delivery address for delivery requests.');
  const source=staff?field(data,'source'):'Website';
  check(sources.includes(source),'Invalid enquiry source.');
  const id=randomUUID();
  const record={id,reference:'EN-'+id.replaceAll('-','').slice(0,16).toUpperCase(),created:now(),source,customer:{name,phone,email,contact},
    items,fulfilment:{type:fulfilment,address:fulfilment==='Delivery request'?delivery:''},
    artworkHelp:data.has('art-help'),notes:field(data,'notes',1200),quotes:[],order:null,audit:[]};
  history(record,staff?.id||'customer','Enquiry created');
  check(await bucket.commit('work/'+id,0,record,staff?'enquiries':'guest',staff?.id||'customer',files),'Retry submission.',409);
  return staff ? redirect(prefix+id+'/') : page('Quote request received',panel(record.reference,`<p>The shop will review your requirements and send a quote. Keep this enquiry reference for follow-up.</p>${wa('Hello Aone Prints, I’m following up on enquiry '+record.reference+'.')}`),false,201);
}

function quoteView(q) {
  return `<div class="work-scroll"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit rate</th><th>Total</th></tr></thead><tbody>${q.lines.map(item=>`<tr><td>${e(item.name)}</td><td>${item.quantity}</td><td>${inr(item.rate)}</td><td>${inr(item.total)}</td></tr>`).join('')}</tbody></table></div>
<dl class="work-dl">${q.charges.map(item=>`<dt>${e(item.name)}</dt><dd>${inr(item.amount)}</dd>`).join('')}<dt>Discount</dt><dd>${inr(q.discount)}</dd><dt>Tax</dt><dd>${inr(q.tax)}</dd><dt>Total</dt><dd>${inr(q.total)}</dd><dt>Required advance</dt><dd>${inr(q.advance)}</dd><dt>Balance after advance</dt><dd>${inr(q.total-q.advance)}</dd><dt>Expires</dt><dd>${e(q.expiry)}</dd><dt>Estimated completion</dt><dd>${e(q.completion)}</dd></dl><p class="work-notes">${e(q.terms)}</p>${q.lines.some(x=>x.spec?.['Raw card'] === 'Yes')?'<p>Raw card price only. Printing and packing cost extra.<br>केवल कच्चे कार्ड का मूल्य। छपाई और पैकिंग का शुल्क अलग है।</p>':''}`;
}
const customerStatus = q => q.status === 'Sent' && q.expiry < today() ? 'Expired' : q.status;
const print = '<button class="btn outline" type="button" data-print-page>Print</button>';
const refHeader = reference => `<p class="work-ref">${e(reference)}</p>`;
const quoteForm = (record,taxes) => form(record.items.map(item=>`<fieldset><legend>${e(item.title)}</legend><div class="fields">${row('Quantity',input('qty',item.details.Quantity||1,'type="number" min="1" max="100000" required'))}${row('Unit rate (₹)',moneyInput('rate'))}</div></fieldset>`).join('')+
  `<div class="fields">${['Printing','Design','Packing','Delivery','Installation'].map(f=>row(f+' charge (₹)',moneyInput('fee-'+f))).join('')}${row('Discount (₹)',moneyInput('discount'))}${taxes?row('Tax (₹)',moneyInput('tax')):''}${row('Required advance (₹)',moneyInput('advance'))}${row('Expiry',input('expiry','','type="date" required'))}${row('Estimated completion',input('completion','','type="date" required'))}</div>${row('Terms',area('terms'))}${action('Save quote draft')}`);

function orderView(record) {
  const order=record.order, balance=paySummary(order);
  return `${refHeader(order.number)}<dl class="work-dl"><dt>Status</dt><dd>${e(order.status)}</dd><dt>Estimated ready date</dt><dd>${e(order.due)}</dd><dt>Payment</dt><dd>${balance.status}</dd><dt>Total</dt><dd>${inr(order.total)}</dd><dt>Net received</dt><dd>${inr(balance.net)}</dd><dt>Remaining</dt><dd>${inr(balance.balance)}</dd></dl>
<p>${order.fulfilment.type==='Shop pickup'?`<strong>Shop pickup</strong><br>${e(address)}<br>${e(order.pickup || 'Contact the shop before collecting your order.')}`:`<strong>Delivery</strong><br>${e(order.fulfilment.address)}<br>${e(order.dispatch)} ${e(order.tracking)}`}</p>
<ol class="work-timeline">${order.timeline.map(event=>`<li><strong>${e(event.status)}</strong> <time datetime="${e(event.at)}">${e(event.at.slice(0,10))}</time></li>`).join('')}</ol>`;
}
const transitions = {
  Confirmed:['Artwork Approval','In Production'], 'Artwork Approval':['In Production'],
  'In Production':['Ready for Pickup','Out for Delivery'], 'Ready for Pickup':['Completed'], 'Out for Delivery':['Completed']
};
export function nextStatuses(order) {
  if (['Completed','Cancelled'].includes(order.status)) return [];
  if (order.status==='On Hold') return [order.resume,'Cancelled'];
  return [...(transitions[order.status]||[]).filter(s=>s==='Artwork Approval'?order.proofs.length>0:
    s==='Ready for Pickup'?order.fulfilment.type==='Shop pickup':
    s==='Out for Delivery'?order.fulfilment.type!=='Shop pickup':
    s==='In Production'?order.proofs.length===0||order.proofs.at(-1).state==='Approved':true),'On Hold','Cancelled'];
}

async function recordView(bucket,record,staff,url) {
  const settings=await read(bucket,'workflow-settings');
  const message = (type,reference,path) => {
    const content=(settings?.templates?.[type]||templates[type]).replaceAll('{reference}',reference).replaceAll('{link}',new URL(path,url).href);
    const phone=record.customer.phone.replace(/^\+/,'');
    const normalized=phone.length===10?'91'+phone:phone;
    return `<details><summary>Preview WhatsApp message</summary>${row('Message',area('message',content))}<a class="btn small" data-wa-customer href="https://wa.me/${e(normalized)}?text=${e(encodeURIComponent(content))}" rel="noreferrer">Open WhatsApp</a></details>`;
  };
  const current=record.quotes.at(-1), order=record.order;
  const quotePanels=record.quotes.map(q=>{
    const share=q.status!=='Draft' ? link('quote-review',record.id,q.id) : '';
    return `<details ${q===current?'open':''}><summary>Version ${q.version} · ${e(customerStatus(q))}</summary>${quoteView(q)}${print}
${share ? ` <a class="btn outline" href="${share}">Customer quote</a>${message('quote',record.reference,share)}` : ''}
${q===current && !order && permitted(staff,'quotes') && q.status==='Draft' ? form(input('version',q.id,'type="hidden"')+action('Mark sent')) : ''}
${q===current && !order && permitted(staff,'orders') && ['Draft','Sent'].includes(q.status) ? form(input('version',q.id,'type="hidden"')+row('How was the quote approved?',input('approval','','required maxlength="250"'))+ action('Create order manually')) : ''}</details>`;
  }).reverse().join('');
  const paymentList=order?.payments.map(p=>`<li>${e(p.kind)} ${inr(p.amount)} · ${e(p.method)} · ${e(p.date)} · ${e(p.actor)} <a href="${prefix}${record.id}/receipt/${p.id}/">Receipt</a></li>`).join('')||'<li>No payments recorded.</li>';
  const proofs=order?.proofs.map(p=>`<li>${e(p.file.name)} · ${e(p.state)} <a href="${prefix}${record.id}/file/${p.file.id}/">Download</a> · <a href="${link('proof',record.id,p.id)}">Customer proof</a>${p.note?`<p>${e(p.note)}</p>`:''}${message('proof',order.number,link('proof',record.id,p.id))}</li>`).join('')||'<li>No artwork proofs.</li>';
  const track=order ? link('track',record.id) : '';
  return page(order?.number || record.reference,`<p><a href="${prefix}">Back to operations</a></p>
<div class="work-columns">${panel('Customer',`<p><strong>${e(record.customer.name)}</strong><br>${e(record.customer.phone)}<br>${e(record.customer.email)}<br>${e(record.customer.contact)} · ${e(record.source)} · ${e(record.fulfilment.type)}</p><p>${e(record.fulfilment.address)}<br>${e(record.notes)}${record.artworkHelp?'<br>Artwork help requested.':''}</p>`)}
${panel('Enquiry items',record.items.map(i=>`<details><summary>${e(i.title)}</summary><dl class="work-dl">${Object.entries(i.details).map(([k,v])=>`<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl>${i.artwork?`<a href="${prefix}${record.id}/file/${i.artwork.id}/">Download submitted artwork</a>`:''}</details>`).join(''))}</div>
${(permitted(staff,'quotes')||permitted(staff,'orders')||staff.id==='owner')?panel('Quote versions',quotePanels+(order||!permitted(staff,'quotes')?'':`<details><summary>${current?'Prepare a revision':'Prepare itemised quote'}</summary>${quoteForm(record,settings?.taxes)}</details>`)):''}
${order ? panel('Order summary',orderView(record)+`<p>Approval: ${e(order.approval)}</p>${print} <a class="btn outline" href="${track}">Private tracking page</a>${message(order.status==='Out for Delivery'?'dispatched':'ready',order.number,track)}`):''}
${order && permitted(staff,'orders') ? panel('Production & fulfilment',form(`<div class="fields">${row('Next status',select('status',['',...nextStatuses(order)]))}${row('Reason (required on hold or cancellation)',input('reason'))}${row('Assigned to',input('assignee',order.assignee))}${row('Due date',input('due',order.due,'type="date" required'))}${row('Dispatch date',input('dispatch',order.dispatch,'type="date"'))}${row('Tracking information',input('tracking',order.tracking))}${row('Pickup instructions',input('pickup',order.pickup))}</div>${row('Internal notes',area('internal',order.notes))}${action('Save production update')}`)+
`<h3>Artwork proofs</h3><ul>${proofs}</ul>`+ (['Confirmed','Artwork Approval'].includes(order.status)?form(row('Upload private proof (PDF or image up to 1 MB)',`<input type="file" name="proof" accept="${fileAccept}" required>`)+action('Upload proof'),'',true):'')):''}
${order && permitted(staff,'payments') ? panel('Payments & receipts',`<ul>${paymentList}</ul>${message('payment',order.number,track)}`+form(`<div class="fields">${row('Amount (₹)',moneyInput('amount'))}${row('Date',input('date',today(),'type="date" required'))}${row('Method',select('method',methods))}${row('Reference',input('reference'))}</div><div class="actions">${action('Record payment')}${staff.id==='owner'?action('Record refund'):''}</div>`)):''}
${panel('Activity',`<ol class="work-timeline">${record.audit.slice().reverse().map(a=>`<li>${e(a.event)} · ${e(a.actor)} · <time datetime="${e(a.at)}">${e(a.at.replace('T',' ').slice(0,16))} UTC</time>${a.detail?' · '+e(a.detail):''}</li>`).join('')}</ol>`)}`,true);
}

async function updateRecord(request,bucket,record,staff) {
  const data=await request.formData(), act=field(data,'action');
  const order=record.order, q=record.quotes.at(-1);
  let scope, detail='', files=[];
  if (act==='Change status') {
    check(field(data,'status'),'Choose a new status.');
    check(order && String(record.revision)===field(data,'revision'),'Reload this order.',409);
    for (const [name,key] of Object.entries({due:'due',dispatch:'dispatch',assignee:'assignee',tracking:'tracking',pickup:'pickup',internal:'notes'})) data.set(name,order[key]||'');
  }
  if (act==='Save quote draft') {
    scope='quotes'; check(!order,'Order has already been created.',409);
    const settings=await read(bucket,'workflow-settings');
    const next=makeQuote(data,record,staff.id,settings?.taxes);
    if (q?.status==='Sent') q.status='Expired';
    record.quotes.push(next); detail='Version '+next.version;
  } else if (act==='Mark sent') {
    scope='quotes'; check(!order && q?.id===field(data,'version') && q.status==='Draft' && q.expiry>=today(),'This quote can no longer be sent.',409);
    q.status='Sent'; detail='Version '+q.version;
  } else if (act==='Create order manually') {
    scope='orders';
    check(permitted(staff,scope),'Permission denied.',403);
    if (order) return redirect(prefix+record.id+'/');
    check(q?.id===field(data,'version') && ['Draft','Sent'].includes(q.status) && q.expiry>=today(),'Choose the current valid quote.');
    detail=field(data,'approval'); check(detail,'Record how the customer approved.');
    q.status='Accepted'; newOrder(record,q,detail).pickup=(await read(bucket,'workflow-settings'))?.pickup||'';
  } else if (act==='Save production update'||act==='Change status') {
    scope='orders'; check(order,'Order does not exist.',404);
    const status=field(data,'status'), reason=field(data,'reason'), due=field(data,'due'), dispatch=field(data,'dispatch');
    check(date(due) && (!dispatch || date(dispatch)),'Enter valid dates.');
    check(!status || nextStatuses(order).includes(status),'This status change is unavailable.',409);
    check(!['On Hold','Cancelled'].includes(status)||reason,'A reason is required.');
    if (status) {
      if (status==='On Hold') order.resume=order.status;
      order.status=status; order.timeline.push({status,at:now()});
      detail=status+(reason?' — '+reason:'');
    }
    Object.assign(order,{due,dispatch,assignee:field(data,'assignee'),tracking:field(data,'tracking'),pickup:field(data,'pickup'),notes:field(data,'internal',1200)});
  } else if (act==='Upload proof') {
    scope='orders'; check(order && ['Confirmed','Artwork Approval'].includes(order.status),'Artwork approval is unavailable.');
    const upload=await attachment(data.get('proof')); check(upload,'Choose a proof file.');
    const proof={id:randomUUID(),file:fileMeta(upload),state:'Awaiting approval',at:now()};
    order.proofs.push(proof); files=[upload];
    if (order.status==='Confirmed') {
      order.status='Artwork Approval'; order.timeline.push({status:order.status,at:now()});
    }
  } else if (act==='Record payment' || act==='Record refund') {
    const refund=act==='Record refund'; scope=refund?'refunds':'payments';
    check(order,'Order does not exist.',404);
    const amount=paise(field(data,'amount')), day=field(data,'date'), method=field(data,'method');
    const summary=paySummary(order);
    check(amount>0 && amount<=(refund?summary.net:summary.balance) && date(day) && day<=today() && methods.includes(method),'Check the amount, payment date and method.');
    order.payments.push({id:randomUUID(),kind:refund?'Refund':'Payment',amount,date:day,method,reference:field(data,'reference'),actor:staff.id,at:now()});
    detail=inr(amount);
  } else throw new Invalid('Unknown action.');
  check(permitted(staff,scope),'Permission denied.',403);
  history(record,staff.id,act,detail);
  check(await bucket.commit('work/'+record.id,record.revision,record,scope,staff.id,files),'This record changed. Reload and try again.',409);
  return redirect(act==='Change status'?'/admin/?tab=online&saved=1':prefix+record.id+'/');
}

async function privateView(request,bucket,parts) {
  const [kind,id,v,supplied] = parts;
  const version=kind==='track'?'':v;
  check(parts.length===(kind==='track'?3:4) && uuid(id) && (kind==='track'||uuid(version)) &&
    verifies(token(kind,id,version),kind==='track'?v:supplied),'Link not found.',404);
  let record=await read(bucket,'work/'+id);
  check(record,'Link not found.',404);
  if (kind==='track') {
    check(record.order && request.method==='GET','Link not found.',404);
    return page('Track Order',panel('Order update',orderView(record)+wa('Hello Aone Prints, I’m following up on order '+record.order.number+'.')));
  }
  if (kind==='quote-review') {
    let quote=record.quotes.find(q=>q.id===version);
    check(quote && quote.status!=='Draft','Link not found.',404);
    if (request.method==='POST') {
      const decision=field(await request.formData(),'action');
      check(['Accept quote','Decline quote'].includes(decision),'Choose a response.');
      for (let retry=0; retry<3; retry++) {
        quote=record.quotes.find(q=>q.id===version);
        if (record.order && quote.status==='Accepted' && decision==='Accept quote') return redirect(link('track',id));
        if (quote.status==='Declined' && decision==='Decline quote') break;
        check(!record.order && quote===record.quotes.at(-1) && customerStatus(quote)==='Sent','This version is no longer available for approval.',409);
        quote.status=decision==='Accept quote'?'Accepted':'Declined';
        if (decision==='Accept quote') newOrder(record,quote,'Customer approved version '+quote.version+' via private quote link').pickup=(await read(bucket,'workflow-settings'))?.pickup||'';
        history(record,'customer',quote.status+' quote','Version '+quote.version);
        if (await bucket.commit('work/'+id,record.revision,record,'customer','customer')) {
          if (record.order) return redirect(link('track',id));
          break;
        }
        record=await read(bucket,'work/'+id);
        if (retry===2) throw new Invalid('The quote changed. Reload and try again.',409);
      }
    }
    return page('Aone Prints Quote',panel(record.reference+' · Version '+quote.version,`<p>Status: ${e(customerStatus(quote))}</p>${quoteView(quote)}
${print}${quote.status==='Accepted'&&record.order ? ` <a class="btn" href="${link('track',id)}">Track order</a>` : ''}
${customerStatus(quote)==='Sent' && quote===record.quotes.at(-1) ? form('<div class="actions">'+action('Accept quote')+action('Decline quote')+'</div>') : ''}
${wa('Hello Aone Prints, I have a question about '+record.reference+' version '+quote.version+'.')}`));
  }
  const order=record.order;
  const proof=order?.proofs.find(p=>p.id===version);
  check(proof,'Link not found.',404);
  if (kind==='proof-file') {
    check(request.method==='GET','Link not found.',404);
    return download(bucket,id,proof.file.id);
  }
  if (request.method==='POST') {
    const data=await request.formData(), act=field(data,'action');
    check(['Approve artwork','Request changes'].includes(act),'Choose an artwork response.');
    check(order.status==='Artwork Approval' && proof===order.proofs.at(-1) && proof.state==='Awaiting approval','This proof is no longer awaiting a response.',409);
    const changes=field(data,'changes',1200);
    check(act==='Approve artwork'||changes,'Describe the changes you need.');
    proof.state=act==='Approve artwork'?'Approved':'Changes requested'; proof.note=changes; proof.answered=now();
    history(record,'customer',proof.state,'Artwork proof');
    check(await bucket.commit('work/'+id,record.revision,record,'customer','customer'),'Proof changed. Reload and try again.',409);
    return redirect(link('proof',id,version));
  }
  return page('Artwork approval',panel(order.number,`<p>${e(proof.state)}</p><p><a class="btn outline" href="${link('proof-file',id,version)}">Download artwork proof</a></p>${proof.note?`<p>${e(proof.note)}</p>`:''}
${order.status==='Artwork Approval'&&proof===order.proofs.at(-1)&&proof.state==='Awaiting approval'?form(row('Requested changes',area('changes'))+'<div class="actions">'+action('Approve artwork')+action('Request changes')+'</div>'):''}`));
}

async function download(bucket,id,fileId) {
  const file=await read(bucket,'workfile/'+id+'/'+fileId);
  check(file && fileAccept.split(',').includes(file.mime),'File not found.',404);
  return new Response(Buffer.from(file.data,'base64'),{headers:{...headers,'Content-Type':file.mime,
    'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}});
}

export async function all(bucket,prefix) {
  const out=[];
  let cursor;
  do {
    const list=await bucket.list({prefix,limit:75,cursor});
    out.push(...(await Promise.all(list.objects.map(o=>read(bucket,o.key)))).filter(Boolean));
    cursor=list.truncated?list.cursor:null;
  } while(cursor);
  return out;
}

function filtered(records,url) {
  const p=url.searchParams;
  const query=(p.get('q')||'').toLowerCase().slice(0,120);
  return records.filter(r=>{
    const haystack=[r.reference,r.order?.number,r.customer.name,r.customer.phone,...r.items.map(i=>i.title)].join(' ').toLowerCase();
    const day=r.created.slice(0,10);
    return haystack.includes(query)&&(!p.get('source')||r.source===p.get('source'))&&
      (!p.get('status')||r.order?.status===p.get('status'))&&(!p.get('payment')||r.order && paySummary(r.order).status===p.get('payment'))&&
      (!p.get('from')||day>=p.get('from'))&&(!p.get('to')||day<=p.get('to'));
  }).sort((a,b)=>b.created.localeCompare(a.created));
}

function csv(rows) {
  const escape = value => {
    let s=String(value??'');
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return rows.map(row=>row.map(escape).join(',')).join('\r\n');
}

async function home(bucket,staff,url) {
  const canView=staff.permissions.some(p=>['enquiries','quotes','orders','payments','reports'].includes(p));
  const records=canView?filtered(await all(bucket,'work/'),url):[];
  const counts=[
    ['New enquiries',r=>!r.quotes.length], ['Awaiting approval',r=>r.quotes.at(-1)&&customerStatus(r.quotes.at(-1))==='Sent'],
    ['Advances pending',r=>r.order&&paySummary(r.order).net<r.order.advance],
    ['Due within 7 days',r=>r.order&&!['Completed','Cancelled'].includes(r.order.status)&&r.order.due<=new Date(Date.now()+604800000).toISOString().slice(0,10)],
    ['In production',r=>r.order?.status==='In Production'], ['Ready or dispatched',r=>['Ready for Pickup','Out for Delivery'].includes(r.order?.status)]
  ];
  const query=url.searchParams;
  const report=permitted(staff,'reports');
  const exportType=query.get('export');
  if (exportType) {
    check(report,'Permission denied.',403);
    const rows=exportType==='payments' ? [['Order','Date','Type','Amount INR','Method','Reference','Staff'],...records.flatMap(r=>r.order?.payments.map(p=>[r.order.number,p.date,p.kind,p.amount/100,p.method,p.reference,p.actor])||[])]
      : exportType==='orders'? [['Order','Customer','Phone','Status','Payment status','Total INR','Balance INR','Due'],...records.filter(r=>r.order).map(r=>[r.order.number,r.customer.name,r.customer.phone,r.order.status,paySummary(r.order).status,r.order.total/100,paySummary(r.order).balance/100,r.order.due])]
      : [['Enquiry','Received','Customer','Phone','Source','Products'],...records.map(r=>[r.reference,r.created,r.customer.name,r.customer.phone,r.source,r.items.map(i=>i.title).join(', ')])];
    check(['orders','payments','enquiries'].includes(exportType),'Unknown export.');
    return new Response(csv(rows),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="${exportType}.csv"`}});
  }
  const accepted=records.filter(r=>r.quotes.some(q=>q.status==='Accepted')).length;
  const decided=records.filter(r=>r.quotes.some(q=>['Accepted','Declined','Sent','Expired'].includes(q.status))).length;
  const exportLinks=report?['enquiries','orders','payments'].map(k=>{
    const q=new URLSearchParams(query);q.set('export',k);
    return `<a class="btn outline small" href="?${e(q)}">Export ${k}</a>`;
  }).join(''):'';
  const pageNum=Math.max(1,Math.trunc(Number(query.get('page'))||1));
  const shown=records.slice((pageNum-1)*30,pageNum*30);
  const pageLink=(p,label)=>{const q=new URLSearchParams(query);q.set('page',p);return `<a href="?${e(q)}">${label}</a>`;};
  return page('Quote & order operations',`<div class="actions">${permitted(staff,'enquiries')?`<a class="btn" href="${prefix}new/">New manual enquiry</a>`:''}${permitted(staff,'catalog')?`<a class="btn outline" href="${prefix}catalog/">Catalog</a>`:''}${staff.id==='owner'?`<a class="btn outline" href="${prefix}team/">Manage staff</a><a class="btn outline" href="${prefix}settings/">Business settings</a>`:''}</div>
${canView?`<div class="work-metrics">${counts.map(([label,test])=>`<div><strong>${records.filter(test).length}</strong><span>${label}</span></div>`).join('')}</div>
${panel('Find enquiries & orders',`<form method="get"><div class="fields">${row('Search',input('q',query.get('q'),'type="search" placeholder="Number, name, phone or product"'))}
${row('Source',select('source',['',...sources],query.get('source')||''))}${row('Order status',select('status',['',...orderStatuses],query.get('status')||''))}
${row('Payment status',select('payment',['','Unpaid','Partially Paid','Paid','Refunded'],query.get('payment')||''))}
${row('From enquiry date',input('from',query.get('from'),'type="date"'))}${row('To enquiry date',input('to',query.get('to'),'type="date"'))}</div><button class="btn">Filter</button></form>
<div class="work-scroll"><table><thead><tr><th>Reference</th><th>Customer</th><th>Source</th><th>Status</th><th>Payment</th></tr></thead><tbody>${shown.map(r=>`<tr><td><a href="${prefix}${r.id}/">${e(r.order?.number||r.reference)}</a></td><td>${e(r.customer.name)}</td><td>${e(r.source)}</td><td>${e(r.order?.status||(r.quotes.at(-1)?customerStatus(r.quotes.at(-1)):'New'))}</td><td>${r.order?paySummary(r.order).status:'—'}</td></tr>`).join('')}</tbody></table></div>
${!shown.length?'<p>No matching enquiries or orders.</p>':''}<div class="actions">${pageNum>1?pageLink(pageNum-1,'Previous'):''}${pageNum*30<records.length?pageLink(pageNum+1,'Next'):''}</div>`)}
${report?panel('Report for selected enquiries',`<p>Quote acceptance: ${decided?Math.round(accepted/decided*100):0}% · Completed orders: ${records.filter(r=>r.order?.status==='Completed').length}</p>
<p>Net payments: ${inr(records.reduce((n,r)=>n+(r.order?paySummary(r.order).net:0),0))} · Outstanding: ${inr(records.reduce((n,r)=>n+(r.order?paySummary(r.order).balance:0),0))}</p>
<p>${sources.map(s=>s+': '+records.filter(r=>r.source===s).length).join(' · ')}</p><div class="actions">${exportLinks}</div>`):''}`:''}`,true);
}

async function setup(request,bucket,staff,areaName,url) {
  const isTeam=areaName==='team', isCatalog=areaName==='catalog';
  check(isCatalog?permitted(staff,'catalog'):staff.id==='owner','Permission denied.',403);
  if (request.method==='POST') {
    const data=await request.formData();
    let key,value,scope,files=[];
    if (isTeam) {
      scope='team';
      const id=field(data,'id',40).toLowerCase(), password=field(data,'password',129), name=field(data,'name',100);
      check(/^[a-z0-9_-]{3,40}$/.test(id) && !['owner','customer'].includes(id) && name,'Enter a valid staff ID and name.');
      key='team/'+id;
      const existing=await read(bucket,key);
      check((existing&&!password)||(password.length>=12&&password.length<=128),'Use a password of 12–128 characters.');
      let hash=existing?.hash;
      if (password) {const salt=randomBytes(16);hash=salt.toString('hex')+':'+Buffer.from(await derive(password,salt,64)).toString('hex');}
      value={id,name,hash,active:data.has('active'),permissions:data.getAll('permission').filter(p=>permissions.includes(p))};
      check(await bucket.commit(key,existing?.revision||0,value,scope,staff.id),'Account changed. Retry.',409);
    } else {
      if (isCatalog) {
        scope='catalog';
        const existingId=field(data,'product');
        const catalog=productsFrom(await bucket.catalog());
        const title=field(data,'title',120), category=field(data,'category',90);
        const id=existingId || field(data,'slug') || title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90);
        check(/^[a-z0-9-]{1,90}$/.test(id) && !['new','constructor'].includes(id) && (existingId?Object.hasOwn(catalog,id):!Object.hasOwn(catalog,id)),'Choose a valid and unique product.');
        const section=catalog[id]?.section || field(data,'section');
        key='products/'+id;
        value={title,category,section,position:field(data,'position')?Number(field(data,'position')):null,
          longDescription:field(data,'longDescription',1200),replaceDemo:data.has('replaceDemo'),description:field(data,'description',600),visibility:field(data,'visibility'),
          starting:field(data,'starting')?paise(field(data,'starting')):null,rawCard:data.has('raw-card'),
          quoteQuestion:field(data,'quote-question',90),quoteRequired:data.has('quote-required')};
        check((value.position===null||Number.isInteger(value.position)&&value.position>=0&&value.position<=9999) && title && category && value.description && ['printing','home-decor'].includes(section)
          && ['Draft','Published','Archived'].includes(value.visibility) && (!value.quoteRequired||value.quoteQuestion),'Check product details.');
        const photo=await attachment(data.get('photo'));
        check(!photo || photo.mime.startsWith('image/'),'Use a JPEG, PNG or WebP product photo.');
        if (photo) files=[photo];
        else if (data.has('delete-photo')) files=[{delete:true}];
        data.set('product',id);
      } else {
        scope='settings'; key='workflow-settings';
        value={templates:Object.fromEntries(Object.keys(templates).map(k=>[k,field(data,k,1000)])),taxes:data.has('taxes'),pickup:field(data,'pickup',500)};
      }
      const existing=await read(bucket,key);
      check(await bucket.commit(key,existing?.revision||0,value,scope,staff.id,files),'Settings changed. Retry.',409);
    }
    return redirect(prefix+areaName+'/?saved=1'+(isCatalog?'&product='+encodeURIComponent(field(data,'product')):''));
  }
  const saved=url.searchParams.has('saved')?'<p role="status">Changes saved.</p>':'';
  if (isTeam) {
    const accounts=await all(bucket,'team/');
    const accountForm=a=>form(`<div class="fields">${row('Staff ID',input('id',a.id,'required maxlength="40"'+(a.id?' readonly':'')))}${row('Display name',input('name',a.name,'required maxlength="100"'))}
${row(a.id?'New password (optional)':'Password',input('password','','type="password" minlength="12" maxlength="128"'+(a.id?'':' required')))}</div>
<p><label><input class="work-check" type="checkbox" name="active" ${a.active?'checked':''}> Active</label></p><fieldset><legend>Permissions</legend>${permissions.map(p=>`<label class="work-permission"><input class="work-check" type="checkbox" name="permission" value="${p}" ${a.permissions?.includes(p)?'checked':''}> ${p}</label>`).join('')}</fieldset>${action('Save staff account')}`);
    return page('Manage staff',saved+panel('New account',accountForm({active:true}))+panel('Existing accounts',accounts.map(a=>`<details><summary>${e(a.name)} · ${a.active?'Active':'Disabled'}</summary>${accountForm(a)}</details>`).join('')||'<p>No staff accounts yet.</p>'),true);
  }
  if (isCatalog) {
    const id=url.searchParams.get('product');
    const changes=await bucket.catalog(), products=productsFrom(changes);
    const product=Object.hasOwn(products,id)?products[id]:null;
    const hasPhoto=Boolean(product&&changes['photos/'+id]);
    const editor=product||id==='new'?form(input('product',product?id:'','type="hidden"')+
      `<div class="fields">${row('Product title',input('title',product?.title,'required maxlength="120"'))}${row('Category',input('category',product?.category,'required maxlength="90"'))}
${product?'':row('Catalog',select('section',['printing','home-decor']))}
${row('Visibility',select('visibility',['Draft','Published','Archived'],product?.visibility||(product?'Published':'Draft')))}
${row('Starting price INR (optional)',input('starting',product?.starting==null?'':product.starting/100,'type="number" min="0" step=".01"'))}</div>`+
      row('URL slug',input('slug',product?id:'',product?'readonly':'placeholder="Generated from title" pattern="[a-z0-9\\-]{1,90}"'))+
      row('Display order',input('position',product?.position??'','type="number" min="0" max="9999"'))+
      row('Description',area('description',product?.description))+
      row('Detailed description',area('longDescription',product?.longDescription))+
      `<label><input class="work-check" type="checkbox" name="replaceDemo" ${product?.replaceDemo?'checked':''}> Hide demo photo and show only custom images</label>`+row('Optional extra quote question',input('quote-question',product?.quoteQuestion,'maxlength="90"'))+
      `<p><label><input class="work-check" type="checkbox" name="quote-required" ${product?.quoteRequired?'checked':''}> Require an answer to this question</label></p>
<p><label><input class="work-check" type="checkbox" name="raw-card" ${product?.rawCard?'checked':''}> Raw card price (printing and packing extra)</label></p>
${hasPhoto?`<p><img src="${prefix}catalog-photo/${id}/" alt="" width="160"><label><input class="work-check" type="checkbox" name="delete-photo"> Remove current photo</label></p>`:''}`+
      row('Product photo (JPEG, PNG or WebP, up to 1 MB)',`<input type="file" name="photo" accept="image/jpeg,image/png,image/webp">`)+action('Save product'),'',true):'';
    return page('Shop products',saved+panel('Products',`<p><a class="btn" href="?product=new">Add product</a></p><form method="get">${row('Choose a product',`<select name="product">${Object.entries(products).map(([key,p])=>option(key,p.title,key===id)).join('')}</select>`)}<button class="btn">Open product</button></form>`)+
    (editor?panel(product?.title||'New product',editor):''),true);
  }
  const settings=await read(bucket,'workflow-settings');
  return page('Business settings',saved+panel('Order defaults and WhatsApp templates',
    form(row('Default pickup instructions',area('pickup',settings?.pickup))+
    `<p><label><input type="checkbox" name="taxes" class="work-check" ${settings?.taxes?'checked':''}> Allow tax amounts on quotes</label></p>
<h3>WhatsApp messages</h3><p>Use {reference} and {link} to insert order details. Staff can preview each message before opening WhatsApp.</p>`+
    Object.keys(templates).map(k=>row({quote:'Quote ready',proof:'Artwork approval',payment:'Payment received',ready:'Order ready',dispatched:'Order dispatched'}[k],area(k,settings?.templates?.[k]||templates[k]))).join('')+action('Save business settings'))),true);
}

export async function workflow(request,bucket,url) {
  const path=url.pathname, parts=path.split('/').filter(Boolean);
  const admin=path.startsWith(prefix);
  const publicKind=parts[0];
  if (!admin && !['quote','quote-review','track','proof','proof-file'].includes(publicKind)) return null;
  if (!admin && publicKind==='quote' && parts.length!==1) return null;
  try {
    check(['GET','POST'].includes(request.method),'Method not allowed.',405);
    if (request.method==='POST') {
      check(request.headers.get('Origin')===url.origin,'Forbidden.',403);
      check(Number(request.headers.get('Content-Length'))<=3400000,'Request exceeds the upload limit.',413);
    }
    if (path==='/track/' || path==='/track') {
      return page('Track Order',panel('Use your private tracking link',`<p>Open the private link Aone Prints sent you. If you need it again, contact the shop and share your order reference.</p>${wa('Hello Aone Prints, please help me find my private order tracking link.')}`));
    }
    check(bucket,'Storage is temporarily unavailable.',503);
    if (!admin) {
      if (publicKind==='quote') {
        if (request.method==='POST') return await createEnquiry(request,bucket,null);
        return page('Request a Quote',`<p>Tell us about your printing or décor project. The shop will review your request and follow up.</p>${await enquiryForm(bucket,url.searchParams.get('product'),false,url.searchParams.get('id'))}`);
      }
      return await privateView(request,bucket,parts);
    }
    const segment=parts[2];
    if (segment==='login') return await staffLogin(request,bucket);
    if (segment==='logout'&&request.method==='POST') {
      const cleared=`${staffCookie}=; ${cookieAttrs}; Max-Age=0`;
      if (!authorized(request)) return redirect(prefix+'login/',cleared);
      const signOut=await authRoute(request,new URL('/admin/sign-out/',url));
      signOut.headers.append('Set-Cookie',cleared);
      return signOut;
    }
    const staff=await who(request,bucket);
    if (!staff) return request.method==='GET'?redirect(prefix+'login/'):page('Forbidden','',true,403);
    if (!segment&&request.method==='GET') return await home(bucket,staff,url);
    if (segment==='catalog-photo') {
      check(request.method==='GET' && permitted(staff,'catalog') && /^[a-z0-9-]+$/.test(parts[3]),'Photo unavailable.',404);
      const photo=await bucket.get('photos/'+parts[3]);
      check(photo && photo.httpMetadata.contentType.startsWith('image/'),'Photo unavailable.',404);
      return new Response(photo.body,{headers:{...headers,'Content-Type':photo.httpMetadata.contentType}});
    }
    if (['team','catalog','settings'].includes(segment)) return await setup(request,bucket,staff,segment,url);
    if (segment==='new') {
      check(permitted(staff,'enquiries'),'Permission denied.',403);
      return request.method==='POST'?await createEnquiry(request,bucket,staff):page('New manual enquiry',await enquiryForm(bucket,null,true),true);
    }
    check(uuid(segment) && staff.permissions.some(p=>['enquiries','quotes','orders','payments'].includes(p)),'Record not found.',404);
    const record=await read(bucket,'work/'+segment);
    check(record,'Record not found.',404);
    if (parts.length===3) return request.method==='POST'?await updateRecord(request,bucket,record,staff):await recordView(bucket,record,staff,url);
    check(request.method==='GET' && parts.length===5 && uuid(parts[4]),'Not found.',404);
    if (parts[3]==='file') {
      check(permitted(staff,'enquiries')||permitted(staff,'orders'),'Permission denied.',403);
      return await download(bucket,segment,parts[4]);
    }
    if (parts[3]==='receipt') {
      check(permitted(staff,'payments'),'Permission denied.',403);
      const pay=record.order?.payments.find(p=>p.id===parts[4]);
      check(pay,'Receipt not found.',404);
      return page('Payment receipt',panel(record.order.number,`<p>Receipt ${e(pay.id)} · ${e(pay.date)}</p><p>${e(record.customer.name)}</p><p>${e(pay.kind)} · ${inr(pay.amount)} · ${e(pay.method)}</p><p>Reference: ${e(pay.reference)}</p><p>${e(address)}</p>${print}`),true);
    }
    throw new Invalid('Page not found.',404);
  } catch (error) {
    if (!(error instanceof Invalid)) throw error;
    return page(error.status===404?'Page not found':'Please check your request',`<p role="alert">${e(error.message)}</p><p><a href="${admin?prefix:'/quote/'}">${admin?'Back to operations':'Back to quote form'}</a></p>`,admin,error.status);
  }
}
