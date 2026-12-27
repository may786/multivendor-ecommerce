import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import {products,validateCart,totalFor} from './catalog.js';
let db;
export function database(){
 if(db)return db;
 db=new DatabaseSync(process.env.DB_PATH||'marketlane.sqlite');
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,vendor TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),stock INTEGER NOT NULL CHECK(stock>=0),accent TEXT NOT NULL); CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,customer TEXT NOT NULL,total INTEGER NOT NULL,created_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS order_lines(order_id INTEGER REFERENCES orders(id),product_id INTEGER REFERENCES products(id),quantity INTEGER NOT NULL CHECK(quantity>0),unit_price INTEGER NOT NULL,vendor TEXT NOT NULL,PRIMARY KEY(order_id,product_id)); CREATE TABLE IF NOT EXISTS payments(order_id INTEGER PRIMARY KEY REFERENCES orders(id),public_id TEXT NOT NULL UNIQUE,request_key TEXT NOT NULL UNIQUE,cart_hash TEXT NOT NULL,session_id TEXT UNIQUE,status TEXT NOT NULL CHECK(status IN (\'pending\',\'paid\',\'expired\')));');
 const seed=db.prepare('INSERT OR IGNORE INTO products VALUES(?,?,?,?,?,?,?)');
 for(const p of products)seed.run(p.id,p.vendor,p.name,p.description,p.price,p.stock,p.accent);
 return db;
}
export function checkout(items,customer,paymentKey=null){
 const cart=validateCart(items);
 if(typeof customer!=='string'||!customer.trim()||customer.length>100)throw Error('Customer name required');
 if(paymentKey!==null&&!validPaymentKey(paymentKey))throw Error('Invalid payment key');
 const hash=paymentKey?createHash('sha256').update(JSON.stringify([customer.trim(),cart.sort((a,b)=>a.id-b.id)])).digest('hex'):null;
 const db=database();
 db.exec('BEGIN IMMEDIATE');
 try{
  if(paymentKey){
   const previous=findPayment(paymentKey);
   if(previous){if(previous.cart_hash!==hash)throw Error('Payment key already used for another cart');db.exec('COMMIT');return previous;}
  }
  const lines=cart.map(l=>{const p=db.prepare('SELECT * FROM products WHERE id=?').get(l.id);if(!p||l.quantity>p.stock)throw Error('Insufficient stock');return {...l,price:p.price,vendor:p.vendor,name:p.name}});
  const total=totalFor(lines);
  const order=db.prepare('INSERT INTO orders(customer,total,created_at) VALUES(?,?,?)').run(customer.trim(),total,new Date().toISOString());
  const id=Number(order.lastInsertRowid);
  for(const l of lines){
   if(db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').run(l.quantity,l.id,l.quantity).changes!==1)throw Error('Insufficient stock');
   db.prepare('INSERT INTO order_lines VALUES(?,?,?,?,?)').run(id,l.id,l.quantity,l.price,l.vendor);
  }
  if(paymentKey){
   if(total<=0)throw Error('Stripe test checkout requires a positive total');
   db.prepare('INSERT INTO payments(order_id,public_id,request_key,cart_hash,status) VALUES(?,?,?,?,?)').run(id,randomUUID(),paymentKey,hash,'pending');
   const payment=findPayment(paymentKey);db.exec('COMMIT');return payment;
  }
  db.exec('COMMIT');return {id,total,lines};
 }catch(e){db.exec('ROLLBACK');throw e}
}


export function validPaymentKey(key){return typeof key==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)}
export function findPayment(key){
 return database().prepare('SELECT p.*,o.total,o.created_at FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.request_key=?').get(key);
}
export function findPaymentByPublicId(id){
 return database().prepare('SELECT p.*,o.total,o.created_at FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.public_id=?').get(id);
}
export function bindSession(key,sessionId){
 const db=database();
 db.prepare("UPDATE payments SET session_id=? WHERE request_key=? AND status='pending' AND session_id IS NULL").run(sessionId,key);
 const p=findPayment(key);
 if(!p||p.status!=='pending'||p.session_id!==sessionId)throw Error('Payment state changed');
 return p;
}
export function transitionPayment(publicId,sessionId,outcome,expectedTotal){
 const db=database();db.exec('BEGIN IMMEDIATE');
 try{
  const p=findPaymentByPublicId(publicId);
  if(!p||p.total!==expectedTotal||(p.session_id&&p.session_id!==sessionId))throw Error('Payment session mismatch');
  if(outcome==='paid'&&p.status==='expired')throw Error('Paid event after expiry; reconcile manually');
  if(p.status!=='pending'){db.exec('COMMIT');return 'duplicate'}
  if(!['paid','expired'].includes(outcome))throw Error('Invalid payment transition');
  db.prepare("UPDATE payments SET status=?,session_id=? WHERE public_id=? AND status='pending'").run(outcome,sessionId,publicId);
  if(outcome==='expired'){
   const lines=db.prepare('SELECT product_id,quantity FROM order_lines WHERE order_id=?').all(p.order_id);
   for(const line of lines)db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(line.quantity,line.product_id);
  }
  db.exec('COMMIT');return outcome;
 }catch(e){db.exec('ROLLBACK');throw e}
}
