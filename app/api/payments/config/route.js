import {enabled} from '../../../../lib/payments.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){return Response.json({stripeTestEnabled:enabled()},{headers:{'Cache-Control':'no-store'}})}
