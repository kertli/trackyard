import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 5_000_000) {
      throw new Error('Request body too large.');
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** Only pages served from this computer may use the proxy (guards against DNS rebinding). */
function isLocal(url: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Forwards `/jira/*` to the address in `X-Jira-Base`, because Jira does not allow calls straight
 * from a browser. It sends no CORS headers, so other sites cannot use it.
 */
export function createProxy(): Server {
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!isLocal(`http://${req.headers.host}`) || (origin && !isLocal(origin))) {
      return sendJson(res, 403, { errorMessages: ['Only local requests are allowed.'] });
    }

    const path = /^\/jira(\/.*)$/.exec(req.url ?? '')?.[1];
    if (!path) {
      return sendJson(res, 404, { errorMessages: ['Unknown route.'] });
    }
    const base = (req.headers['x-jira-base'] as string | undefined) ?? '';

    let target: URL;
    try {
      const root = new URL(base);
      if (root.protocol !== 'https:' && root.protocol !== 'http:') {
        throw new Error();
      }
      target = new URL(root.origin + root.pathname.replace(/\/$/, '') + path);
    } catch {
      return sendJson(res, 400, { errorMessages: ['The Jira address is not a valid URL.'] });
    }

    const headers: Record<string, string> = {
      accept: req.headers.accept ?? 'application/json',
      'x-atlassian-token': 'no-check',
    };
    for (const name of ['authorization', 'content-type'] as const) {
      const value = req.headers[name];
      if (value) {
        headers[name] = value;
      }
    }

    try {
      const body = req.method === 'GET' ? undefined : new Uint8Array(await readBody(req));
      const upstream = await fetch(target, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(30_000),
      });
      const data = Buffer.from(await upstream.arrayBuffer());
      const type = upstream.headers.get('content-type') ?? 'application/octet-stream';
      // Never let a proxied document run as a page on the app's origin.
      res.writeHead(upstream.status, {
        'content-type': type,
        'content-security-policy': 'sandbox',
        'x-content-type-options': 'nosniff',
      });
      res.end(data);
    } catch (error) {
      const cause =
        (error as { cause?: { code?: string } }).cause?.code ?? (error as Error).message;
      sendJson(res, 502, { errorMessages: [`Cannot reach ${target.host}: ${cause}`] });
    }
  });
}
