const { generateJson, LlmError } = require("../lib/llm");
const { profilePrompt, gapsPrompt, planPrompt } = require("../lib/prompts");
const { validateProfile, validateGaps, validatePlan } = require("../lib/validate");
const { rubricFor } = require("../lib/rubrics");
const { readinessFor } = require("../lib/score");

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
      const { system, user } = gapsPrompt(intake, profile, rubric);
      const result = await generateJson("gaps", system, user, validateGaps, { temperature: 0.25, maxTokens: 1700 });
      res.status(200).json({
        stage,
        requirements: result.requirements,
        gaps: result.gaps,
        strengths: result.strengths,
        fitNote: result.fitNote,
        readiness: readinessFor(result.gaps, result.requirements),
        rubric: { label: rubric.label, note: rubric.note },
        ms: Date.now() - started
      });
      return;
    }

    if (stage === "plan") {
      const gaps = validateGaps(body.analysis);
      const { system, user } = planPrompt(intake, gaps.gaps, intake.hoursPerWeek);
      const plan = await generateJson("plan", system, user, validatePlan, { temperature: 0.4, maxTokens: 2400 });
      res.status(200).json({ stage, plan, ms: Date.now() - started });
      return;
    }

    res.status(400).json({ error: "Unknown stage." });
  } catch (error) {
    const status = error instanceof LlmError ? error.status : 500;
    res.status(status).json({ error: error.message || "Something went wrong.", detail: error.detail || "" });
  }
};
