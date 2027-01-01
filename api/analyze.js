const { generateJson, LlmError } = require("../lib/llm");
const { profilePrompt, gapsPrompt, planPrompt } = require("../lib/prompts");
const { validateProfile, validateGaps, validateAssessments, validatePlan } = require("../lib/validate");
const { rubricFor, RUBRICS } = require("../lib/rubrics");
const { readinessFor } = require("../lib/score");

function friendly(message) {
  const m = String(message || "");
  if (/abort/i.test(m)) return "That pass took too long and was stopped. Nothing was lost - try again.";
  if (/empty response/i.test(m)) return "The model returned nothing usable that time. Try again.";
  if (/rejected the API key/i.test(m)) return "The AI provider rejected the server key. This is a configuration problem, not your material.";
  if (/JSON|Unexpected token|Unterminated/i.test(m)) return "The model's answer came back malformed and could not be read. Try again.";
  if (/AI step failed/i.test(m)) return "The model did not finish that pass. Try again.";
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
      const rank = { core: 3, important: 2, nice: 1 };
      const gaps = [];
      for (const req of base.requirements) {
        const found = result.assessments.find((a) => a.skill.toLowerCase().trim() === req.skill.toLowerCase().trim());
        if (found && found.currentLevel >= req.targetLevel) continue;
        if (!found) {
          gaps.push({
            skill: req.skill,
            currentLevel: 0,
            targetLevel: req.targetLevel,
            severity: req.importance === "core" ? "critical" : req.importance === "important" ? "major" : "minor",
            evidenceKind: "missing",
            evidence: "The scorer returned no assessment for this requirement, so it cannot be credited.",
            why: req.why,
            proofTask: "Produce one artifact that demonstrates " + req.skill + " and link it from a project."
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
      const { system, user } = planPrompt(intake, gaps.gaps, intake.hoursPerWeek, profile, weeks);
      const plan = await generateJson("plan", system, user, validatePlan, { temperature: 0.4, maxTokens: 2600 });
      plan.weeks.forEach((w) => {
        if (!w.focusGaps || !w.focusGaps.length) {
          w.focusGaps = Array.from(new Set(w.tasks.map((t) => t.gap))).slice(0, 4);
        }
      });
      res.status(200).json({ stage, plan, ms: Date.now() - started });
      return;
    }

    res.status(400).json({ error: "Unknown stage." });
  } catch (error) {
    const status = error instanceof LlmError ? error.status : 500;
    res.status(status).json({ error: friendly(error.message || "Something went wrong."), detail: error.detail || "" });
  }
};
