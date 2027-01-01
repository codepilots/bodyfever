// Every spoken line that does not depend on the news.
import recipes from '../data/minigames.json' with { type: 'json' };
import { localGames } from '../api/daily.js';
import { bulletin, lineup } from '../src/broadcast-script.js';
import { directions } from '../src/guidance.js';
import { MOVES } from '../src/moves.js';

export function fixedLines() {
  // Hiding every other move makes lineup() offer each possible boss move in turn.
  const bosses = new Map();
  for (const hidden of Object.keys(MOVES)) {
    for (const also of Object.keys(MOVES)) {
      for (const game of lineup({ games: [{ move: hidden }, { move: also }] }).slice(2)) bosses.set(game.move, game);
    }
  }
  const hide = [...bosses.keys()];
  for (let i = 0; i < hide.length; i++) {
    for (const game of lineup({ games: hide.slice(0, i).map((move) => ({ move })) }).slice(i)) bosses.set(game.move, game);
  }
  const games = Object.entries(recipes).flatMap(([key, moves]) => moves.map((move) => ({ key, move, target: 2 })));
  const local = localGames.map((rule) => { const [key, move] = rule.split('/'); return { key, move, target: 2 }; });
  const spoken = (game) => { const { text, win, miss } = bulletin(game); return [text, win, miss]; };
  return [...new Set([
    ...[...games, ...bosses.values()].flatMap(directions),
    ...[...local, ...bosses.values()].flatMap(spoken),
  ])];
}
