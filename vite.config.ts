import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execFile } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

/** In `vite dev`, serve api/*.ts the way Vercel does, with keys read from .env (never sent to the browser). */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      try {
        for (const line of readFileSync(resolve(__dirname, '.env'), 'utf8').split('\n')) {
          const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
          if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
        }
      } catch {
        /* no .env: the agent and subscribe endpoints answer "not configured" */
      }
      // Map tiles from the local release (pipeline/build_tiles.py), served the way production must serve them: Range
      // requests answered 206 with Content-Range, and CORS open, since the browser reads the .pmtiles files directly.
      server.middlewares.use('/data-tiles', (req, res, next) => {
        const out = resolve(__dirname, process.env.DATA_DIR ?? 'data/out');
        if (!existsSync(out)) return next();
        // The release the data API reads when it is named (DATA_RELEASE), else the newest one that has tiles.
        const named = process.env.DATA_RELEASE;
        const rel = named && existsSync(resolve(out, named, 'tiles')) ? named : readdirSync(out).filter((d) => existsSync(resolve(out, d, 'tiles'))).sort().pop();
        const path = resolve(out, rel ?? '', 'tiles', '.' + decodeURIComponent((req.url ?? '').split('?')[0]));
        if (!rel || !path.startsWith(resolve(out, rel, 'tiles')) || !existsSync(path) || !statSync(path).isFile()) return next();
        const size = statSync(path).size;
        const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
        res.setHeader('accept-ranges', 'bytes');
        res.setHeader('access-control-allow-origin', '*');
        res.setHeader('access-control-expose-headers', 'content-range, content-length, etag');
        res.setHeader('content-type', path.endsWith('.json') ? 'application/json' : 'application/octet-stream');
        if (!m) {
          res.setHeader('content-length', size);
          return createReadStream(path).pipe(res);
        }
        const start = Number(m[1]);
        const end = Math.min(m[2] ? Number(m[2]) : size - 1, size - 1);
        res.statusCode = 206;
        res.setHeader('content-range', `bytes ${start}-${end}/${size}`);
        res.setHeader('content-length', end - start + 1);
        createReadStream(path, { start, end }).pipe(res);
      });
      server.middlewares.use(async (req, res, next) => {
        // The same rewrites as vercel.json: /api/<name>/<sub> → /api/<name>?path=<sub>, /mcp → /api/mcp,
        // /.well-known/oauth-protected-resource… → /api/wellknown.
        const url = req.url ?? '';
        let name: string | null = null;
        let sub = '';
        const m = url.match(/^\/api\/([a-z-]+)(?:\/([^?]*))?/);
        if (m) [name, sub] = [m[1], m[2] ?? ''];
        else if (/^\/mcp(?:[/?]|$)/.test(url)) [name, sub] = ['mcp', url.split('?')[0].replace(/^\/mcp\/?/, '')];
        else if (url.startsWith('/.well-known/oauth-protected-resource')) name = 'wellknown';
        if (!name || !existsSync(resolve(__dirname, `api/${name}.ts`))) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const raw = Buffer.concat(chunks).toString('utf8');
        let body: unknown = raw;
        try {
          body = raw ? JSON.parse(raw) : undefined;
        } catch {
          /* handlers validate */
        }
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          // Web-style handlers (export GET / POST …): build a Request, stream the Response back.
          const web = mod[req.method ?? 'GET'] ?? (typeof mod.default === 'object' ? mod.default?.fetch : undefined);
          if (typeof web === 'function' || mod.GET || mod.POST) {
            if (typeof web !== 'function') {
              res.statusCode = 405;
              return res.end();
            }
            const u = new URL(url, `http://${req.headers.host ?? 'localhost:5180'}`);
            if (sub && !u.searchParams.has('path')) u.searchParams.set('path', sub);
            const headers = new Headers();
            for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
            const request = new Request(u, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method ?? 'GET') ? undefined : raw });
            const response: Response = await web(request);
            res.statusCode = response.status;
            response.headers.forEach((v, k) => res.setHeader(k, v));
            if (response.body) for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk);
            return res.end();
          }
          const shim = {
            setHeader: (k: string, v: string) => res.setHeader(k, v),
            status(code: number) {
              res.statusCode = code;
              return { json: (b: unknown) => (res.setHeader('content-type', 'application/json'), res.end(JSON.stringify(b))) };
            },
          };
          await mod.default({ method: req.method, body, headers: req.headers, socket: req.socket }, shim);
        } catch (e) {
          server.config.logger.error(String(e));
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, reason: 'dev_error' }));
        }
      });
    },
  };
}

/** Rebuild src/generated/content.json (with the examples) whenever a file under content/ or public/data changes. */
function contentWatcher(): Plugin {
  return {
    name: 'content-watcher',
    apply: 'serve',
    configureServer(server) {
      const dirs = [resolve(__dirname, 'content'), resolve(__dirname, 'public/data')];
      server.watcher.add(dirs);
      let timer: NodeJS.Timeout | undefined;
      const rebuild = (file: string) => {
        if (!dirs.some((d) => file.startsWith(d))) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          execFile('node', ['scripts/build-content.mjs', '--examples'], { cwd: __dirname }, (err, out, errOut) => {
            if (err) server.config.logger.error(errOut || String(err));
            else {
              server.config.logger.info(out.trim());
              server.ws.send({ type: 'full-reload' });
            }
          });
        }, 150);
      };
      server.watcher.on('change', rebuild);
      server.watcher.on('add', rebuild);
      server.watcher.on('unlink', rebuild);
    },
  };
}

/** Example data (public/data/examples) is for `npm run dev` only; keep it out of the production site. */
function dropExamples(): Plugin {
  return {
    name: 'drop-examples',
    apply: 'build',
    closeBundle() {
      rmSync(resolve(__dirname, 'dist/data/examples'), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  // `@/…` points at src/, the shadcn convention (so components pasted from shadcn or 21st.dev work unchanged).
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  plugins: [react(), tailwindcss(), devApi(), contentWatcher(), dropExamples()],
  // Private notes, the Python pipeline and data releases are not the website: don't watch or scan them.
  server: { port: 5180, watch: { ignored: [resolve(__dirname, 'nopush') + '/**', resolve(__dirname, 'data') + '/**', resolve(__dirname, 'pipeline') + '/**'] } },
  optimizeDeps: { entries: ['index.html'] },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'api/**/*.test.ts'] },
} as never);
