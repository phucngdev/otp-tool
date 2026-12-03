import { useState, useRef } from "react";

const OTP_RE = /(?<!\d)(\d{4,8})(?!\d)/;

function extractToken(url) {
  try { return new URL(url).searchParams.get("token") || url; } catch { return url; }
}

function parseOtp(text) {
  // Response lỗi dạng {"message":"error","status":"fail"}|2027-02-12 -> 00000
  if (/"status"\s*:\s*"fail"|"message"\s*:\s*"error"/i.test(text)) return "00000";
  // Bỏ ngày giờ để không bị nhầm thành OTP
  const clean = text
    .replace(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/g, " ")
    .replace(/\d{1,2}[-/]\d{1,2}[-/]\d{4}/g, " ")
    .replace(/\d{1,2}:\d{2}(:\d{2})?/g, " ");
  const m = clean.match(/\[[^\]]+\]\s*(\d{4,8})(?!\d)/)
         || clean.match(/(?<!\d)(\d{4,8})(?!\d)\s+is your/i)
         || clean.match(/(?:code|mã)[^\d]{0,20}(\d{4,8})(?!\d)/i);
  if (m) return m[1];
  if (/^\s*[\[{]/.test(clean)) return "00000";
  const g = clean.match(OTP_RE);
  return g ? g[1] : "00000";
}

async function fetchOtp(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch("/api/proxy?url=" + encodeURIComponent(url), { signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) return { otp: "00000", raw: `Lỗi ${res.status}: ${text.slice(0, 150)}` };
    return { otp: parseOtp(text), raw: text.slice(0, 200) };
  } catch (e) {
    return { otp: "00000", raw: "Lỗi: " + (e.name === "AbortError" ? "timeout" : e.message) };
  } finally {
    clearTimeout(t);
  }
}

export default function App() {
  const [input, setInput] = useState("");
  const [results, setResults] = useState([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [concurrency, setConcurrency] = useState(10);
  const [copied, setCopied] = useState(false);
  const runId = useRef(0);

  const urls = input.split("\n").map(s => s.trim()).filter(Boolean);
  const output = results.map(r => (r ? r.otp : "")).join("\n");

  async function run() {
    const id = ++runId.current;
    const list = urls;
    setRunning(true); setDone(0); setCopied(false);
    const out = new Array(list.length).fill(null);
    setResults(out.slice());
    let next = 0, finished = 0;
    async function worker() {
      while (next < list.length && id === runId.current) {
        const i = next++;
        out[i] = await fetchOtp(list[i], 15000);
        finished++;
        setResults(out.slice());
        setDone(finished);
      }
    }
    const n = Math.max(1, Math.min(30, Number(concurrency) || 10));
    await Promise.all(Array.from({ length: Math.min(n, list.length) }, worker));
    if (id === runId.current) setRunning(false);
  }

  function copy() {
    navigator.clipboard.writeText(output).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  }

  return (
    <div className="wrap">
      <h1>Lấy mã OTP từ link</h1>
      <div className="grid">
        <div className="card">
          <label htmlFor="links">Danh sách link (mỗi link 1 dòng)</label>
          <textarea id="links" value={input} onChange={e => setInput(e.target.value)} spellCheck="false"
            placeholder={"https://sms222.us?token=...\nhttps://sms222.us?token=..."} />
          <div className="opts">
            <div>
              <label htmlFor="conc">Luồng</label>
              <input id="conc" type="number" min="1" max="30" value={concurrency} onChange={e => setConcurrency(e.target.value)} />
            </div>
          </div>
          <div className="row">
            <button className="primary" onClick={run} disabled={running || !urls.length}>
              {running ? `Đang chạy ${done}/${urls.length}` : `Lấy OTP (${urls.length} link)`}
            </button>
            <button onClick={() => { runId.current++; setInput(""); setResults([]); setRunning(false); setDone(0); }}>Xoá</button>
          </div>
        </div>

        <div className="card">
          <label htmlFor="out">Kết quả (mỗi OTP 1 dòng)</label>
          <textarea id="out" readOnly value={output} />
          <div className="row">
            <button onClick={copy} disabled={!output}>{copied ? "Đã copy" : "Copy kết quả"}</button>
            <span className="muted">Link lỗi hoặc không có OTP → 00000</span>
          </div>
        </div>
      </div>

      {results.length > 0 && (
        <div className="card" style={{ marginTop: 16, overflowX: "auto" }}>
          <table>
            <thead><tr><th>#</th><th>Token</th><th>OTP</th><th>Response</th></tr></thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td className="out">{extractToken(urls[i] || "")}</td>
                  <td className={"out " + (r && r.otp !== "00000" ? "ok" : "fail")}>{r ? r.otp : "…"}</td>
                  <td className="muted">{r ? r.raw : "đang chờ"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
