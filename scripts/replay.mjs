// Replays recorded movements through the current detector, to see why they did or didn't count.
//   npm run replay              list recordings
//   npm run replay -- last      second by second for the newest one
//   npm run replay -- <file or part of its name>
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createMoveDetector } from '../src/detectors.js';
import { MOVES } from '../src/moves.js';
import { landmarksOf } from '../src/recorder.js';
import { readPose } from '../src/signals.js';
import { folder } from './recordings.mjs';

/** Run a recording through today's detector. Returns one entry per frame. */
export function replay(recording) {
  const target = recording.where === 'show' ? Infinity : MOVES[recording.move].target;
  const detector = createMoveDetector({ ...MOVES[recording.move], target });
  return recording.frames.map((frame) => {
    const { screen, world } = landmarksOf(frame);
    const points = screen?.map((l) => ({ ...l, x: l.x * recording.aspect }));
    const pose = points ? readPose(points, world ?? points) : null;
    const angles = pose && Object.fromEntries(['elbow', 'knee'].flatMap((name) => [0, 1].map((s) => [`${name}${s}`, pose[name](s)])));
    return { t: frame.t, out: detector.update(pose, frame.t), then: frame.out, angles };
  });
}

const names = () => (existsSync(folder) ? readdirSync(folder).filter((n) => n.endsWith('.json')).sort() : []);
const open = (name) => JSON.parse(readFileSync(existsSync(name) ? name : new URL(name, folder)));
const common = (list) => {
  const counts = new Map();
  for (const item of list) if (item) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};
const range = (list) => (list.length ? `${Math.round(Math.min(...list))}-${Math.round(Math.max(...list))}` : '-');

function summary(name) {
  const r = open(name), frames = replay(r), last = frames.at(-1);
  const seconds = last.t / 1000;
  return { file: name.replace(/\.json$/, ''), where: r.game ?? r.where, seconds: +seconds.toFixed(1), fps: Math.round(frames.length / (seconds || 1)),
    result: r.result ?? '', counted: +last.then.progress.toFixed(1), now: +last.out.progress.toFixed(1),
    'not visible': `${Math.round((100 * frames.filter((f) => !f.then.visible).length) / frames.length)}%`, 'main tip': common(frames.map((f) => f.then.tip)) };
}

function detail(name) {
  const r = open(name), frames = replay(r);
  console.log(`${name}\n${r.move}${r.game ? ` in ${r.game}` : ''}, target ${r.target}, result: ${r.result ?? 'stopped'}, camera ${r.camera}`);
  const seconds = Map.groupBy(frames, (f) => Math.floor(f.t / 1000));
  console.table([...seconds].map(([second, list]) => {
    const end = list.at(-1), amounts = list.map((f) => f.out.amount).filter((n) => n !== undefined);
    const angle = (key) => range(list.filter((f) => f.angles).map((f) => f.angles[key]));
    return { second, 'then': +end.then.progress.toFixed(1), now: +end.out.progress.toFixed(1), ask: end.out.calibrating ? 'calibrating' : MOVES[r.move].say[end.out.step]?.replace('{side}', end.out.side ? 'RIGHT' : 'LEFT'),
      best: amounts.length ? `${Math.round(Math.max(...amounts) * 100)}%` : '', tip: common(list.map((f) => f.out.tip)),
      unseen: common(list.map((f) => f.out.missing?.join(' '))), 'elbow L': angle('elbow0'), 'elbow R': angle('elbow1'), 'knee L': angle('knee0'), 'knee R': angle('knee1') };
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const wanted = process.argv[2];
  const all = names();
  if (wanted && existsSync(wanted)) detail(wanted);
  else if (!all.length) console.log('No recordings yet. Turn on "Record my moves" in Settings, then play.');
  else if (!wanted) console.table(all.slice(-25).map(summary));
  else {
    const match = wanted === 'last' ? all.at(-1) : all.findLast((n) => n.includes(wanted));
    if (match) detail(match);
    else console.log('No recording matches that name.');
  }
}
