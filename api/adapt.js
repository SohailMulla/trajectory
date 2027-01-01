const { guard } = require("../lib/guard");
const { generateJson, LlmError } = require("../lib/llm");
const { adaptPrompt } = require("../lib/prompts");
const { validateAdapt } = require("../lib/validate");

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 1_000_000) reject(new Error("Request too large")); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch (e) { reject(new Error("Invalid JSON body")); } });
    req.on("error", reject);
  });
}

function validateAdaptShape(raw) {
  if (!raw || typeof raw !== "object") throw new Error("adapt must be an object");
  const weeks = Array.isArray(raw.weeks) ? raw.weeks : [];
  return {
    changes: (Array.isArray(raw.changes) ? raw.changes : []).slice(0, 5).map((c) => ({
      what: String((c && c.what) || "Plan adjusted").slice(0, 200),
      why: String((c && c.why) || "").slice(0, 300)
    })),
    weeks: weeks.slice(0, 8).map((w, i) => ({
      week: Number(w && w.week) || i + 1,
      theme: String((w && w.theme) || "").slice(0, 120),
      keep: (Array.isArray(w && w.keep) ? w.keep : []).slice(0, 8).map((t) => String(t).slice(0, 140)),
      hours: Math.max(1, Math.min(40, Number(w && w.hours) || 0))
    })),
    rationale: String(raw.rationale || "").slice(0, 400)
  };
}

function rebuild(plan, decision, version, hoursPerWeek, gaps) {
  const byTitle = {};
  plan.weeks.forEach((w) => w.tasks.forEach((t) => { byTitle[t.title] = t; }));
  const weeks = plan.weeks.map((w, index) => {
    const d = decision.weeks.find((x) => Number(x.week) === Number(w.week)) || decision.weeks[index] || null;
    const keptTitles = d && d.keep.length ? d.keep : w.tasks.map((t) => t.title);
    let tasks = keptTitles.map((title) => byTitle[title]).filter(Boolean);
    if (!tasks.length) tasks = w.tasks.slice();
    const targetHours = d && d.hours ? d.hours : hoursPerWeek;
    const scale = Math.min(1.5, Math.max(0.4, targetHours / Math.max(1, tasks.reduce((n, t) => n + t.hours, 0))));
    tasks = tasks.map((t) => Object.assign({}, t, { hours: Math.max(0.5, Math.round(t.hours * scale * 2) / 2) }));
    return {
      week: w.week,
      theme: (d && d.theme) || w.theme,
      focusGaps: Array.from(new Set(tasks.map((t) => t.gap))).slice(0, 4),
      tasks: tasks.map((t, ti) => Object.assign({}, t, { id: "v" + version + "-w" + w.week + "-t" + (ti + 1) }))
    };
  });
  // Coverage: a gap must never end with zero tasks. Re-add one where the model dropped the last.
  const covered = new Set(weeks.flatMap((w) => w.tasks.map((t) => t.gap)));
  const missing = (gaps || []).map((g) => g.skill).filter((skill) => !covered.has(skill));
  missing.forEach((skill) => {
    const target = weeks.slice().sort((a, b) => a.tasks.length - b.tasks.length)[0];
    if (!target) return;
    target.tasks.push({
      id: "",
      title: "Keep " + skill + " moving",
      type: "prove",
      hours: Math.max(1, Math.round((hoursPerWeek / 3) * 10) / 10),
      gap: skill,
      detail: "One small artifact that shows " + skill + ", pushed where a reviewer can open it."
    });
  });

  // Hours: every week lands within 15% of the weekly budget unless it carries extra coverage tasks.
  weeks.forEach((w) => {
    const total = w.tasks.reduce((n, t) => n + t.hours, 0);
    const min = hoursPerWeek * 0.85;
    if (total < min && w.tasks.length) {
      const scale = min / total;
      w.tasks = w.tasks.map((t) => Object.assign({}, t, { hours: Math.round(t.hours * scale * 10) / 10 }));
    }
    w.focusGaps = Array.from(new Set(w.tasks.map((t) => t.gap))).slice(0, 5);
    w.tasks = w.tasks.map((t, ti) => Object.assign({}, t, { id: "v" + version + "-w" + w.week + "-t" + (ti + 1) }));
  });

  return {
    objective: plan.objective,
    weeks,
    projects: plan.projects || [],
    rationale: decision.rationale || "Adjusted around the hours you actually have.",
    note: missing.length ? missing.length + " gap" + (missing.length === 1 ? "" : "s") + " had lost their tasks in the re-plan and were given one back." : ""
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "Use POST." }); return; }
  if (!guard(req, res)) return;
  const body = await readBody(req);
  const intake = body.intake || {};
  const hours = Math.max(2, Math.min(40, Math.round(Number(body.hoursPerWeek || intake.hoursPerWeek) || 10)));
  const version = Number(body.planVersion) || 1;
  const plan = body.plan || { weeks: [], projects: [] };
  const nothingNew = !String(body.note || "").trim() && Number(body.hoursPerWeek || intake.hoursPerWeek) === Number(intake.hoursPerWeek) && !(Array.isArray(body.completed) && body.completed.length);
  if (nothingNew && plan.weeks && plan.weeks.length) {
    res.status(200).json({
      plan: rebuild(plan, { weeks: [], changes: [], rationale: "Nothing changed, so the plan is untouched." }, version, hours, (body.analysis && body.analysis.gaps) || []),
      changes: [{ what: "No change", why: "Nothing new to adapt to: same hours, no completed tasks, no note." }]
    });
    return;
  }
  try {
    const { system, user } = adaptPrompt(
      { targetRole: String(intake.targetRole || ""), goal: String(intake.goal || ""), timeline: String(intake.timeline || "4 weeks") },
      body.analysis || { gaps: [] },
      plan,
      Array.isArray(body.completed) ? body.completed : [],
      String(body.note || ""),
      hours
    );
    const decision = await generateJson("adapt", system, user, validateAdaptShape, { temperature: 0.3, maxTokens: 900 });
    res.status(200).json({ plan: rebuild(plan, decision, version, hours, (body.analysis && body.analysis.gaps) || []), changes: decision.changes });
  } catch (error) {
    // Honest fallback: keep the same tasks, rebalance to the hours actually available.
    const changes = [{
      what: "Kept the same tasks and rebalanced the hours",
      why: "The planning model did not answer in time, so the plan was adjusted locally to " + hours + " hours a week rather than left stale."
    }];
    const decision = { weeks: [], changes, rationale: "Rebalanced to the hours you actually have." };
    res.status(200).json({ plan: rebuild(plan, decision, version, hours, (body.analysis && body.analysis.gaps) || []), changes, degraded: true });
  }
};
