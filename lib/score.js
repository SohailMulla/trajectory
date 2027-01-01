const WEIGHT = { core: 3, important: 2, nice: 1 };

function readinessFor(gaps, requirements) {
  if (!requirements || !requirements.length) return 0;
  let total = 0;
  let earned = 0;
  for (const req of requirements) {
    const weight = WEIGHT[req.importance] || 1;
    total += weight * req.targetLevel;
    const gap = (gaps || []).find((g) => String(g.skill).toLowerCase() === String(req.skill).toLowerCase());
    const current = gap ? Number(gap.currentLevel) || 0 : req.targetLevel;
    earned += weight * Math.min(current, req.targetLevel);
  }
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((earned / total) * 100)));
}

function gapProgress(gaps, plan, completed) {
  const done = new Set(completed || []);
  const tasks = (plan && plan.weeks ? plan.weeks.flatMap((w) => w.tasks || []) : []);
  return (gaps || []).map((gap) => {
    const mine = tasks.filter((t) => t.gap === gap.skill);
    const doneCount = mine.filter((t) => done.has(t.id)).length;
    return {
      skill: gap.skill,
      severity: gap.severity,
      total: mine.length,
      done: doneCount,
      ratio: mine.length ? doneCount / mine.length : 0
    };
  });
}

function projectedReadiness(analysis, plan, completed) {
  const progress = gapProgress(analysis.gaps, plan, completed);
  const lifted = (analysis.gaps || []).map((gap) => {
    const p = progress.find((x) => x.skill === gap.skill);
    const current = p ? gap.currentLevel + (gap.targetLevel - gap.currentLevel) * p.ratio : gap.currentLevel;
    return Object.assign({}, gap, { currentLevel: Math.min(gap.targetLevel, Math.round(current)) });
  });
  return readinessFor(lifted, analysis.requirements);
}

module.exports = { readinessFor, gapProgress, projectedReadiness };
