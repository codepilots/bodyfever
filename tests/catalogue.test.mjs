import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MOVES} from "../src/moves.js";
import {proposal} from "../src/catalogue.js";

const data = {};
for (const key of ["nhs-minigames","news-themes","characters","modifiers","mechanics","minigames","failures"]) {
  data[key] = JSON.parse(readFileSync(new URL(`../data/${key}.json`,import.meta.url)));
}
test("all original proposals resolve", () => {
  const names = new Set();
  for (const exercise in data["nhs-minigames"].exercises) {
    for (const id in data["news-themes"]) {
      const game = proposal(data,exercise,id);
      assert.doesNotMatch(game.description,/undefined|[{}]/);
      names.add(game.name);
    }
  }
  assert.equal(names.size,2550);
});
test("every playable recipe has a detector and outcome", () => {
  for (const rule in data.mechanics) {
    assert.ok(data.failures[rule]);
    for (const move of data.minigames[rule]) assert.ok(MOVES[move]);
  }
});
