import { handleWeather } from '../lib/serverHandlers';
import type { VercelReq, VercelRes } from './health';

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const location = typeof req.query.location === 'string' ? req.query.location : undefined;
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;

  const result = await handleWeather({ location, state });
  res.status(result.status).json(result.body);
}
