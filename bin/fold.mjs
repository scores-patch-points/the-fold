#!/usr/bin/env node
// The Fold: the chat. It owns the engine (chat/), the screen (surface/) and the wiring; the pins in fold.json are what the engine stands on.
//   node bin/fold.mjs            -> http://127.0.0.1:8814/
//   PORT (or FOLD_PORT)          the port
//   FOLD_PINS_FROM=<dir>         resolve the pins beside another checkout of The Fold (e.g. ~/nexus/the-fold) instead of beside this one
//   CHAT_PHAROS_DIR=<dir>        the log (default: the engine's own, ~/.pharos/fold-demo)
//   FOLD_SEAL=1                  keep that folder encrypted at rest (PHAROS_KEY_CMD may name a system keystore; else a key file under your configuration folder)
// The engine (chat/server.mjs, in this repository) runs in this process on a private loopback port; this server hands it only /api/*.
// How the chat behaves is said in chat/settings.mjs, the same for every program that starts it.
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveSegments, hostAllowed, MIME } from "../server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SURFACE = path.join(ROOT, "surface"), BRAND = path.join(ROOT, "brand");
const API = new Set(["/api/chat", "/api/new", "/api/state", "/api/discourse", "/api/doors", "/api/disclose", "/api/personas", "/api/persona", "/api/privacy", "/api/sources/try", "/api/translate", "/api/models", "/api/compare", "/api/compare/new", "/api/belief/proof"]);

const pins = JSON.parse(fs.readFileSync(path.join(ROOT, "fold.json"), "utf8"));
const base = process.env.FOLD_PINS_FROM ? path.resolve(process.env.FOLD_PINS_FROM) : ROOT;
const at = Object.fromEntries(Object.entries(pins).map(([name, p]) => [name, path.resolve(base, p)]));
// mathjs only widens arithmetic (the four operations work without it), so its absence is said and the chat starts
if (at.mathjs && !fs.existsSync(at.mathjs)) { console.error(`the-fold: ${at.mathjs} is not installed: arithmetic is limited to the four operations (npm ci in khora)`); delete at.mathjs; }
const missing = Object.entries(at).filter(([, dir]) => !fs.existsSync(dir));
if (missing.length) {
  for (const [name, dir] of missing) console.error(`the-fold: pin ${name} absent: ${dir}`);
  console.error("the-fold: clone the sibling repos beside this one, or set FOLD_PINS_FROM (see README.md)");
  process.exit(1);
}
process.env.FOLD_WEB ??= "1";   // the chat searches the web as well as Wikipedia (chat/web.mjs); FOLD_WEB=0 turns it off, and the privacy panel can switch the source off by name
process.env.JANUS_HOME ||= at.janus;
process.env.PHAROS_HOME ||= at.pharos;
process.env.PENELOPE_HOME ||= at.penelope;
if (at.mathjs) process.env.MATHJS_DIR ||= at.mathjs;
// NO EMBEDDING SERVICE unless asked: the engine can call one (for a near verb or a near passage). The Fold points it nowhere, so those steps are a typed gap in the trace.
// FOLD_EMBEDDER=<url> turns an embedding service on, deliberately. The local model that words replies is a separate thing: FOLD_MOUTH (chat/settings.mjs).
process.env.OLLAMA_URL = process.env.FOLD_EMBEDDER || "http://127.0.0.1:1";

// FOLD_SEAL: the log folder is kept encrypted at rest (pharos lib/disk.mjs), sealed before anything writes to it; if it cannot be, the chat does not start
if (process.env.FOLD_SEAL === "1") {
  try { const { sealDir } = await import(pathToFileURL(path.join(at.pharos, "lib", "disk.mjs")).href); if (!process.env.CHAT_PHAROS_DIR) throw new Error("set CHAT_PHAROS_DIR"); sealDir(process.env.CHAT_PHAROS_DIR); }
  catch (e) { console.error(`the-fold: the log could not be sealed, so nothing is started: ${String(e?.message ?? e).split("\n")[0]}`); process.exit(1); }
}

const PORT = Number(process.env.FOLD_PORT || process.env.PORT || 8814);
const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const ENGINE = await freePort();
process.env.PORT = String(ENGINE);
// FOLD_PINS_FROM names another checkout of The Fold: its engine runs, with its own siblings, never this one's engine on that one's pins
const engine = path.join(base, "chat", "server.mjs");
if (!fs.existsSync(engine)) { console.error(`the-fold: ${base} has no chat engine (chat/server.mjs): update that checkout`); process.exit(1); }
await import(pathToFileURL(engine).href);

const say = (res, code, text) => { res.writeHead(code, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end(text); };

/** a request to the engine is passed on as it came; the answer streams back as it arrives */
function proxy(req, res, url) {
  const origin = req.headers.origin, site = req.headers["sec-fetch-site"];
  // only this page may talk to the engine: a hostile page in the same browser must not write into the log
  if (origin && ![`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`].includes(origin)) return say(res, 403, "cross-origin");
  if (!origin && site && site !== "same-origin" && site !== "none") return say(res, 403, "cross-site");
  const headers = { host: `127.0.0.1:${ENGINE}` };
  for (const h of ["content-type", "content-length", "accept"]) if (req.headers[h]) headers[h] = req.headers[h];
  const up = http.request({ host: "127.0.0.1", port: ENGINE, method: req.method, path: url, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on("error", (e) => { if (!res.headersSent) say(res, 502, `the engine did not answer: ${e.message}`); else res.end(); });
  req.pipe(up);
}

// the one file of the engine's folder this page serves: the panel that shows what the chat thinks the conversation is about, with a cursor over its turns (chat/discourse-panel.js)
const PANEL = { "/discourse-panel.js": "discourse-panel.js", "/discourse-panel.css": "discourse-panel.css" };
function serveFile(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") return say(res, 405, "method not allowed");
  const r = resolveSegments(url);
  if (!r.segs) return say(res, r.status, r.why);
  const brand = r.segs[0] === "brand", panel = r.segs.length === 1 ? PANEL[`/${r.segs[0]}`] : null;
  const file = panel ? path.join(ROOT, "chat", panel) : r.segs.length ? path.join(brand ? BRAND : SURFACE, ...(brand ? r.segs.slice(1) : r.segs)) : path.join(SURFACE, "index.html");
  let st; try { st = fs.statSync(file); } catch { return say(res, 404, "not found"); }
  if (!st.isFile()) return say(res, 404, "not found");
  res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "content-length": st.size, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "content-security-policy": "default-src 'self'; frame-ancestors 'none'" });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

http.createServer((req, res) => {
  if (!hostAllowed(req.headers.host, PORT)) return say(res, 421, "misdirected request");
  const url = String(req.url), q = url.indexOf("?"), route = q < 0 ? url : url.slice(0, q);
  if (API.has(route)) return proxy(req, res, url);
  return serveFile(req, res, url);
}).listen(PORT, "127.0.0.1", () => console.log(`the-fold: http://127.0.0.1:${PORT}/ (chat ${path.dirname(engine)}, model ${process.env.FOLD_MOUTH || "none"})`));
