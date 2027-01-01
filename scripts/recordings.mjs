// Keeps test recordings in .recordings/ (git-ignored, and never served back).
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { MOVES } from '../src/moves.js';

export const folder = new URL('../.recordings/', import.meta.url);
const LIMIT = 15e6;
const KEEP = 200;

export async function saveRecording(req, res, dir = folder) {
  const reply = (status) => { res.writeHead(status, { 'Content-Type': 'text/plain' }); res.end(); };
  if (req.method !== 'POST') return reply(405);
  // A JSON content type stops other websites posting here without permission.
  if (!req.headers['content-type']?.startsWith('application/json')) return reply(415);
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > LIMIT) return reply(413);
    parts.push(part);
  }
  let recording;
  try { recording = JSON.parse(Buffer.concat(parts)); } catch { return reply(400); }
  if (recording?.version !== 1 || !Object.hasOwn(MOVES, recording.move) || !Array.isArray(recording.frames)) return reply(400);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  await writeFile(new URL(`${stamp}-${recording.move}.json`, dir), JSON.stringify(recording), { mode: 0o600 });
  const old = (await readdir(dir)).filter((name) => /^\d{4}-.*\.json$/.test(name)).sort().slice(0, -KEEP);
  await Promise.all(old.map((name) => rm(new URL(name, dir), { force: true })));
  return reply(204);
}
