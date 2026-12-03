// Vercel serverless function: GET /api/proxy?url=<link>
// Chạy phía server nên không bị CORS. Chỉ cho phép các domain trong ALLOWED_HOSTS (chống bị lạm dụng làm proxy mở).
const ALLOWED = (process.env.ALLOWED_HOSTS || "sms222.us")
  .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  try {
    const raw = new URL(req.url, "http://localhost").searchParams.get("url");
    const target = new URL(raw);
    const host = target.hostname.toLowerCase();
    const ok = ["http:", "https:"].includes(target.protocol) &&
      ALLOWED.some(h => host === h || host.endsWith("." + h));
    if (!ok) { res.statusCode = 403; return res.end("Domain không được phép: " + host); }

    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(target, { signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0" } });
    clearTimeout(t);
    const text = await r.text();
    res.statusCode = r.status;
    res.end(text);
  } catch (e) {
    res.statusCode = 502;
    res.end("proxy error: " + (e.name === "AbortError" ? "timeout" : e.message));
  }
}
