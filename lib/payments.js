import Stripe from 'stripe';
import {checkout,findPayment,findPaymentByPublicId,bindSession,transitionPayment,validPaymentKey} from './db.js';
const APP='marketlane-next';
const events=new Set(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired']);

export function config(){
 const key=process.env.STRIPE_SECRET_KEY||'',secret=process.env.STRIPE_WEBHOOK_SECRET||'';
 let origin;
 try{
  const parsed=new URL(process.env.STRIPE_PUBLIC_ORIGIN||'http://localhost:3000');
  if(!(parsed.protocol==='https:'||(parsed.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)))||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash)throw Error();
  origin=parsed.origin;
 }catch{throw Error('Stripe test mode is not configured')}
 if(!key.startsWith('sk_test_')||!secret.startsWith('whsec_'))throw Error('Stripe test mode is not configured');
 return {key,secret,origin};
}
export function enabled(){try{config();return true}catch{return false}}
export function sameOrigin(request){try{return request.headers.get('origin')===config().origin}catch{return false}}
function checkSession(session,p){
 if(!session||session.livemode!==false||session.mode!=='payment'||session.currency!=='aed'||session.amount_total!==p.total||
 session.client_reference_id!==p.public_id||session.metadata?.portfolio_app!==APP||
 typeof session.id!=='string'||!session.id.startsWith('cs_test_')||(p.session_id&&p.session_id!==session.id))throw Error('Payment session mismatch');
}
export async function startPayment(input,provider){
 const cfg=config();
 if(!input||!validPaymentKey(input.key))throw Error('Invalid payment key');
 const stripe=provider||new Stripe(cfg.key,{maxNetworkRetries:1,timeout:15000});
 const p=checkout(input.items,input.customer,input.key);
 if(p.status!=='pending')return {status:p.status,total:p.total};
 let session;
 if(p.session_id){
  session=await stripe.checkout.sessions.retrieve(p.session_id);
 }else{
  if(Date.now()-Date.parse(p.created_at)>=23*60*60*1000)throw Error('Payment reservation needs reconciliation');
  session=await stripe.checkout.sessions.create({
   mode:'payment',payment_method_types:['card'],client_reference_id:p.public_id,
   metadata:{portfolio_app:APP},
   line_items:[{quantity:1,price_data:{currency:'aed',unit_amount:p.total,product_data:{name:'Marketlane demo order'}}}],
   success_url:cfg.origin+'/?payment=return',cancel_url:cfg.origin+'/?payment=return',
  },{idempotencyKey:APP+':'+p.public_id});
 }
 checkSession(session,p);
 bindSession(input.key,session.id);
 const url=new URL(session.url||'https://invalid.example');
 if(session.status!=='open'||url.protocol!=='https:'||url.host!=='checkout.stripe.com'||url.username||url.password)throw Error('Session no longer open; check payment status');
 return {status:'pending',total:p.total,url:url.href};
}
export function paymentStatus(key){
 if(!validPaymentKey(key))throw Error('Invalid payment key');
 const p=findPayment(key);
 return p?{status:p.status,total:p.total}:null;
}
export function verifyEvent(raw,signature){
 const {key,secret}=config();
 return new Stripe(key).webhooks.constructEvent(raw,signature,secret,300);
}
export function applyEvent(event){
 if(event.livemode!==false)throw Error('Only test mode events are accepted');
 if(!events.has(event.type))return 'ignored';
 const session=event.data?.object;
 if(session?.metadata?.portfolio_app!==APP)return 'ignored';
 const p=findPaymentByPublicId(session.client_reference_id);
 if(!p)throw Error('Payment order missing');
 checkSession(session,p);
 if(event.type==='checkout.session.expired'){
  if(session.status!=='expired'||session.payment_status!=='unpaid')throw Error('Invalid expiration state');
  return transitionPayment(p.public_id,session.id,'expired',session.amount_total);
 }
 if(session.payment_status!=='paid')return 'ignored';
 return transitionPayment(p.public_id,session.id,'paid',session.amount_total);
}
