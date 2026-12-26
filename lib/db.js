import {DatabaseSync} from 'node:sqlite';
import {products,validateCart,totalFor} from './catalog.js';
let db;
export function database(){
 if(db)return db;
 db=new DatabaseSync(process.env.DB_PATH||'marketlane.sqlite');
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,vendor TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),stock INTEGER NOT NULL CHECK(stock>=0),accent TEXT NOT NULL); CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,customer TEXT NOT NULL,total INTEGER NOT NULL,created_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS order_lines(order_id INTEGER REFERENCES orders(id),product_id INTEGER REFERENCES products(id),quantity INTEGER NOT NULL CHECK(quantity>0),unit_price INTEGER NOT NULL,vendor TEXT NOT NULL,PRIMARY KEY(order_id,product_id));');
 const seed=db.prepare('INSERT OR IGNORE INTO products VALUES(?,?,?,?,?,?,?)');
 for(const p of products)seed.run(p.id,p.vendor,p.name,p.description,p.price,p.stock,p.accent);
 return db;
}
export function checkout(items,customer){
 const cart=validateCart(items);
 if(typeof customer!=='string'||!customer.trim()||customer.length>100)throw Error('Customer name required');
 const db=database();
 db.exec('BEGIN IMMEDIATE');
 try{
  const lines=cart.map(l=>{const p=db.prepare('SELECT * FROM products WHERE id=?').get(l.id);if(!p||l.quantity>p.stock)throw Error('Insufficient stock');return {...l,price:p.price,vendor:p.vendor,name:p.name}});
  const total=totalFor(lines);
  const order=db.prepare('INSERT INTO orders(customer,total,created_at) VALUES(?,?,?)').run(customer.trim(),total,new Date().toISOString());
  const id=Number(order.lastInsertRowid);
  for(const l of lines){
   if(db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').run(l.quantity,l.id,l.quantity).changes!==1)throw Error('Insufficient stock');
   db.prepare('INSERT INTO order_lines VALUES(?,?,?,?,?)').run(id,l.id,l.quantity,l.price,l.vendor);
  }
  db.exec('COMMIT');return {id,total,lines};
 }catch(e){db.exec('ROLLBACK');throw e}
}
