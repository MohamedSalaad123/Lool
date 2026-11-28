import { handleApiRequest } from '../../cloudflare/worker.ts';
import type { EdgeEnv } from '../../cloudflare/edgeTypes.ts';

interface PagesContext {
  request: Request;
  env: EdgeEnv;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  return handleApiRequest(context.request, context.env);
}
