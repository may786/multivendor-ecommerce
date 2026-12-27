export const products=[
{id:1,vendor:'Studio Loom',name:'Woven desk mat',description:'Textured felt mat for a calm workspace.',price:7900,stock:12,accent:'#d1a77d'},
{id:2,vendor:'Studio Loom',name:'Canvas organizer',description:'Soft-sided storage for everyday tools.',price:4900,stock:9,accent:'#a8b4a0'},
{id:3,vendor:'Northline Tech',name:'Aluminum laptop stand',description:'Angled stand for a tidy desktop.',price:12900,stock:6,accent:'#9daec9'},
{id:4,vendor:'Northline Tech',name:'Cable kit',description:'A compact kit to keep wires in order.',price:3900,stock:22,accent:'#d5a9a0'},
{id:5,vendor:'Paper District',name:'Weekly planner',description:'Undated pages for scheduling and notes.',price:5900,stock:15,accent:'#d7c38c'},
{id:6,vendor:'Paper District',name:'Notebook duo',description:'Two softcover notebooks for daily writing.',price:6900,stock:18,accent:'#a6c6c8'}
];
export function validateCart(items){
 if(!Array.isArray(items)||!items.length||items.length>50)throw Error('Add between 1 and 50 items');
 const counts=new Map();
 for(const item of items){if(!item||!Number.isSafeInteger(item.id)||item.id<1||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>100)throw Error('Invalid cart line');counts.set(item.id,(counts.get(item.id)||0)+item.quantity);if(counts.get(item.id)>100)throw Error('Invalid cart line')}
 return [...counts].map(([id,quantity])=>({id,quantity}));
}
export function totalFor(lines){return lines.reduce((total,l)=>{if(!Number.isSafeInteger(l.price)||l.price<0||!Number.isSafeInteger(l.quantity)||l.quantity<1)throw Error('Invalid price or quantity');return total+l.price*l.quantity},0)}
