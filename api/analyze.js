const { generateJson, LlmError } = require("../lib/llm");
const { profilePrompt, gapsPrompt, weekPrompt, projectsPrompt } = require("../lib/prompts");
const { validateProfile, validateGaps, validateAssessments, validateWeek, validateProjects } = require("../lib/validate");
const { rubricFor, RUBRICS } = require("../lib/rubrics");
const { readinessFor } = require("../lib/score");
const { guard } = require("../lib/guard");

const rank = { critical: 0, major: 1, minor: 2, core: 3, important: 2, nice: 1 };

function friendly(message) {
  const m = String(message || "");
  if (/abort/i.test(m)) return "That pass took too long and was stopped. Nothing was lost - try again.";
  if (/empty response/i.test(m)) return "The model returned nothing usable that time. Try again.";
  if (/rejected the API key/i.test(m)) return "The AI provider rejected the server key. This is a configuration problem, not your material.";
  if (/JSON|Unexpected token|Unterminated/i.test(m)) return "The model's answer came back malformed and could not be read. Try again.";
  if (/AI step failed/i.test(m)) return "The model did not finish that pass. Try again.";
  if (/must be (an array|a non-empty string|a number)/i.test(m)) return "That pass came back incomplete. Try again.";
  if (/did not line up with the role/i.test(m)) return "The scoring pass did not line up with the role requirements. Try again - it usually settles on the second run.";
  return m;
}

// A dead link is worse than no link: check the gap resources before the UI shows them.
// A network failure is not proof the page is gone, so it keeps the link.
async function aliveLinks(urls) {
  const unique = Array.from(new Set((urls || []).filter(Boolean)));
  const pairs = await Promise.all(unique.map(async (url) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal, headers: { "user-agent": "Trajectory link check" } });
      return [url, res.status < 400];
    } catch (e) {
      return [url, true];
    } finally {
      clearTimeout(timer);
    }
  }));
  return new Map(pairs);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body && typeof req.body === "object") return resolve(req.body);
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) reject(new Error("Request too large"));
    });
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); } catch (e) { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

function cleanIntake(raw) {
  const intake = raw || {};
  const hours = Number(intake.hoursPerWeek);
  return {
    targetRole: String(intake.targetRole || "frontend").slice(0, 80),
    goal: String(intake.goal || "").slice(0, 400),
    hoursPerWeek: isFinite(hours) ? Math.max(2, Math.min(40, Math.round(hours))) : 10,
    timeline: String(intake.timeline || "4 weeks").slice(0, 60),
    profileText: String(intake.profileText || "").slice(0, 14000)
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Use POST." });
    return;
  }
  if (!guard(req, res)) return;
  const started = Date.now();
  try {
    const body = await readBody(req);
    const stage = String(body.stage || "");
    const intake = cleanIntake(body.intake);

    if (stage === "parse") {
      if (intake.profileText.trim().length < 80) {
        res.status(400).json({ error: "Add a bit more material: a resume, project list or notes (at least a few lines)." });
        return;
      }
      const { system, user } = profilePrompt(intake);
      const profile = await generateJson("parse", system, user, validateProfile, { temperature: 0.2, maxTokens: 1300 });
      res.status(200).json({ stage, profile, ms: Date.now() - started });
      return;
    }

    if (stage === "gaps") {
      const profile = validateProfile(body.profile);
      const rubric = rubricFor(intake.targetRole);
      const base = rubric.requirements.length ? rubric : { label: rubric.label, note: rubric.note, requirements: RUBRICS.fullstack.requirements };
      const { system, user } = gapsPrompt(intake, profile, base);
      const result = await generateJson("gaps", system, user, validateAssessments, { temperature: 0.25, maxTokens: 1800 });
      const norm = (value) => String(value || "").toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z0-9+ ]/g, " ").replace(/\s+/g, " ").trim();
      const ALIASES = {
        testing: ["test", "tests", "unit testing", "integration testing", "vitest", "jest", "testing library"],
        typescript: ["ts", "typed javascript", "type safety", "typescript in production"],
        accessibility: ["a11y", "aria", "semantics", "semantic html", "screen reader"],
        performance: ["web performance", "core web vitals", "lighthouse", "bundle size", "profiling"],
        "git workflow": ["git", "code review", "pull requests", "prs", "version control"],
        deployment: ["ci", "ci cd", "pipelines", "github actions", "continuous integration"],
        css: ["styling", "layout", "design system", "responsive design", "tailwind"],
        "api integration": ["data fetching", "rest", "http", "api design"],
        sql: ["postgres", "database queries", "relational databases"],
        cloud: ["aws", "gcp", "azure", "devops", "infrastructure"]
      };
      const keyOf = (value) => {
        const n = norm(value);
        for (const key of Object.keys(ALIASES)) {
          if (n.indexOf(norm(key)) >= 0) return norm(key);
          if (ALIASES[key].some((alias) => n.indexOf(norm(alias)) >= 0)) return norm(key);
        }
        return n;
      };
      const assessed = new Map();
      for (const a of result.assessments) {
        const key = keyOf(a.skill);
        if (key && !assessed.has(key)) assessed.set(key, a);
      }
      const matched = base.requirements.map((req) => ({ req, found: assessed.get(keyOf(req.skill)) || null }));
      const unmatchedCore = matched.filter((m) => !m.found && m.req.importance === "core").length;
      if (unmatchedCore >= 2 || matched.filter((m) => !m.found).length > Math.ceil(base.requirements.length * 0.5)) {
        throw new LlmError("The scoring pass did not line up with the role requirements. Try again.", 502, "unmatched requirements");
      }
      const gaps = [];
      for (const { req, found } of matched) {
        if (found && found.currentLevel >= req.targetLevel) continue;
        if (!found) {
          gaps.push({
            skill: req.skill,
            currentLevel: 0,
            targetLevel: req.targetLevel,
            severity: req.importance === "core" ? "critical" : req.importance === "important" ? "major" : "minor",
            evidenceKind: "missing",
            evidence: "This run did not assess this requirement, so nothing is credited for it yet.",
            why: req.why,
            proofTask: "One small, checkable piece of work that shows " + req.skill + ", linked from a repository or a live page.",
            resource: null
          });
          continue;
        }
        const distance = req.targetLevel - found.currentLevel;
        let severity = "minor";
        if (req.importance === "core" && (distance >= 2 || found.evidenceKind === "missing")) severity = "critical";
        else if ((req.importance === "core" && distance >= 1) || (req.importance === "important" && distance >= 2) || found.evidenceKind === "missing") severity = "major";
        gaps.push({
          skill: req.skill,
          currentLevel: found.currentLevel,
          targetLevel: req.targetLevel,
          severity,
          evidenceKind: found.evidenceKind,
          evidence: found.evidence,
          why: req.why,
          proofTask: found.proofTask || "A small artifact that demonstrates " + req.skill + ", linked from a project a reviewer can open.",
          resource: found.resource || null
        });
      }
      gaps.sort((a, b) => rank[b.severity === "critical" ? "core" : b.severity === "major" ? "important" : "nice"] - rank[a.severity === "critical" ? "core" : a.severity === "major" ? "important" : "nice"]);
      const linkOk = await aliveLinks(gaps.map((g) => g.resource && g.resource.url));
      gaps.forEach((g) => { if (g.resource && linkOk.get(g.resource.url) === false) g.resource = null; });
      res.status(200).json({
        stage,
        requirements: base.requirements,
        gaps,
        strengths: result.strengths,
        fitNote: result.fitNote,
        readiness: readinessFor(gaps, base.requirements),
        rubric: { label: base.label, note: base.note },
        ms: Date.now() - started
      });
      return;
    }

    if (stage === "plan") {
      const gaps = validateGaps(body.analysis);
      const profile = body.profile ? validateProfile(body.profile) : null;

      // Timeline: read the number and its unit, never silently clamp without saying so.
      const rawTimeline = String(intake.timeline || "4 weeks");
      const number = parseInt(rawTimeline.replace(/[^0-9]/g, ""), 10) || 4;
      const unitWeeks = /month/i.test(rawTimeline) ? 4 : /day/i.test(rawTimeline) ? 0.2 : 1;
      let weeks = Math.round(number * unitWeeks);
      let timelineNote = "";
      if (weeks < 2) { weeks = 2; timelineNote = "A timeline of " + rawTimeline + " was expanded to 2 weeks, the shortest plan that can cover these gaps."; }
      if (weeks > 8) { weeks = 8; timelineNote = "A timeline of " + rawTimeline + " was compressed to 8 weeks, the longest plan this planner builds; the remaining work would be a second plan."; }

      if (!gaps.gaps.length) {
        res.status(200).json({
          stage,
          plan: { objective: "No gaps found against this rubric, so there is nothing to schedule.", weeks: [], projects: [], rationale: "Keep shipping evidence: one new artifact per month keeps the profile current.", note: timelineNote },
          ms: Date.now() - started
        });
        return;
      }

      // Assign every gap to a week, most severe first, so no week repeats another's work.
      const ordered = gaps.gaps.slice().sort((a, b) => (rank[a.severity] || 0) - (rank[b.severity] || 0));
      const buckets = Array.from({ length: weeks }, () => []);
      ordered.forEach((g, i) => { buckets[i % weeks].push(g); });
      // Every week needs at least one gap; borrow the top gap if a bucket is empty.
      buckets.forEach((bucket) => { if (!bucket.length) bucket.push(ordered[0]); });

      const PLACEHOLDERS = ["short theme", "short task", "gap skill", "real-free-docs-url", "one sentence", "<no gap recorded>", "what changed"];
      const looksLikePlaceholder = (week) => {
        const text = JSON.stringify(week).toLowerCase();
        return PLACEHOLDERS.some((p2) => text.indexOf(p2) >= 0);
      };

      const runWeek = async (index) => {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const taskCount = Math.min(5, Math.max(3, buckets[index].length));
            const p2 = weekPrompt(intake, gaps.gaps, intake.hoursPerWeek, index + 1, weeks, buckets[index], taskCount);
            const week = await generateJson("plan-week", p2.system, p2.user, validateWeek, { temperature: 0.35, maxTokens: 900 });
            if (looksLikePlaceholder(week)) continue;
            const allowed = buckets[index].map((g) => g.skill);
            week.tasks.forEach((t) => { if (allowed.indexOf(t.gap) < 0) t.gap = allowed[0] || t.gap; });
            return week;
          } catch (error) {
            if (attempt === 1) return null;
          }
        }
        return null;
      };

      const proj = projectsPrompt(intake, gaps.gaps, profile);
      const weekJobs = buckets.map((_, i) => runWeek(i));
      const projectsJob = generateJson("plan-projects", proj.system, proj.user, validateProjects, { temperature: 0.35, maxTokens: 800 })
        .then((value) => (value && value.length ? value : null))
        .catch(() => null);
      const [weekResults, projects] = await Promise.all([Promise.all(weekJobs), projectsJob]);

      const fallbackWeek = (index) => {
        const bucket = buckets[index].length ? buckets[index] : [ordered[0]];
        const perTask = Math.max(1, Math.round((intake.hoursPerWeek / 3) * 10) / 10);
        return {
          fallback: true,
          theme: "Work on " + bucket.map((g) => g.skill).join(" and "),
          tasks: [
            { title: "Read the core material for " + bucket[0].skill, type: "learn", hours: perTask, gap: bucket[0].skill, detail: "Work through the official documentation and write down three things you did not know." },
            { title: "Build one small piece using " + bucket[0].skill, type: "build", hours: perTask, gap: bucket[0].skill, detail: "Keep it under a day of work and make it run end to end." },
            { title: "Publish the evidence for " + (bucket[1] ? bucket[1].skill : bucket[0].skill), type: "prove", hours: perTask, gap: bucket[1] ? bucket[1].skill : bucket[0].skill, detail: "Push it to a repo with a README a reviewer can follow." }
          ]
        };
      };

      const assembled = [];
      for (let i = 0; i < weeks; i++) {
        const week = weekResults[i] || fallbackWeek(i);
        assembled.push({
          week: i + 1,
          theme: week.theme,
          fallback: Boolean(week.fallback),
          focusGaps: Array.from(new Set(week.tasks.map((t) => t.gap))).slice(0, 4),
          tasks: week.tasks.map((t, ti) => Object.assign({}, t, { id: "w" + (i + 1) + "-t" + (ti + 1) }))
        });
      }

      // Coverage check: every gap must own at least one task, even on a very short timeline.
      const coveredSkills = new Set(assembled.flatMap((w) => w.tasks.map((t2) => t2.gap)));
      const unscheduled = ordered.map((g) => g.skill).filter((skill) => !coveredSkills.has(skill));
      unscheduled.forEach((skill) => {
        const target = assembled.slice().sort((a, b) => a.tasks.length - b.tasks.length)[0];
        if (!target) return;
        target.tasks.push({
          title: "Prove " + skill,
          type: "prove",
          hours: Math.max(1, Math.round((intake.hoursPerWeek / 4) * 10) / 10),
          gap: skill,
          detail: "One small artifact that shows " + skill + ", pushed where a reviewer can open it."
        });
        target.tasks = target.tasks.map((t2, ti) => Object.assign({}, t2, { id: "w" + target.week + "-t" + (ti + 1) }));
      });

      const plan = {
        objective: "Close the " + gaps.gaps.length + " gaps between this profile and a " + (intake.targetRole || "target") + " role, ending in evidence a reviewer can open.",
        weeks: assembled,
        projects: projects || [],
        rationale: "Each gap is scheduled once, most severe first, and every task ends in something a hiring manager can check rather than a course finished.",
        note: [timelineNote, unscheduled.length ? unscheduled.length + " gap" + (unscheduled.length === 1 ? "" : "s") + " did not fit the weeks you chose, so they were added as proof tasks at the end of the shortest week." : ""].filter(Boolean).join(" ")
      };
      res.status(200).json({ stage, plan, ms: Date.now() - started });
      return;
    }

    res.status(400).json({ error: "Unknown stage." });
  } catch (error) {
    const status = error instanceof LlmError ? error.status : 500;
    res.status(status).json({ error: friendly(error.message || "Something went wrong."), detail: error.detail || "" });
  }
};
