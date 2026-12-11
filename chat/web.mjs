// chat/web.mjs — THE CHAT'S DOOR TO THE WEB: search and page reading through web-sidecar.py (ddgs for the engines, primp and trafilatura for pages), not through scrapers of our own.
// Why a sidecar: Node's fetch is answered with a bot check by DuckDuckGo and with 429 by Brave on the very address where a browser gets every result (experiments/source-routing, 2026-10-05), and the engines' pages
// change under any parser written here. The libraries have solved both; the sidecar is the part of the chat that speaks to them, as the Stanza parser is for reading.
// The privacy door covers this process's fetch and not a program in python, so EVERY call asks the door first (`gate`, privacy.mjs `web`) and a refusal is an error with code FOLD_PRIVACY, as the fetch wrapper's is.
// A sidecar that is not installed is a typed gap that says how to install it (SETUP), never a silent degrade: the chat goes on with Wikipedia and says what it could not reach.
//   env: FOLD_WEB_PYTHON (default ~/.fold/web/venv/bin/python), FOLD_WEB_IDLE (seconds before the sidecar leaves, default 900)
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SETUP = "python3.12 -m venv ~/.fold/web/venv && ~/.fold/web/venv/bin/pip install ddgs trafilatura";
export const NOT_INSTALLED = Object.freeze({ ok: false, gap: "web_not_installed", why: `the web search sidecar is not installed: ${SETUP}` });

/** makeWeb({ python, script, sock, idle, gate, post }) -> { available, search(q, { kind, n, source }), read(url, { source }), stop }
 *  gate(kind, what, source) -> { ok, why }: asked before every call; `source` names the privacy source(s) the call is for (default: the web; a typed source of the person's names its own). post(path, body) -> result: stands in for the socket (tests). */
export function makeWeb({ python = process.env.FOLD_WEB_PYTHON ?? path.join(os.homedir(), ".fold", "web", "venv", "bin", "python"), script = path.join(HERE, "web-sidecar.py"),
  sock = path.join(os.tmpdir(), `fold-web-${process.getuid?.() ?? 0}.sock`), idle = Number(process.env.FOLD_WEB_IDLE ?? 900), gate = () => ({ ok: true }), post = null, bootMs = 20_000, callMs = 40_000 } = {}) {
  const available = () => !!post || (fs.existsSync(python) && fs.existsSync(script));
  const over = (p, body, ms = callMs) => new Promise((resolve, reject) => {
    const data = JSON.stringify(body ?? {}), r = http.request({ socketPath: sock, path: p, method: p === "/ping" ? "GET" : "POST", headers: p === "/ping" ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(data) }, agent: false, timeout: ms }, (res) => {
      let buf = ""; res.setEncoding("utf8"); res.on("data", (c) => (buf += c)); res.on("end", () => { try { resolve(JSON.parse(buf)); } catch (e) { reject(e); } });
    });
    r.on("timeout", () => r.destroy(new Error("the sidecar did not answer in time"))); r.on("error", reject); if (p !== "/ping") r.write(data); r.end();
  });
  let booting = null;
  const ensure = () => booting ??= (async () => {
    try { await over("/ping", null, 1500); return true; } catch { /* not running: start it */ }
    spawn(python, ["-I", "-W", "ignore", script, "--serve", sock, String(idle)], { detached: true, stdio: "ignore" }).unref();
    for (let t = 0; t < bootMs; t += 250) { await new Promise((r) => setTimeout(r, 250)); try { await over("/ping", null, 1500); return true; } catch { /* still loading */ } }
    return false;
  })().finally(() => { booting = null; });
  async function call(kind, p, body, what, source) {
    if (!available()) return NOT_INSTALLED;
    const v = gate(kind, what, source); if (!v?.ok) { const e = new Error(v?.why ?? "the web is switched off"); e.code = "FOLD_PRIVACY"; throw e; }
    if (post) return post(p, body);
    if (!(await ensure())) return { ok: false, gap: "web_unreachable", why: "the web search sidecar did not start" };
    try { return await over(p, body); } catch (e) { return { ok: false, gap: "web_unreachable", why: String(e?.message ?? e).slice(0, 120) }; }
  }
  return {
    available,
    /** warm() starts the sidecar now (it only loads Python and the libraries: nothing is sent anywhere), so the first question does not pay for it */
    warm: () => (available() && !post ? ensure().catch(() => false) : Promise.resolve(false)),
    /** search(q, { kind: "text" | "news", n }) -> { ok, results: [{ title, href, body, date, engine }], tried } | { ok: false, gap, why } */
    search: (q, { kind = "text", n = 5, source } = {}) => call("search", "/search", { q, kind, n }, `${kind}: ${q}`, source),
    /** read(url) -> { ok, url, host, title, date, text } | { ok: false, gap, why } */
    read: (url, { source } = {}) => call("read", "/read", { url }, url, source),
    stop: () => { try { fs.unlinkSync(sock); } catch { /* not there */ } },
  };
}
