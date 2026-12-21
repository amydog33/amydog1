import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAllFiles } from './src/lib/generators.ts';
import { DEFAULT_CONFIG } from './src/types/netboxkit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);

function getRequestOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('http')) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const rawProto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim().toLowerCase() : (req.protocol || 'http').toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost = (req.get('host') || '').trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : `localhost:${port}`;
  return `${proto}://${safeHost}`;
}

function getMimeType(filePath: string): string {
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (filePath.endsWith('.yml') || filePath.endsWith('.yaml')) return 'text/yaml; charset=utf-8';
  if (filePath.endsWith('.md')) return 'text/markdown; charset=utf-8';
  return 'text/plain; charset=utf-8';
}

const DIRECT_FILE_ROUTES = new Map<string, string>([
  ['/netbox.sh', 'netbox.sh'],
  ['/raw/netbox.sh', 'netbox.sh'],
  ['/paas.sh', 'paas.sh'],
  ['/paash.sh', 'paash.sh'],
  ['/paasnb.sh', 'paasnb.sh'],
  ['/paasnbh.sh', 'paasnbh.sh'],
  ['/container/nodejs/start.sh', 'container/nodejs/start.sh'],
  ['/scripts/update-upstream-hashes.sh', 'scripts/update-upstream-hashes.sh'],
  ['/_worker.js', '_worker.js'],
  ['/xray/config.json', 'xray/config.json'],
  ['/sing-box/config.json', 'sing-box/config.json'],
  ['/cloudflared/config.yml', 'cloudflared/config.yml'],
  ['/wgcf-profile.conf', 'wgcf-profile.conf'],
  ['/env.example', 'env.example'],
  ['/docker-compose.yml', 'docker-compose.yml'],
  ['/Dockerfile', 'Dockerfile'],
  ['/sub-links.txt', 'sub-links.txt'],
  ['/manifest.sha256', 'manifest.sha256'],
  ['/PAAS.md', 'PAAS.md'],
  ['/LICENSE', 'LICENSE'],
  ['/README.md', 'README.md'],
  ['/shortcut', 'index.html'],
  ['/shortcut.html', 'index.html'],
]);

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  // Directly serve all self-contained NetBoxKit scripts and configs so one-click SSH commands work without GitHub setup
  app.get(Array.from(DIRECT_FILE_ROUTES.keys()), (req, res) => {
    const targetPath = DIRECT_FILE_ROUTES.get(req.path);
    if (!targetPath) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }

    const origin = getRequestOrigin(req);
    const files = generateAllFiles({
      ...DEFAULT_CONFIG,
      repoUrl: origin,
      repoBranch: 'main',
    });
    const match = files.find((f) => f.path === targetPath);
    if (!match) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }

    // Rewrite REPO_RAW_BASE cleanly to this server's origin inside bash scripts
    let content = match.content;
    if (origin.startsWith('https://') || origin.startsWith('http://')) {
      content = content.replaceAll(`${origin}/raw/branch/main`, origin);
    }

    res
      .status(200)
      .setHeader('X-Content-Type-Options', 'nosniff')
      .setHeader('Cache-Control', 'no-store')
      .type(getMimeType(targetPath))
      .send(content);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NetBoxKit server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
