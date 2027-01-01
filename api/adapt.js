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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.status(405).json({ error: "Use POST." }); return; }
  if (!guard(req, res)) return;
  try {
    const body = await readBody(req);
    const intake = body.intake || {};
    const hours = Number(body.hoursPerWeek || intake.hoursPerWeek) || 10;
    const { system, user } = adaptPrompt(
      { targetRole: String(intake.targetRole || ""), goal: String(intake.goal || ""), timeline: String(intake.timeline || "4 weeks") },
      body.analysis,
      body.plan,
      Array.isArray(body.completed) ? body.completed : [],
      String(body.note || ""),
      Math.max(2, Math.min(40, Math.round(hours))),
      Number(body.planVersion) || 1
    );
    const result = await generateJson("adapt", system, user, validateAdapt, { temperature: 0.4, maxTokens: 2600 });
    const version = Number(body.planVersion) || 1;
    result.plan.weeks.forEach((w) => {
      if (!w.focusGaps || !w.focusGaps.length) w.focusGaps = Array.from(new Set(w.tasks.map((t) => t.gap))).slice(0, 4);
      w.tasks.forEach((t) => { t.id = "v" + version + "-" + t.id; });
    });
    if (!result.plan.projects || !result.plan.projects.length) {
      result.plan.projects = (body.plan && body.plan.projects) || [];
    }
    res.status(200).json(result);
  } catch (error) {
    res.status(error instanceof LlmError ? error.status : 500).json({ error: (/abort/i.test(String(error.message)) ? "That pass took too long and was stopped. Try again." : error.message) || "Something went wrong.", detail: error.detail || "" });
  }
};
