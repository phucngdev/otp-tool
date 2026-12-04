import { useState, useRef, useEffect } from "react";

const OTP_RE = /(?<!\d)(\d{4,8})(?!\d)/;

function extractToken(url) {
  try { return new URL(url).searchParams.get("token") || url; } catch { return url; }
}

function parseOtp(text) {
  // Response lỗi dạng {"message":"error","status":"fail"}|2027-02-12 -> ""
  if (/"status"\s*:\s*"fail"|"message"\s*:\s*"error"/i.test(text)) return "";
  // Bỏ ngày giờ để không bị nhầm thành OTP
  const clean = text
    .replace(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/g, " ")
    .replace(/\d{1,2}[-/]\d{1,2}[-/]\d{4}/g, " ")
    .replace(/\d{1,2}:\d{2}(:\d{2})?/g, " ");
  const m = clean.match(/\[[^\]]+\]\s*(\d{4,8})(?!\d)/)
    || clean.match(/(?<!\d)(\d{4,8})(?!\d)\s+is your/i)
    || clean.match(/(?:code|mã)[^\d]{0,20}(\d{4,8})(?!\d)/i);
  if (m) return m[1];
  if (/^\s*[\[{]/.test(clean)) return "";
  const g = clean.match(OTP_RE);
  return g ? g[1] : "";
}

async function fetchOtp(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch("/api/proxy?url=" + encodeURIComponent(url), { signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) return { otp: "", raw: `Lỗi ${res.status}: ${text.slice(0, 150)}` };
    return { otp: parseOtp(text), raw: text.slice(0, 200) };
  } catch (e) {
    return { otp: "", raw: "Lỗi: " + (e.name === "AbortError" ? "timeout" : e.message) };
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
  const output = results.map(r => (r ? r.otp : "non")).join("\n");

  useEffect(() => {
    return () => { runId.current++; };
  }, []);

  async function startListening() {
    const id = ++runId.current;
    const list = urls;
    if (!list.length) return;
    setRunning(true); setDone(0); setCopied(false);
    const out = new Array(list.length).fill(null);
    setResults(out.slice());

    const n = Math.max(1, Math.min(30, Number(concurrency) || 10));

    while (id === runId.current) {
      const pendingIndices = [];
      for (let i = 0; i < list.length; i++) {
        if (!out[i] || !out[i].otp) pendingIndices.push(i);
      }
      if (pendingIndices.length === 0) break;

      let next = 0;
      async function worker() {
        while (next < pendingIndices.length && id === runId.current) {
          const idx = pendingIndices[next++];
          out[idx] = await fetchOtp(list[idx], 15000);
          if (id === runId.current) {
            setResults(out.slice());
            setDone(out.filter(r => r && r.otp).length);
          }
        }
      }

      await Promise.all(Array.from({ length: Math.min(n, pendingIndices.length) }, worker));
      if (id !== runId.current) break;

      const remaining = out.filter(r => !r || !r.otp).length;
      if (remaining === 0) break;

      await new Promise(r => setTimeout(r, 2500));
    }

    if (id === runId.current) setRunning(false);
  }

  function stopListening() {
    runId.current++;
    setRunning(false);
  }

  function copy() {
    const copyText = results.map(r => (r && r.otp ? r.otp : "non")).join("\n");
    navigator.clipboard.writeText(copyText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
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
            {running ? (
              <button className="primary" onClick={stopListening}>
                Đang lắng nghe ({done}/{urls.length}) — Dừng
              </button>
            ) : (
              <button className="primary" onClick={startListening} disabled={!urls.length}>
                Lấy OTP ({urls.length} link)
              </button>
            )}
            <button onClick={() => { runId.current++; setInput(""); setResults([]); setRunning(false); setDone(0); }}>Xoá</button>
          </div>
        </div>

        <div className="card">
          <label htmlFor="out">Kết quả (mỗi OTP 1 dòng)</label>
          <textarea id="out" readOnly value={output} />
          <div className="row">
            <button onClick={copy} disabled={!results.length}>{copied ? "Đã copy" : "Copy kết quả"}</button>
            <span className="muted">Chưa có OTP hoặc lỗi → để trống</span>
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
                  <td className={"out " + (r && r.otp ? "ok" : "fail")}>{r ? r.otp : "…"}</td>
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
