import {sameOrigin,startPayment} from '../../../../lib/payments.js';
export const runtime='nodejs';
export async function POST(request){
 if(!sameOrigin(request))return Response.json({error:'Stripe test checkout unavailable or incorrect origin'},{status:403});
 try{
  const text=await request.text();
  if(text.length>16000)return Response.json({error:'Request too large'},{status:413});
  const input=JSON.parse(text);
  return Response.json(await startPayment(input));
 }catch{
  return Response.json({error:'Unable to open test checkout. If an order was reserved, retry the same cart or check its payment status.'},{status:400});
 }
}
