// Records the lines that never change into assets/speech/ (needs a Gemini key and ffmpeg).
// Only missing lines are recorded. Each batch is listened back to, and kept only if the words are right.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { batches, clipId, recordBatch, shipped } from '../api/speech.js';
import { fixedLines } from './fixed-lines.mjs';

const key = process.env.GEMINI_API_KEY;
// Shipped recordings use the same Kore voice and cue ID even if a different
// Gemini speech model records the line. Runtime speech keeps its default model.
const recordingModel = process.argv.find(arg => arg.startsWith('--model='))?.slice(8);
const lines = fixedLines();
const file = (line) => new URL(`${clipId(line)}.mp3`, shipped);
mkdirSync(shipped, { recursive: true });
const wanted = new Set(lines.map((line) => `${clipId(line)}.mp3`));
for (const name of readdirSync(shipped)) if (!wanted.has(name)) rmSync(new URL(name, shipped));

async function record(group) {
  const clips = await recordBatch(group, key, recordingModel);
  group.forEach((line, i) => {
    if (clips[i]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0', '-ac', '1', '-b:a', '48k', file(line).pathname], { input: clips[i] });
    else console.log(`  sounded wrong: ${line}`);
  });
}

for (let round = 1; round <= 3; round++) {
  const missing = lines.filter((line) => !existsSync(file(line)));
  if (!missing.length) break;
  // Lines that will not cut cleanly are recorded one at a time in the end.
  const groups = round < 3 ? batches(missing) : missing.map((line) => [line]);
  console.log(`round ${round}: ${missing.length} lines in ${groups.length} requests`);
  let next = 0;
  await Promise.all([1, 2, 3].map(async () => {
    while (next < groups.length) {
      const group = groups[next++];
      try { await record(group); } catch (error) { console.log(`  batch of ${group.length} failed: ${error.message}`); }
    }
  }));
}
const left = lines.filter((line) => !existsSync(file(line)));
console.log(`${lines.length - left.length} of ${lines.length} lines ready`, left);
