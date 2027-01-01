const test = require("node:test");
const assert = require("node:assert");
const { readinessFor, gapProgress, projectedReadiness } = require("../lib/score");

const requirements = [
  { skill: "Testing", importance: "core", targetLevel: 2 },
  { skill: "TypeScript", importance: "important", targetLevel: 3 }
];

test("a met requirement earns full credit", () => {
  const score = readinessFor([], requirements);
  assert.strictEqual(score, 100);
});

test("a gap costs credit in proportion to its importance and distance", () => {
  const gaps = [{ skill: "Testing", currentLevel: 0, targetLevel: 2 }];
  const score = readinessFor(gaps, requirements);
  assert.ok(score > 0 && score < 100);
  assert.strictEqual(score, 50);
});

test("nothing met is zero, not a crash", () => {
  const gaps = [
    { skill: "Testing", currentLevel: 0, targetLevel: 2 },
    { skill: "TypeScript", currentLevel: 0, targetLevel: 3 }
  ];
  assert.strictEqual(readinessFor(gaps, requirements), 0);
  assert.strictEqual(readinessFor([], []), 0);
});

test("progress maps completed tasks onto gaps", () => {
  const plan = { weeks: [{ week: 1, tasks: [
    { id: "w1-t1", gap: "Testing", hours: 2 },
    { id: "w1-t2", gap: "Testing", hours: 2 },
    { id: "w1-t3", gap: "TypeScript", hours: 2 }
  ] }] };
  const gaps = [
    { skill: "Testing", currentLevel: 0, targetLevel: 2, severity: "critical" },
    { skill: "TypeScript", currentLevel: 2, targetLevel: 3, severity: "major" }
  ];
  const progress = gapProgress(gaps, plan, ["w1-t1"]);
  assert.strictEqual(progress[0].done, 1);
  assert.strictEqual(progress[0].total, 2);
  assert.strictEqual(progress[1].done, 0);
});

test("finishing every task reaches full readiness", () => {
  const plan = { weeks: [{ week: 1, tasks: [
    { id: "w1-t1", gap: "Testing", hours: 2 },
    { id: "w1-t2", gap: "TypeScript", hours: 2 }
  ] }] };
  const analysis = { requirements, gaps: [
    { skill: "Testing", currentLevel: 0, targetLevel: 2 },
    { skill: "TypeScript", currentLevel: 0, targetLevel: 3 }
  ] };
  assert.strictEqual(projectedReadiness(analysis, plan, []), 0);
  assert.strictEqual(projectedReadiness(analysis, plan, ["w1-t1", "w1-t2"]), 100);
});
