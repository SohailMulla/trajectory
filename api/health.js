const { llmStatus, generateJson } = require("../lib/llm");

module.exports = async function handler(req, res) {
  const status = llmStatus();
  const url = new URL(req.url, "http://localhost");
  if (url.searchParams.get("probe") !== "1") {
    res.status(200).json({ ok: true, ...status });
    return;
  }
  const started = Date.now();
  try {
    const result = await generateJson(
      "probe",
      "You are a health check. Return JSON only.",
      'Return exactly {"ok":true,"note":"reachable"}',
      (raw) => (raw && raw.ok === true ? { note: String(raw.note || "reachable") } : (() => { throw new Error("probe shape"); })()),
      { temperature: 0, maxTokens: 40 }
    );
    res.status(200).json({ ok: true, ...status, probe: result, ms: Date.now() - started });
  } catch (error) {
    res.status(502).json({ ok: false, ...status, error: error.message, detail: error.detail || "", ms: Date.now() - started });
  }
};
