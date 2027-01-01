const test = require("node:test");
const assert = require("node:assert");
const { validateProfile, validateAssessments, validateWeek } = require("../lib/validate");

test("a profile without skills is rejected", () => {
  assert.throws(() => validateProfile({ headline: "x", summary: "y", skills: [] }), /skills/);
});

test("a profile with three skills is accepted and levels are clamped", () => {
  const profile = validateProfile({
    headline: "h",
    summary: "s",
    skills: [
      { name: "a", level: 9, evidence: "e" },
      { name: "b", level: -2, evidence: "e" },
      { name: "c", level: 2.6, evidence: "e" }
    ]
  });
  assert.deepStrictEqual(profile.skills.map((s) => s.level), [4, 0, 3]);
});

test("sparse assessments do not throw", () => {
  const result = validateAssessments({
    assessments: [
      { skill: "Testing", currentLevel: "0" },
      { name: "TypeScript", level: 3, evidence: "portfolio" }
    ]
  });
  assert.strictEqual(result.assessments.length, 2);
  assert.match(result.assessments[0].evidence, /No evidence/);
  assert.strictEqual(result.assessments[1].currentLevel, 3);
});

test("a week without tasks is rejected", () => {
  assert.throws(() => validateWeek({ theme: "x", tasks: [] }), /tasks/);
});
