import test from "node:test";
import assert from "node:assert/strict";
import { POOL_NORMAL, POOL_RESTRICTED, randomizeAbility } from "../src/ability-randomizer.js";
import { MOVES_NORMAL, MOVES_RESTRICTED, randomizeMove } from "../src/move-randomizer.js";

test("ability pools match the Radical Red restricted and normal pool sizes", () => {
  assert.equal(POOL_RESTRICTED.length, 207);
  assert.equal(POOL_NORMAL.length, 236);
  assert.equal(randomizeAbility(65, 1, 3680165854, POOL_RESTRICTED), 20);
  assert.equal(randomizeAbility(34, 1, 3680165854, POOL_RESTRICTED), 70);
});

test("learnset randomizer uses Trainer ID, species ID, and original move ID", () => {
  assert.equal(MOVES_RESTRICTED.length, 718);
  assert.equal(MOVES_NORMAL.length, 806);
  assert.equal(randomizeMove(3680165854, true, 33, 1375), 450);
  assert.equal(randomizeMove(3680165854, true, 73, 1375), 1);
  assert.equal(randomizeMove(3680165854, true, 0, 1375), 0);
});
