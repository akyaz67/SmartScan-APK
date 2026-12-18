import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/sw.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'sw.js'));
});

app.get('/manifest.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'manifest.json'));
});

app.get(['/privacy', '/privacy.html', '/gizlilik-politikasi'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', 'privacy.html'));
});

app.post('/share-target', (_req, res) => {
  res.redirect(303, '/?sharedImport=1');
});

app.get('/.well-known/assetlinks.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  const pkg = (process.env.TWA_PACKAGE_NAME || '').trim();
  const fpsRaw = (process.env.TWA_SHA256_FINGERPRINTS || '').trim();
  if (pkg || fpsRaw) {
    const fingerprints = fpsRaw
      ? fpsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : ['REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT'];
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg || 'com.smartscan.app',
          sha256_cert_fingerprints: fingerprints
        }
      }
    ]);
    return;
  }
  res.sendFile(path.join(__dirname, 'public', '.well-known', 'assetlinks.json'));
});

app.get('/healthz', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.get('/', (_req, res) => {
  res.setHeader('X-SmartScan-App', '1');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/index.html', (_req, res) => {
  res.setHeader('X-SmartScan-App', '1');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use(express.static(__dirname));

app.use((_req, res) => {
  res.setHeader('X-SmartScan-App', '1');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`SmartScan server running on http://0.0.0.0:${PORT}`);
});
