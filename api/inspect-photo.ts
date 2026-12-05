import { handleInspectPhoto } from '../lib/serverHandlers';
import type { VercelReq, VercelRes } from './health';

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
  const result = await handleInspectPhoto(body);
  res.status(result.status).json(result.body);
}
