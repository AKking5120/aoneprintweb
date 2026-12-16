import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes, createHash, scryptSync } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import app from '../server/site.js';
import { bucket } from '../server/supabase.js';
import { link } from '../server/workflow-core.js';

test('database-backed print order, décor enquiry, revisions, roles and private tracking', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('create role anon; create role authenticated;');
  for (const file of ['202612010001_aoneprint_storage.sql','202612030001_aoneprint_workflow.sql','202612160001_dashboard.sql']) {
    await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
  }
  const secret = randomBytes(32).toString('hex');
  const salt = randomBytes(16);
  const password = 'test-password-only';
  Object.assign(process.env, {
    ADMIN_ID:'test-owner', ADMIN_PASSWORD_HASH:salt.toString('hex')+':'+scryptSync(password,salt,64).toString('hex'),
    ADMIN_SESSION_SECRET:randomBytes(32).toString('hex'),
    SUPABASE_URL:'https://supabase.invalid', SUPABASE_PUBLISHABLE_KEY:'test', AONE_STORAGE_SECRET:secret
  });
  await db.query('insert into aoneprint_private.config(storage_secret_hash) values ($1)',[createHash('sha256').update(secret).digest('hex')]);
  const original = globalThis.fetch;
  t.after(() => {globalThis.fetch=original;});
  globalThis.fetch = async (url, init) => {
    const args=JSON.parse(init.body);
    if(String(url).endsWith('/aoneprint_metrics')){
      const {rows}=await db.query('select public.aoneprint_metrics($1,$2::jsonb) as result',[args.storage_secret,args.event?JSON.stringify(args.event):null]);
      return Response.json(rows[0].result);
    }
    const workflow=String(url).endsWith('/aoneprint_workflow');
    const params=workflow?[args.storage_secret,args.record_key,args.expected_revision,JSON.stringify(args.next_value),args.operation_scope,args.actor_id,JSON.stringify(args.files)]:
      [args.operation,args.storage_secret,args.object_key,args.object_value===undefined?null:JSON.stringify(args.object_value),args.mime_type||'application/json',args.after_key||'',args.page_size||25];
    try {
      const { rows }=await db.query(workflow?'select public.aoneprint_workflow($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb) as output':
        'select public.aoneprint_storage($1,$2,$3,$4::jsonb,$5,$6,$7) as output',params);
      return Response.json(rows[0].output);
    } catch (error) {
      return Response.json({error:error.message},{status:400});
    }
  };
  const origin='https://aoneprints.in';
  const go=(path, body, cookie='')=>app.fetch(new Request(new URL(path,origin),{method:body?'POST':'GET',
    headers:{Origin:origin,Cookie:cookie},body:typeof body==='string'||body instanceof FormData?body:body?new URLSearchParams(body):undefined}),{BUCKET:bucket});
  const owner=await go('/admin/sign-in/',{id:'test-owner',password});
  assert.equal(owner.status,303);
  const session=owner.headers.get('set-cookie').split(';')[0];
  const admin=(tab)=>go('/admin/?tab='+tab,undefined,session);
  assert.equal((await go('/admin/studio',{tab:'settings'})).status,403);
  assert.equal((await go('/api/metrics',JSON.stringify({path:'/'}))).status,200);
  assert.equal((await go('/api/metrics',JSON.stringify({path:'/printing/',query:'cards',found:true,topic:'Visiting Cards'}))).status,200);
  assert.equal((await go('/api/metrics',JSON.stringify({path:'/admin/'}))).status,400);
  assert.equal((await bucket.metrics()).views,1);
  assert.match(await (await admin('dashboard')).text(),/Visiting Cards/);
  for(const tab of ['online','orders','enquiries','customers','services','products','settings','designs','gallery','rates']){
    const res=await admin(tab);
    assert.equal(res.status,200,tab);
    assert.match(await res.text(),/aria-current="page"/);
  }
  const save=body=>go('/admin/studio',body,session);
  assert.equal((await save({tab:'settings',headline:'New <title>',seo:'Shop title'})).status,303);
  assert.equal((await save({tab:'gallery',title:'Sample',url:'javascript:alert(1)'})).status,400);
  assert.equal((await save({tab:'gallery',title:'Sample photo',url:'https://example.com/photo.jpg'})).status,303);
  const front=await (await go('/')).text();
  assert.match(front,/New &lt;title&gt;/);
  assert.match(front,/Sample photo/);
  for(const [visibility,status] of [['Archived',404],['Published',200]]){
    assert.equal((await save({tab:'visibility',id:'wallpapers',visibility})).status,303);
    assert.equal((await go('/home-decor/wallpapers/')).status,status);
  }
  const productId='visiting-cards';
  assert.equal((await save({tab:'designs',product:productId,title:'Blue template',url:'https://example.com/blue.png'})).status,303);
  assert.equal((await save({tab:'rates',product:productId,material:'Matte',materialCost:'15',unit:'piece'})).status,303);
  const productHtml=await (await go('/printing/visiting-cards/')).text();
  assert.match(productHtml,/Blue template/);
  assert.match(productHtml,/Matte · ₹15/);
  const enquiry=(product, channel, artwork) => {
    const form=new FormData();
    for (const [k,v] of Object.entries({name:'Test Customer',phone:'9876543210',contact:'Phone','item-product':product,
      'item-quantity':'10','item-size':'A4','item-material':'Matte','item-date':'2099-06-01',
      'item-area':'40 sq ft','item-site':'Badarpur','item-install':'Yes',
      fulfilment:'Shop pickup',source:channel})) form.set(k,v);
    if (artwork) form.set('item-artwork',new File(['%PDF-test'],'artwork.pdf',{type:'application/pdf'}));
    return form;
  };
  let response=await go('/admin/work/new/',enquiry('visiting-cards','Shop',true),session);
  assert.equal(response.status,303,await response.clone().text());
  assert.match(await (await admin('customers')).text(),/Test Customer/);
  assert.match(await (await admin('enquiries')).text(),/Visiting Cards/i);
  const adminPath=response.headers.get('location');
  const id=adminPath.split('/')[3];
  const read=async()=> (await bucket.get('work/'+id)).json();
  const quote={action:'Save quote draft',qty:'10',rate:'100',advance:'300',expiry:'2099-06-01',completion:'2099-06-02',terms:'Test order'};
  assert.equal((await go(adminPath,quote,session)).status,303);
  const first=(await read()).quotes[0];
  assert.equal((await go(adminPath,{action:'Mark sent',version:first.id},session)).status,303);
  assert.equal((await go(adminPath,{...quote,rate:'120'},session)).status,303);
  const second=(await read()).quotes[1];
  assert.equal((await go(adminPath,{action:'Mark sent',version:second.id},session)).status,303);
  assert.equal((await go(link('quote-review',id,first.id),{action:'Accept quote'})).status,409);
  const acceptance=await Promise.all([go(link('quote-review',id,second.id),{action:'Accept quote'}),go(link('quote-review',id,second.id),{action:'Accept quote'})]);
  assert.deepEqual(acceptance.map(r=>r.status),[303,303]);
  const track=acceptance[0].headers.get('location');
  assert.equal(acceptance[1].headers.get('location'),track);
  let record=await read();
  assert.equal(record.order.total,120000);
  assert.equal(record.audit.filter(a=>a.event==='Accepted quote').length,1);
  assert.equal((await go(adminPath,{action:'Record payment',amount:'300',date:'2026-01-01',method:'Cash'},session)).status,303);
  const proof=new FormData();
  proof.set('action','Upload proof');
  proof.set('proof',new File(['%PDF-test'],'proof.pdf',{type:'application/pdf'}));
  assert.equal((await go(adminPath,proof,session)).status,303);
  record=await read();
  const proofId=record.order.proofs[0].id;
  assert.equal((await go(link('proof',id,proofId),{action:'Approve artwork'})).status,303);
  for (const status of ['In Production','Ready for Pickup','Completed']) {
    assert.equal((await go(adminPath,{action:'Save production update',due:'2099-06-02',status,internal:'Staff confidential'},session)).status,303);
  }
  response=await go(track);
  const publicPage=await response.text();
  assert.equal(response.status,200);
  assert.match(publicPage,/Completed/);
  assert.match(publicPage,/Partially Paid/);
  assert.doesNotMatch(publicPage,/Staff confidential|Test Customer|9876543210/);
  assert.equal((await go('/track/'+id+'/invalid/')).status,404);
  assert.equal((await go('/quote-review/'+id+'/'+second.id+'/invalid/')).status,404);
  assert.equal((await go(link('proof-file',id,proofId))).status,200);
  const file=record.items[0].artwork.id;
  assert.equal((await go(adminPath+'file/'+file+'/')).status,303);
  assert.equal((await go(adminPath+'file/'+file+'/',undefined,session)).status,200);
  assert.equal((await go('/quote/',enquiry('pvc-panels','Website'))).status,201);

  const webKey=(await bucket.list({prefix:'work/',limit:10})).objects.find(o=>o.key!=='work/'+id).key;
  const web=await (await bucket.get(webKey)).json();
  const webPath='/admin/work/'+web.id+'/';
  assert.equal((await go(webPath,quote,session)).status,303);
  const webQuote=(await (await bucket.get(webKey)).json()).quotes[0];
  assert.equal((await go(webPath,{action:'Mark sent',version:webQuote.id},session)).status,303);
  assert.equal((await go(link('quote-review',web.id,webQuote.id),{action:'Accept quote'})).status,303);
  const webOrder=await (await bucket.get(webKey)).json();
  assert.ok((await (await admin('online')).text()).includes(webOrder.order.number));
  assert.equal((await go('/admin/archive',{id:web.id},session)).status,400);
  const change={action:'Change status',revision:String(webOrder.revision),status:'In Production'};
  assert.equal((await go(webPath,change,session)).status,303);
  assert.equal((await go(webPath,change,session)).status,409);
  assert.equal((await (await bucket.get(webKey)).json()).order.status,'In Production');
  const galleryFile=new FormData();
  galleryFile.set('tab','shop');
  galleryFile.set('title','Shop front');
  galleryFile.set('photo',new File([Uint8Array.from([255,216,255,224])],'front.jpg',{type:'image/jpeg'}));
  assert.equal((await save(galleryFile)).status,303);
  const shopItem=await (await bucket.get((await bucket.list({prefix:'studio/shop/',limit:1})).objects[0].key)).json();
  assert.equal((await go(shopItem.src)).status,200);
  assert.equal((await save({tab:'shop',id:shopItem.id,remove:'yes'})).status,303);
  assert.equal((await go(shopItem.src)).status,404);
  const product=new FormData();
  for (const [key,value] of Object.entries({title:'Test Wedding Card',category:'Test invitations',section:'printing',
    description:'Sample card',visibility:'Published',starting:'15','raw-card':'yes','quote-question':'Envelope colour','quote-required':'yes'})) product.set(key,value);
  product.set('photo',new File([Uint8Array.from([255,216,255,224])],'card.jpg',{type:'image/jpeg'}));
  assert.equal((await go('/admin/work/catalog/',product,session)).status,303);
  const detail=await go('/printing/test-wedding-card/');
  assert.equal(detail.status,200);
  assert.match(await detail.text(),/Raw card only.*Printing and packing cost extra/);
  assert.match(await (await go('/printing/')).text(),/Test invitations/);
  assert.equal((await go('/product-photos/test-wedding-card')).status,200);
  assert.match(await (await go('/quote/?id=test-wedding-card')).text(),/value="test-wedding-card"[^>]+selected/);
  product.delete('photo');
  product.set('product','test-wedding-card');
  product.set('visibility','Archived');
  assert.equal((await go('/admin/work/catalog/',product,session)).status,303);
  assert.equal((await go('/printing/test-wedding-card/')).status,404);
  assert.equal((await go('/product-photos/test-wedding-card')).status,404);
  assert.doesNotMatch(await (await go('/printing/')).text(),/Test Wedding Card/);

  const staff=new FormData();
  for (const [k,v] of Object.entries({id:'desk',name:'Front desk',password:'staff-test-password',active:'yes',permission:'enquiries'})) staff.set(k,v);
  assert.equal((await go('/admin/work/team/',staff,session)).status,303);
  const signedIn=await go('/admin/work/login/',{id:'desk',password:'staff-test-password'});
  assert.equal(signedIn.status,303);
  const staffToken=signedIn.headers.get('set-cookie').split(';')[0];
  assert.equal((await go('/admin/work/team/',undefined,staffToken)).status,403);
  assert.equal((await go(adminPath,{action:'Record payment',amount:'10',date:'2026-01-01',method:'Cash'},staffToken)).status,403);
  await assert.rejects(bucket.commit('work/'+id,(await read()).revision,await read(),'payments','desk'),/storage operation failed/);
  await assert.rejects(db.exec('set role anon; select * from aoneprint_private.objects;'),/permission denied/);
});
