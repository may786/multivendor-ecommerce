import {paymentStatus,sameOrigin} from '../../../../lib/payments.js';
export const runtime='nodejs';
export async function POST(request){
 if(!sameOrigin(request))return Response.json({error:'Payment status unavailable'},{status:403});
 try{
  const text=await request.text();
  if(text.length>1000)return Response.json({error:'Request too large'},{status:413});
  const result=paymentStatus(JSON.parse(text).key);
  return result?Response.json(result,{headers:{'Cache-Control':'no-store'}}):Response.json({error:'Payment not found'},{status:404});
 }catch{return Response.json({error:'Invalid payment request'},{status:400})}
}
