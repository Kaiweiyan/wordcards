// Web files are served as static assets; only /api/* and missing files get here (wrangler.jsonc).
import { sync } from './sync';

export interface Env {
  DB: D1Database;
  /** The one key every device uses; a Worker secret. */
  SYNC_KEY?: string;
}

const error = (status: number, code: string) => Response.json({ error: code }, { status });

async function isAllowed(request: Request, key: string): Promise<boolean> {
  const given = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(key)]);
  // Compare every byte, so the time taken says nothing about the key.
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

export default {
  async fetch(request, env): Promise<Response> {
    if (new URL(request.url).pathname !== '/api/sync') return error(404, 'not_found');
    if (request.method !== 'POST') return error(405, 'method_not_allowed');
    if (!env.SYNC_KEY) return error(503, 'no_key_configured');
    if (!(await isAllowed(request, env.SYNC_KEY))) return error(401, 'wrong_key');
    return sync(request, env.DB);
  },
} satisfies ExportedHandler<Env>;
