'use client';
import {useEffect,useState} from 'react';
import {createCatalogLoader} from '../lib/catalog-loader.js';
const money=v=>new Intl.NumberFormat('en-AE',{style:'currency',currency:'AED'}).format(v/100);
export default function Page(){
 const [products,setProducts]=useState([]),[cart,setCart]=useState({}),[vendor,setVendor]=useState('All vendors'),[customer,setCustomer]=useState(''),[status,setStatus]=useState(''),[catalogNotice,setCatalogNotice]=useState('Loading catalog…'),[busy,setBusy]=useState(false),[stripeEnabled,setStripeEnabled]=useState(false),[paymentMode,setPaymentMode]=useState('demo'),[pending,setPending]=useState(null);
 const [refresh]=useState(()=>createCatalogLoader(async()=>{
  const response=await fetch('/api/products');
  if(!response.ok)throw Error('Catalog unavailable');
  return response.json();
 },setProducts,setCatalogNotice));
 const storageKey='marketlane-stripe-pending-v1';
 const savePending=payload=>{setPending(payload);try{if(payload)sessionStorage.setItem(storageKey,JSON.stringify(payload));else sessionStorage.removeItem(storageKey)}catch{}};
 async function checkPayment(payload){
  if(!payload?.key)return;
  try{
   const r=await fetch('/api/payments/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:payload.key})});
   const result=await r.json();
   if(!r.ok){setStatus('Pending checkout was not found or is unavailable. Retry the saved request.');return}
   if(result.status==='paid'||result.status==='expired'){
    setStatus(result.status==='paid'?'Stripe test payment confirmed · '+money(result.total):'Payment session expired; reserved stock restored.');
    savePending(null);setCart({});await refresh();
   }else setStatus('Waiting for verified payment. Resume Checkout or check again.');
  }catch{setStatus('Unable to check payment status. Retry later.')}
 }
 useEffect(()=>{
  refresh();
  fetch('/api/payments/config').then(r=>r.json()).then(d=>setStripeEnabled(Boolean(d.stripeTestEnabled))).catch(()=>{});
  try{const old=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(old?.key&&Array.isArray(old.items)){setPending(old);setPaymentMode('stripe');checkPayment(old)}}catch{}
 },[]);
 const lines=products.filter(p=>cart[p.id]>0),total=lines.reduce((n,p)=>n+p.price*cart[p.id],0);
 const change=(id,delta,stock)=>{if(busy||pending)return;setCart(old=>({...old,[id]:Math.max(0,Math.min(stock,(old[id]||0)+delta))}));};
 async function hosted(payload){
  setBusy(true);savePending(payload);setStatus('Opening Stripe test Checkout…');
  try{
   const r=await fetch('/api/payments/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await r.json();if(!r.ok)throw Error(data.error);
   if(data.status==='paid'||data.status==='expired'){await checkPayment(payload);return}
   const url=new URL(data.url);
   if(url.protocol!=='https:'||url.host!=='checkout.stripe.com')throw Error('Invalid checkout link');
   window.location.assign(url.href);
  }catch(e){setStatus(e.message||'Unable to open payment. Retry the saved checkout.')}finally{setBusy(false)}
 }
 async function submit(e){
  e.preventDefault();
  if(pending){await hosted(pending);return}
  const items=lines.map(p=>({id:p.id,quantity:cart[p.id]}));
  if(paymentMode==='stripe'){await hosted({customer,items,key:crypto.randomUUID()});return}
  setBusy(true);
  try{const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customer,items})});const data=await r.json();if(!r.ok)throw Error(data.error);setCart({});setStatus('Demo order #'+data.id+' created · '+money(data.total));await refresh()}catch(e){setStatus(e.message)}finally{setBusy(false)}
 }

 return <><header><strong>marketlane.</strong><span>Independent stores · One checkout</span></header><main><section className="hero"><p>THE WORKSPACE EDIT</p><h1>Small details.<br/>Better everyday work.</h1><p>Discover thoughtful essentials from independent demo vendors.</p></section><div className="content"><section><div className="toolbar"><h2>Explore products</h2><label>Vendor <select value={vendor} onChange={e=>setVendor(e.target.value)}>{['All vendors',...new Set(products.map(p=>p.vendor))].map(v=><option key={v}>{v}</option>)}</select></label></div>{catalogNotice&&<p role="status">{catalogNotice} {catalogNotice!=='Loading catalog…'&&<button type="button" onClick={refresh}>Retry catalog</button>}</p>}<div className="grid">{products.filter(p=>vendor==='All vendors'||p.vendor===vendor).map(p=><article key={p.id}><div className="swatch" style={{background:p.accent}}><span>{p.name.split(' ').map(w=>w[0]).join('').toUpperCase()}</span></div><small>{p.vendor}</small><h3>{p.name}</h3><p>{p.description}</p><strong>{money(p.price)}</strong><button disabled={busy||!!pending||(cart[p.id]||0)>=p.stock} onClick={()=>change(p.id,1,p.stock)}>{p.stock?'Add to cart':'Sold out'}</button></article>)}</div></section><aside><h2>Your cart</h2>{!lines.length&&<p>No items added.</p>}{lines.map(p=><div className="line" key={p.id}><div>{p.name}<small>{money(p.price)}</small></div><div><button disabled={busy||!!pending} onClick={()=>change(p.id,-1,p.stock)} aria-label={'Remove '+p.name}>−</button> {cart[p.id]} <button disabled={busy||!!pending||cart[p.id]>=p.stock} onClick={()=>change(p.id,1,p.stock)} aria-label={'Add '+p.name}>+</button></div></div>)}<h3>Total {money(total)}</h3>{pending?<div className="payment-controls"><p>A saved Stripe test checkout is awaiting confirmation.</p><button type="button" disabled={busy||!stripeEnabled} onClick={()=>hosted(pending)}>Resume test checkout</button><button type="button" disabled={busy} onClick={()=>checkPayment(pending)}>Check payment status</button></div>:<form onSubmit={submit}><label>Customer name<input required maxLength={100} value={customer} onChange={e=>setCustomer(e.target.value)}/></label><label>Payment method<select value={paymentMode} onChange={e=>setPaymentMode(e.target.value)}><option value="demo">Demo — no payment</option>{stripeEnabled&&<option value="stripe">Stripe Checkout (test mode)</option>}</select></label><button disabled={!lines.length||busy}>{paymentMode==='stripe'?'Continue to Stripe test Checkout':'Create demo order'}</button></form>}<p role="status">{status}</p><small>Sandbox payments only. No actual charges or shipping.</small></aside></div></main></>
}
