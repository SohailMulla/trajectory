const { guard } = require("../lib/guard");
const { generateJson, LlmError } = require("../lib/llm");
const { coachPrompt } = require("../lib/prompts");
const { validateCoach } = require("../lib/validate");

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
    const message = String(body.message || "").trim();
    if (message.length < 3) { res.status(400).json({ error: "Tell the coach what you are stuck on." }); return; }
    const { system, user } = coachPrompt(body.context || {}, message);
    const result = await generateJson("coach", system, user, validateCoach, { temperature: 0.5, maxTokens: 1400 });
    res.status(200).json(result);
  } catch (error) {
    res.status(error instanceof LlmError ? error.status : 500).json({ error: (/abort/i.test(String(error.message)) ? "That pass took too long and was stopped. Try again." : error.message) || "Something went wrong.", detail: error.detail || "" });
  }
};
