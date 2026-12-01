import assert from "node:assert/strict";
import test from "node:test";
import { getImpactProgress, IMPACT_LEVELS } from "./impact";

test("the six supplied Learnova milestones unlock at their exact hour values", () => {
  assert.deepEqual(IMPACT_LEVELS.map(({ hours }) => hours), [5, 15, 30, 50, 100, 200]);
  for (const level of IMPACT_LEVELS) {
    assert.equal(getImpactProgress(level.hours).earned?.hours, level.hours);
  }
});

test("hours below each milestone do not unlock that milestone", () => {
  for (let index = 0; index < IMPACT_LEVELS.length; index += 1) {
    const level = IMPACT_LEVELS[index];
    assert.ok(level);
    assert.equal(getImpactProgress(level.hours - 0.01).next?.hours, level.hours);
  }
});