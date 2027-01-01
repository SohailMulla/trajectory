const { guard } = require("../lib/guard");
const { generateJson, LlmError } = require("../lib/llm");
const { reportPrompt } = require("../lib/prompts");
const { validateReport } = require("../lib/validate");
const { gapProgress, projectedReadiness, readinessFor } = require("../lib/score");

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
    const analysis = body.analysis || {};
    const plan = body.plan || { weeks: [] };
    const completed = Array.isArray(body.completed) ? body.completed : [];
    const progress = gapProgress(analysis.gaps, plan, completed);
    const doneLog = Array.isArray(body.doneLog) ? body.doneLog.slice(0, 40) : [];
    const { system, user } = reportPrompt(body.intake || {}, analysis, { progress: progress, doneLog: doneLog });
    const report = await generateJson("report", system, user, validateReport, { temperature: 0.4, maxTokens: 1600 });
    res.status(200).json({
      report,
      readiness: readinessFor(analysis.gaps, analysis.requirements),
      projected: projectedReadiness(analysis, plan, completed),
      progress
    });
  } catch (error) {
    res.status(error instanceof LlmError ? error.status : 500).json({ error: (/abort/i.test(String(error.message)) ? "That pass took too long and was stopped. Try again." : error.message) || "Something went wrong.", detail: error.detail || "" });
  }
};
