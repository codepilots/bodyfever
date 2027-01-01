// Local HTTPS static server for testing the webcam app from other devices.
// No dependencies; needs the `openssl` command to make a self-signed certificate.
import daily, { currentShow, makesShows } from '../api/daily.js';
import shows from "../api/shows.js";
import speech, { prepareSpeech } from "../api/speech.js";
import track, { makesTracks, trackFor } from "../api/track.js";
import { saveRecording } from './recordings.mjs';
import { createServer as httpServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const certDir = join(root, '.certs');
const keyFile = join(certDir, 'key.pem');
const certFile = join(certDir, 'cert.pem');
const sanFile = join(certDir, 'san.txt');
const local = process.argv.includes('--localhost');
const port = Number(process.env.PORT) || (local ? 8000 : 8443);

const ips = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i.family === 'IPv4' && !i.internal)
  .map((i) => i.address);
const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => `IP:${ip}`)].join(',');

// Make a new certificate on first run, or when this machine's addresses change.
if (!local && (!existsSync(certFile) || !existsSync(sanFile) || readFileSync(sanFile, 'utf8') !== san)) {
  mkdirSync(certDir, { recursive: true, mode: 0o700 });
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30',
    '-keyout', keyFile, '-out', certFile,
    '-subj', '/CN=localhost', '-addext', `subjectAltName=${san}`,
  ], { stdio: 'ignore' });
  writeFileSync(sanFile, san);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
};

async function handle(req, res) {
  try {
    const path = decodeURIComponent(new URL(req.url, 'https://localhost').pathname);
    if (path === '/api/daily') return await daily(req, res);
    if (path === '/api/shows') return await shows(req, res);
    if (path === '/api/track') return await track(req, res);
    if (path === '/api/speech') return await speech(req, res);
    if (path === '/api/recording') return await saveRecording(req, res); // testing only, not part of the public app
    const file = resolve(root, `.${path.endsWith('/') ? `${path}index.html` : path}`);
    // Never serve dotfiles (.git, .env, .certs) or anything outside the project.
    const hidden = file.slice(root.length).split(sep).some((part) => part.startsWith('.'));
    if (!file.startsWith(root + sep) || hidden) throw new Error('forbidden');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
}

// Build and record each day's show before anyone asks for it. Repeat calls are free once it is made.
if (process.env.GEMINI_API_KEY && !makesShows()) console.log("New shows are paused. Make one with: npm run show");
else if (process.env.GEMINI_API_KEY) {
  const prepare = async () => {
    try {
      const show = await currentShow();
      if (makesTracks()) trackFor(show, process.env.GEMINI_API_KEY, { log: console.log });
      const { recorded, missing } = await prepareSpeech(show, process.env.GEMINI_API_KEY);
      if (recorded || missing) console.log(`speech: recorded ${recorded}, still missing ${missing}`);
    } catch { /* The next request tries again. */ }
  };
  prepare();
  setInterval(prepare, 600000).unref();
}

if (local) httpServer(handle).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
else createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, handle).listen(port, () => {
  for (const host of ['localhost', ...ips]) console.log(`https://${host}:${port}`);
});
