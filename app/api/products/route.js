import {database} from '../../../lib/db.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){return Response.json(database().prepare('SELECT * FROM products ORDER BY id').all())}
