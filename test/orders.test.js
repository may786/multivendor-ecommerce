import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCart,totalFor} from '../lib/catalog.js';
process.env.DB_PATH=':memory:';
const {checkout,database}=await import('../lib/db.js');
test('duplicates aggregated',()=>assert.deepEqual(validateCart([{id:1,quantity:2},{id:1,quantity:3}]),[{id:1,quantity:5}]));
test('server price and atomic inventory',()=>{const result=checkout([{id:1,quantity:2,price:1}],'Demo');assert.equal(result.total,15800);assert.equal(database().prepare('SELECT stock FROM products WHERE id=1').get().stock,10)});
test('roll back insufficient inventory',()=>{const stock=database().prepare('SELECT stock FROM products WHERE id=1').get().stock;assert.throws(()=>checkout([{id:1,quantity:1},{id:3,quantity:100}],'Demo'),/Insufficient/);assert.equal(database().prepare('SELECT stock FROM products WHERE id=1').get().stock,stock)});
test('invalid inputs rejected',()=>{assert.throws(()=>validateCart([{id:1,quantity:-1}]));assert.throws(()=>validateCart([{id:1,quantity:60},{id:1,quantity:60}]));assert.throws(()=>totalFor([{price:100,quantity:0}]))});
