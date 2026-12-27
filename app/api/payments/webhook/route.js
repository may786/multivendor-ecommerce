import {applyEvent,verifyEvent} from '../../../../lib/payments.js';
export const runtime='nodejs';
export async function POST(request){
 const raw=Buffer.from(await request.arrayBuffer());
 if(raw.length>256*1024)return Response.json({error:'Payload too large'},{status:413});
 let event;
 try{event=verifyEvent(raw,request.headers.get('stripe-signature')||'')}catch{return Response.json({error:'Invalid webhook signature'},{status:400})}
 try{return Response.json({received:true,outcome:applyEvent(event)})}catch{return Response.json({error:'Event requires reconciliation'},{status:409})}
}
