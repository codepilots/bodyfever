import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {cachedProgramme} from "../api/daily.js";

test("a live programme is made once a day; a fallback is never saved", async () => {
  const folder = await mkdtemp(join(tmpdir(), "bodyfever-"));
  const dir = pathToFileURL(folder + "/");
  let calls = 0;
  let live = false;
  const make = async (day) => ({version: 2, day, live, games: Array(5).fill({n: ++calls})});
  const get = (day) => cachedProgramme(day, "unused", {dir, make});
  try {
    await get("2027-01-01");
    await get("2027-01-01");
    assert.equal(calls, 2, "fallbacks are retried");
    live = true;
    const first = await get("2027-01-01");
    assert.deepEqual(await get("2027-01-01"), first);
    assert.equal(calls, 3);
    await get("2027-01-02");
    assert.equal(calls, 4, "a new day asks again");
  } finally {
    await rm(folder, {recursive: true});
  }
});
