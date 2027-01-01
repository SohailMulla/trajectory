const buckets = new Map();

function guard(req, res) {
  const origin = req.headers && req.headers.origin;
  if (origin) {
    let host = "";
    try { host = new URL(origin).hostname; } catch (e) { host = ""; }
    const ok = /(^|\.)vercel\.app$/.test(host) || host === "localhost" || host === "127.0.0.1";
    if (!ok) {
      res.status(403).json({ error: "This endpoint only answers the app's own pages." });
      return false;
    }
  }
  const ip = (req.headers && (req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || "anon";
  const now = Date.now();
  const bucket = buckets.get(ip) || { count: 0, started: now };
  if (now - bucket.started > 60000) { bucket.count = 0; bucket.started = now; }
  bucket.count += 1;
  buckets.set(ip, bucket);
  if (bucket.count > 25) {
    res.status(429).json({ error: "Too many requests in a minute. Wait a moment and try again." });
    return false;
  }
  return true;
}

module.exports = { guard };
