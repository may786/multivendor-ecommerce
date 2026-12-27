import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Stripe from 'stripe';
process.env.DB_PATH=':memory:';
process.env.STRIPE_SECRET_KEY='sk_test_fake_local';
process.env.STRIPE_WEBHOOK_SECRET='whsec_fake_local';
process.env.STRIPE_PUBLIC_ORIGIN='http://localhost:3000';
const {startPayment,paymentStatus,applyEvent,enabled,verifyEvent}=await import('../lib/payments.js');
const {checkout,findPayment,database}=await import('../lib/db.js');
const {POST:webhook}=await import('../app/api/payments/webhook/route.js');
const {POST:statusRoute}=await import('../app/api/payments/status/route.js');
const stock=()=>database().prepare('SELECT stock FROM products WHERE id=1').get().stock;
const input=()=>({key:randomUUID(),customer:'Synthetic customer',items:[{id:1,quantity:1,price:1}]});
function fakeSession(p,extra={}){
 return {id:'cs_test_'+p.public_id,livemode:false,mode:'payment',currency:'aed',amount_total:p.total,
 client_reference_id:p.public_id,metadata:{portfolio_app:'marketlane-next'},payment_status:'unpaid',status:'open',
 url:'https://checkout.stripe.com/c/pay/cs_test_'+p.public_id,...extra};
}
function mockProvider(data,log){
 return {checkout:{sessions:{
  create:async(payload,options)=>{log.push({payload,options});return fakeSession(findPayment(data.key));},
  retrieve:async()=>{log.push({retrieve:true});return fakeSession(findPayment(data.key));}
 }}};
}
function event(p,type='checkout.session.completed',extra={}){
 return {object:'event',id:'evt_'+randomUUID(),livemode:false,type,data:{object:fakeSession(p,{status:'complete',payment_status:'paid',...extra})}};
}
function signedRequest(e,bad=false){
 const payload=JSON.stringify(e),secret=bad?'whsec_bad':'whsec_fake_local';
 const sig=Stripe.webhooks.generateTestHeaderString({payload,secret});
 return new Request('http://localhost:3000/api/payments/webhook',{method:'POST',headers:{'stripe-signature':sig,'Content-Type':'application/json'},body:payload});
}

test('test mode only and invalid payment key cannot reserve stock',async()=>{
 assert.equal(enabled(),true);
 process.env.STRIPE_SECRET_KEY='sk_live_fake';assert.equal(enabled(),false);process.env.STRIPE_SECRET_KEY='sk_test_fake_local';
 const before=stock();
 await assert.rejects(startPayment({customer:'Demo',items:[{id:1,quantity:1}]}),/Invalid payment key/);
 assert.equal(stock(),before);
});
test('server-priced session uses stable idempotency key and replays existing stock reservation',async()=>{
 const data=input(),before=stock(),log=[];
 const r=await startPayment(data,mockProvider(data,log));
 const p=findPayment(data.key);
 assert.equal(r.total,7900);assert.equal(log[0].payload.line_items[0].price_data.unit_amount,7900);
 assert.equal(log[0].options.idempotencyKey,'marketlane-next:'+p.public_id);
 assert.equal(r.status,'pending');assert.equal(stock(),before-1);
 await startPayment(data,mockProvider(data,log));assert.deepEqual(log[1],{retrieve:true});assert.equal(stock(),before-1);
 await assert.rejects(startPayment({...data,items:[{id:1,quantity:2}]},mockProvider(data,log)),/another cart/);
});
test('signed completion and duplicate do not change stock twice',async()=>{
 const data=input(),before=stock();await startPayment(data,mockProvider(data,[]));const p=findPayment(data.key);
 assert.equal(paymentStatus(data.key).status,'pending');
 let r=await webhook(signedRequest(event(p)));assert.equal(r.status,200);assert.equal((await r.json()).outcome,'paid');
 r=await webhook(signedRequest(event(p)));assert.equal((await r.json()).outcome,'duplicate');
 assert.equal(paymentStatus(data.key).status,'paid');assert.equal(stock(),before-1);
});
test('invalid signature, wrong amount, unpaid event and live event are rejected or ignored',async()=>{
 const data=input();await startPayment(data,mockProvider(data,[]));const p=findPayment(data.key);
 assert.equal((await webhook(signedRequest(event(p),true))).status,400);
 assert.equal((await webhook(signedRequest(event(p,'checkout.session.completed',{amount_total:1})))).status,409);
 const live=event(p);live.livemode=true;assert.equal((await webhook(signedRequest(live))).status,409);
 assert.equal(applyEvent(event(p,'checkout.session.completed',{payment_status:'unpaid'})),'ignored');
 assert.equal(paymentStatus(data.key).status,'pending');
});
test('expiration restores inventory once and late paid event requires reconciliation',async()=>{
 const data=input(),before=stock();await startPayment(data,mockProvider(data,[]));const p=findPayment(data.key);
 const expiry=event(p,'checkout.session.expired',{payment_status:'unpaid',status:'expired'});
 assert.equal(applyEvent(expiry),'expired');assert.equal(applyEvent(expiry),'duplicate');
 assert.equal(stock(),before);assert.equal(paymentStatus(data.key).status,'expired');
 assert.throws(()=>applyEvent(event(p)),/reconcile manually/);
});
test('paid state cannot regress when a late expired event arrives',async()=>{
 const data=input(),before=stock();await startPayment(data,mockProvider(data,[]));const p=findPayment(data.key);
 applyEvent(event(p));assert.equal(applyEvent(event(p,'checkout.session.expired',{payment_status:'unpaid',status:'expired'})),'duplicate');
 assert.equal(stock(),before-1);assert.equal(paymentStatus(data.key).status,'paid');
});
test('status protected by opaque request key and same origin',async()=>{
 const data=input();await startPayment(data,mockProvider(data,[]));
 const request=(key,origin)=>new Request('http://localhost:3000/api/payments/status',{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify({key})});
 assert.equal((await statusRoute(request(data.key,'https://other.example'))).status,403);
 assert.equal((await statusRoute(request(randomUUID(),'http://localhost:3000'))).status,404);
 const r=await statusRoute(request(data.key,'http://localhost:3000'));assert.deepEqual(await r.json(),{status:'pending',total:7900});
});
