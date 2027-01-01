// Temporary latency probe: one model, one task, real timing. Remove before final submission.
const { gapsPrompt } = require("../lib/prompts");
const { rubricFor } = require("../lib/rubrics");
const { mockFor } = require("../lib/mock");
const { validateAssessments } = require("../lib/validate");

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 200000) reject(new Error("too large")); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch (e) { reject(new Error("bad json")); } });
    req.on("error", reject);
  });
}

module.exports = async function handler(req, res) {
  const body = await readBody(req);
  const model = String(body.model || "").slice(0, 80);
  const task = String(body.task || "tiny");
  const key = process.env.ADAPTION_API_KEY || "";
  const base = (process.env.ADAPTION_BASE_URL || "https://api.prod.adaptionlabs.ai/api/v1").replace(/\/+$/, "");
  if (!key) { res.status(503).json({ error: "no key" }); return; }

  let messages;
  if (task === "gaps") {
    const intake = { targetRole: "frontend", goal: "frontend job", hoursPerWeek: 12, timeline: "4 weeks" };
    const profile = body.profile || mockFor("parse");
    const p = gapsPrompt(intake, profile, rubricFor(body.role || "frontend"));
    messages = [{ role: "system", content: p.system }, { role: "user", content: p.user }];
  } else {
    messages = [{ role: "system", content: "Return JSON only." }, { role: "user", content: 'Return {"ok":true}' }];
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    const r = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: task === "gaps" ? 2000 : 40, response_format: { type: "json_object" } }),
      signal: controller.signal
    });
    const raw = await r.text();
    const ms = Date.now() - started;
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) {}
    const content = parsed && parsed.choices && parsed.choices[0] && parsed.choices[0].message ? parsed.choices[0].message.content : null;
    let validation = null;
    if (content && task === "gaps") {
      try {
        const parsedContent = JSON.parse(content.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim());
        const v = validateAssessments(parsedContent);
        validation = { ok: true, count: v.assessments.length, first: v.assessments[0] && v.assessments[0].skill };
      } catch (e) {
        validation = { ok: false, error: String(e && e.message).slice(0, 200) };
      }
    }
    res.status(200).json({ model, task, status: r.status, ms, bytes: raw.length, contentBytes: content ? content.length : 0, validation, head: content ? content.slice(0, 120) : raw.slice(0, 300) });
  } catch (error) {
    res.status(200).json({ model, task, ms: Date.now() - started, error: String(error && error.message) });
  } finally {
    clearTimeout(timer);
  }
};
