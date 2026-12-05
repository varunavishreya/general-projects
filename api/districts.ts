import { handleDistricts } from '../lib/serverHandlers';
import type { VercelReq, VercelRes } from './health';

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const state = typeof req.query.state === 'string' ? req.query.state : undefined;
  const pincode = typeof req.query.pincode === 'string' ? req.query.pincode : undefined;

  const result = await handleDistricts({ state, pincode });
  res.status(result.status).json(result.body);
}
