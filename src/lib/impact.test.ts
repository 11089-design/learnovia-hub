import assert from "node:assert/strict";
import test from "node:test";
import { getImpactAchievements, getImpactProgress, IMPACT_LEVELS, isValidPreparationHours, PREPARATION_MAX_HOURS } from "./impact";

test("the six supplied Learnova milestones unlock at their exact hour values", () => {
  assert.deepEqual(IMPACT_LEVELS.map(({ hours }) => hours), [5, 15, 30, 50, 100, 200]);
  for (const level of IMPACT_LEVELS) {
    assert.equal(getImpactProgress(level.hours).earned?.hours, level.hours);
  }
});

test("preparation time is capped at 30 minutes per completed session", () => {
  assert.equal(PREPARATION_MAX_HOURS, 0.5);
  assert.equal(isValidPreparationHours(0.5), true);
  assert.equal(isValidPreparationHours(0.51), false);
});

test("the six special achievements use verified contributions", () => {
  const achievements = getImpactAchievements([
    { activity_kind: "initiative", subject: "English language", started_at: "2026-01-10", ended_at: "2026-01-10", verified_countries: ["India"] },
    { activity_kind: "mentoring", subject: "STEM coding", started_at: "2026-04-10", ended_at: "2026-04-10", verified_countries: ["Singapore"] },
  ], 100);
  assert.deepEqual(achievements.map(({ key }) => key), [
    "learners-100", "language-bridge", "stem-educator", "consistent-contributor", "community-builder", "global-educator",
  ]);
});

test("hours below each milestone do not unlock that milestone", () => {
  for (let index = 0; index < IMPACT_LEVELS.length; index += 1) {
    const level = IMPACT_LEVELS[index];
    assert.ok(level);
    assert.equal(getImpactProgress(level.hours - 0.01).next?.hours, level.hours);
  }
});