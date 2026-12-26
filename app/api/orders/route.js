import {checkout} from '../../../lib/db.js';
export const runtime='nodejs';
export async function POST(request){
 try{const {items,customer}=await request.json();return Response.json(checkout(items,customer),{status:201})}catch(e){return Response.json({error:e instanceof Error&&['Insufficient stock','Customer name required','Invalid cart line','Add between 1 and 50 items'].includes(e.message)?e.message:'Unable to create order'},{status:400})}
}
