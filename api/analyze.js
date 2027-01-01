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
      const result = await generateJson("gaps", system, user, validateAssessments, { temperature: 0.25, maxTokens: 1200 });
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
            proofTask: "One small, checkable piece of work that shows " + req.skill + ", linked from a repository or a live page."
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
          proofTask: found.proofTask || "A small artifact that demonstrates " + req.skill + ", linked from a project a reviewer can open."
        });
      }
      gaps.sort((a, b) => rank[b.severity === "critical" ? "core" : b.severity === "major" ? "important" : "nice"] - rank[a.severity === "critical" ? "core" : a.severity === "major" ? "important" : "nice"]);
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
      const weeks = Math.max(2, Math.min(6, parseInt(String(intake.timeline || "4").replace(/[^0-9]/g, ""), 10) || 4));
      const perWeek = Math.max(2, Math.round(intake.hoursPerWeek / 3));

      const weekJobs = [];
      for (let i = 1; i <= weeks; i++) {
        const p = weekPrompt(intake, gaps.gaps, intake.hoursPerWeek, i, weeks);
        weekJobs.push(generateJson("plan-week", p.system, p.user, validateWeek, { temperature: 0.4, maxTokens: 900 }).catch(() => null));
      }
      const proj = projectsPrompt(intake, gaps.gaps, profile);
      const projectsJob = generateJson("plan-projects", proj.system, proj.user, validateProjects, { temperature: 0.4, maxTokens: 800 }).catch(() => null);

      const [weekResults, projects] = await Promise.all([Promise.all(weekJobs), projectsJob]);

      const ranked = gaps.gaps.slice().sort((a, b) => (rank[a.severity] || 0) - (rank[b.severity] || 0));
      const fallbackWeek = (index) => {
        const skill = ranked.length ? ranked[index % ranked.length].skill : "the core requirement";
        return {
          theme: "Work on " + skill,
          tasks: [
            { id: "", title: "Read the core material for " + skill, type: "learn", hours: Math.max(1, Math.round(perWeek / 3)), gap: skill, detail: "Work through the official documentation and write down three things you did not know." },
            { id: "", title: "Build one small piece using " + skill, type: "build", hours: Math.max(1, Math.round(perWeek / 3)), gap: skill, detail: "Keep it under a day of work and make it run end to end." },
            { id: "", title: "Publish the evidence for " + skill, type: "prove", hours: Math.max(1, Math.round(perWeek / 3)), gap: skill, detail: "Push it to a repo with a README a reviewer can follow." }
          ]
        };
      };

      const assembled = [];
      for (let i = 0; i < weeks; i++) {
        const week = weekResults[i] || fallbackWeek(i);
        assembled.push({
          week: i + 1,
          theme: week.theme,
          focusGaps: Array.from(new Set(week.tasks.map((t) => t.gap))).slice(0, 4),
          tasks: week.tasks.map((t, ti) => Object.assign({}, t, { id: "w" + (i + 1) + "-t" + (ti + 1) }))
        });
      }
      const plan = {
        objective: "Close the " + gaps.gaps.length + " gaps between this profile and a " + (intake.targetRole || "target") + " role, ending in evidence a reviewer can open.",
        weeks: assembled,
        projects: projects || [],
        rationale: "Weeks run from the most severe gap to the least, and every task ends in something a hiring manager can check rather than a course finished."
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
