import { mkdir } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createCopyGenerator } from '../src/server/ai.ts';
import { openLocalDatabase } from '../src/server/db/local.ts';
import { wrapRepository } from '../src/server/db/wraps.ts';
import { scrapePortfolio } from '../src/server/devpost/scrape.ts';
import { handleWrapRequest } from '../src/server/http.ts';
import { createWrapService } from '../src/server/service.ts';

export function localApi(): Plugin {
  let database: ReturnType<typeof openLocalDatabase> | undefined;
  let service: ReturnType<typeof startService> | undefined;
  async function startService() {
    await mkdir('.local', { recursive: true });
    database = openLocalDatabase('.local/postgres');
    return createWrapService({
      repository: wrapRepository(await database),
      scrape: scrapePortfolio,
      generateCopy: createCopyGenerator(),
    });
  }

  async function middleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (!req.url || !/^\/api\/wrap(?:[/?]|$)/.test(req.url)) return next();
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value !== undefined) headers.set(key, [value].flat().join(', '));
      }
      // Node and the DOM lib describe the same Web stream with different BYOB types.
      const body = req.method === 'GET' || req.method === 'HEAD'
        ? undefined
        : Readable.toWeb(req) as unknown as ReadableStream<Uint8Array>;
      const init: RequestInit & { duplex: 'half' } = { method: req.method, headers, body, duplex: 'half' };
      const request = new Request(new URL(req.url, 'http://localhost'), init);
      const response = await handleWrapRequest(request, req.socket.remoteAddress ?? 'local', () => {
        service ??= startService().catch(error => {
          service = undefined;
          throw error;
        });
        return service;
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error('Local API request failed', { error });
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  }

  const closeDatabase = () => {
    if (database) void database.then(db => db.close()).catch(error => console.error('Local database close failed', { error }));
  };

  return {
    name: 'hack-wrapped-local-api',
    configureServer(server) {
      server.middlewares.use(middleware);
      server.httpServer?.once('close', closeDatabase);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
      server.httpServer.once('close', closeDatabase);
    },
  };
}
