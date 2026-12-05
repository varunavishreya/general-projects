import type { IncomingMessage, ServerResponse } from 'http';

export type VercelReq = IncomingMessage & {
  query: Record<string, string | string[] | undefined>;
  body: unknown;
  method?: string;
};

export type VercelRes = ServerResponse & {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
};

export default function handler(_req: VercelReq, res: VercelRes) {
  res.status(200).json({ ok: true, runtime: 'vercel-serverless' });
}
