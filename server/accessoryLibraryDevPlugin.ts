import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import {
  ACCESSORY_API_PREFIX,
  ACCESSORY_LIMITS,
  AccessoryLibraryStore,
  handleAccessoryRequest,
  type AccessorySql,
} from './accessoryLibraryCore';

/** Adapts node:sqlite to the tiny SQL surface the library core shares with Durable Objects. */
export function createNodeAccessorySql(db: {
  prepare(query: string): { all(...bindings: never[]): unknown[] };
}): AccessorySql {
  return {
    exec(query, ...bindings) {
      const rows = db.prepare(query).all(...(bindings as never[])) as Record<string, unknown>[];
      return { toArray: () => rows };
    },
  };
}

const MAX_DEV_BODY_BYTES = ACCESSORY_LIMITS.maxImageBytes + 65_536;

function readBody(req: IncomingMessage): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let overflow = false;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_DEV_BODY_BYTES) overflow = true;
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(overflow ? null : Buffer.concat(chunks)));
    req.on('error', () => resolve(null));
  });
}

async function respond(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

/**
 * `npm run dev` stand-in for the AccessoryLibrary Durable Object: same request handler and SQL,
 * backed by an in-memory node:sqlite database (uploads vanish when the dev server restarts).
 */
export function accessoryLibraryDevPlugin(): Plugin {
  return {
    name: 'studio-accessory-library',
    async configureServer(server) {
      let store: AccessoryLibraryStore | null = null;
      try {
        const { DatabaseSync } = await import('node:sqlite');
        store = new AccessoryLibraryStore(createNodeAccessorySql(new DatabaseSync(':memory:')));
      } catch {
        // node:sqlite needs Node 22.5+; without it the API reports "unavailable" like an unbound deploy.
        store = null;
      }

      server.middlewares.use(ACCESSORY_API_PREFIX, (req, res) => {
        void (async () => {
          if (!store) {
            await respond(res, Response.json({ error: 'unavailable' }, { status: 503 }));
            return;
          }
          const method = req.method ?? 'GET';
          const hasBody = method !== 'GET' && method !== 'HEAD';
          const body = hasBody ? await readBody(req) : null;
          if (hasBody && body === null) {
            await respond(res, Response.json({ error: 'image_too_large' }, { status: 413 }));
            return;
          }
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
          }
          const request = new Request(`http://localhost${req.originalUrl ?? req.url ?? ''}`, {
            method,
            headers,
            body: body && body.length > 0 ? new Uint8Array(body) : undefined,
          });
          await respond(res, await handleAccessoryRequest(request, store, { now: Date.now() }));
        })().catch((err: unknown) => {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : 'accessory library error');
        });
      });
    },
  };
}
