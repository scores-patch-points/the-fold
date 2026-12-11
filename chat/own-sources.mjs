// chat/own-sources.mjs — THE PERSON'S OWN SOURCES: what they type in Settings, to try. The shape is told apart by the text itself (a format, not language):
//   a SITE            news.example.com            the web search is narrowed to that site ("site:") and the pages it finds there are read
//   a SEARCH ADDRESS  https://x.org/find?q={q}    the question's words stand where {q} is; the page that comes back is read (HTML as an article, JSON as its text values): any database with an HTTP door
//   FILES             ~/notes or /path/to/folder  the text files under it (or the one file), read on this computer
//   A DATABASE        /path/to/data.sqlite        every table's text columns, searched read-only with bound parameters
//   A PHAROS LOG      pharos:eodb                 the entries of ~/.pharos/<name>, read-only
// A SQL SERVER (postgres://, mysql://) is a typed gap: it needs a driver and a password, and a password must never be kept in a setting; reach it by an HTTP address that returns JSON, or copy it to a SQLite file.
// None of it is a scraper of ours: the web search and page reading are web.mjs's (ddgs, primp and trafilatura in the sidecar); the local reading is own-local.mjs's. What this file adds is only what a typed source needs:
// to be read as one, to be refused when it is not allowed, and to become the same kind of candidate pages the lookup already weighs (source-answer.mjs), through the SAME door.
// What each sends is said plainly where the person switches it on (`sends`); a web source asks the privacy door by its own id before every call (privacy.mjs `web`), a local one sends nothing.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { localPages } from "./own-local.mjs";

export const LOCAL = new Set(["files", "database", "pharos"]);
export const isLocal = (s) => LOCAL.has(s?.kind);
const DB_EXT = new Set([".sqlite", ".sqlite3", ".db"]);
const NEVER = new Set([".ssh", ".gnupg", ".aws", ".kube", ".docker", "Keychains"]);   // folders that hold keys and logins are never a source, wherever they are
export const MAX_OWN = 10;   // a resource bound, not a judgement: every source on is asked once per question, all at once, and a person types a few
const MAX_ADDRESS = 300;
const PAGE_LEAD = 80, SNIPPET_LEAD = 6, READS = 2, BUDGET_MS = 8000;
const SLOT = "{q}";

const bare = (h) => (h.startsWith("www.") ? h.slice(4) : h);   // a host without the "www." everyone leaves off

/** parseSource(typed, label?) -> { ok: true, source: { id, label, address, kind, host, path } } | { ok: false, gap, why }
 *  A typed gap says what to type instead; nothing is guessed. A source is a NAMED public site: an address of this computer or a number is refused here, and the sidecar refuses again by where the name resolves. */
export function parseSource(typed, label = "") {
  const text = String(typed ?? "").trim();
  if (!text) return { ok: false, gap: "no_address", why: "type a site (news.example.com) or a search address with {q} where the question goes" };
  if (text.length > MAX_ADDRESS) return { ok: false, gap: "address_too_long", why: `an address is at most ${MAX_ADDRESS} characters` };
  if (text.startsWith("pharos:")) return parsePharos(text.slice(7), label);
  const search = text.includes(SLOT), scheme = text.includes("://") ? text.slice(0, text.indexOf("://")).toLowerCase() : null;
  if (!search && scheme && !["http", "https", "file"].includes(scheme)) return { ok: false, gap: "sql_server_not_supported", why: `a ${scheme}:// server needs a driver and a password, and a password is never kept in a setting. Reach it through an address that returns JSON (put ${SLOT} where the question goes), or copy it to a SQLite file` };
  if (!search && (text.startsWith("/") || text.startsWith("~") || text.startsWith("./") || text.startsWith("../") || scheme === "file")) return parseLocal(text, label);
  const full = text.includes("://") ? text : `https://${text}`;
  let u; try { u = new URL(search ? full.split(SLOT).join("q") : full); } catch { return { ok: false, gap: "not_an_address", why: "that is not an address: type a site such as news.example.com" }; }
  if (!["http:", "https:"].includes(u.protocol)) return { ok: false, gap: "not_http", why: "only http and https addresses are read" };
  const host = bare(u.hostname), literal = host.startsWith("[") ? host.slice(1, -1) : host;
  if (net.isIP(literal) !== 0 || host === "localhost" || host.endsWith(".localhost") || !host.includes(".")) return { ok: false, gap: "not_a_named_site", why: "a source is a named public site (a number or an address on this computer is not one)" };
  if (search && full.split(SLOT).join("").includes("{")) return { ok: false, gap: "one_slot", why: `only ${SLOT} stands for the question in an address` };
  const hostPart = full.slice(full.indexOf("://") + 3).split("/")[0].split("?")[0].split("#")[0];
  if (search && hostPart.includes(SLOT)) return { ok: false, gap: "slot_in_host", why: `${SLOT} goes in the path or the query, not in the site's name` };
  const kind = search ? "search" : "site", trimmed = u.pathname.endsWith("/") ? u.pathname.slice(0, -1) : u.pathname, path = kind === "site" ? trimmed : "";
  const address = search ? full : `${host}${path}`, id = `own:${kind}:${address.toLowerCase()}`;
  return { ok: true, source: { id, label: String(label ?? "").trim().slice(0, 60) || host, address, kind, host, path } };
}

function parseLocal(text, label) {
  const raw = text.startsWith("file://") ? decodeURIComponent(text.slice(7)) : text;
  const abs = path.resolve(raw.startsWith("~") ? path.join(os.homedir(), raw.slice(1)) : raw);
  let st; try { st = fs.statSync(abs); } catch { return { ok: false, gap: "not_found", why: `${abs} is not there` }; }
  const home = os.homedir();
  if (abs === path.parse(abs).root || abs === home || abs === path.join(home, "Library") || abs.split(path.sep).some((c) => NEVER.has(c))) return { ok: false, gap: "too_broad", why: "name a folder or a file of your own, not the whole disk, the home folder, or a folder that holds keys" };
  const kind = st.isFile() && DB_EXT.has(path.extname(abs).toLowerCase()) ? "database" : "files";
  if (!st.isFile() && !st.isDirectory()) return { ok: false, gap: "not_a_folder_or_file", why: `${abs} is neither` };
  return { ok: true, source: { id: `own:${kind}:${abs}`, label: String(label ?? "").trim().slice(0, 60) || path.basename(abs), address: abs, kind, path: abs } };
}
/** pharos:<name> -> the log's folder, resolved as pharos's lib/where.mjs does (PHAROS, else ~/.pharos/<name>); only a plain name, never a path */
function parsePharos(name, label) {
  const plain = name.length > 0 && name.length <= 80 && [...name].every((c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || "-_.".includes(c)) && !name.includes("..");
  if (!plain) return { ok: false, gap: "not_a_log_name", why: "pharos: is followed by a log's name (letters, digits, - _ .), for example pharos:eodb" };
  const base = process.env.PHAROS ? null : path.join(os.homedir(), ".pharos"), dir = path.resolve(process.env.PHAROS || path.join(base, name));
  let ok = false; try { ok = fs.statSync(dir).isDirectory() && fs.readdirSync(dir).some((f) => f.endsWith(".jsonl")); } catch { /* absent */ }
  if (!ok) { let have = []; try { if (base) have = fs.readdirSync(base).filter((n) => { try { return fs.statSync(path.join(base, n)).isDirectory(); } catch { return false; } }); } catch { /* none */ } return { ok: false, gap: "not_found", why: `there is no pharos log called ${name}${have.length ? `; there are: ${have.slice(0, 12).join(", ")}` : ""}` }; }
  return { ok: true, source: { id: `own:pharos:${name}`, label: String(label ?? "").trim().slice(0, 60) || `pharos:${name}`, address: `pharos:${name}`, kind: "pharos", path: dir } };
}

/** what one source sends, said in the person's terms (shown beside its switch) */
export const sendsOf = (s) => s.kind === "files" ? `nothing: the text files under ${s.path} are read on this computer` : s.kind === "database" ? `nothing: the tables of ${s.path} are read on this computer, read-only` : s.kind === "pharos" ? `nothing: the entries of the pharos log ${s.address.slice(7)} are read on this computer, read-only`
  : (s.kind === "search" ? `the words of your question, to ${s.host}` : `the words of your question, to DuckDuckGo, Brave or Yahoo (narrowed to ${s.host}), and the address of each page read there`);
/** the privacy ids a call of this source asks: a search address asks only its own door; a site's search runs on the web engines too, so it asks the web's as well */
export const idsOf = (s, step) => (s.kind === "site" && step === "search" ? [s.id, "web"] : [s.id]);

const onSite = (s, href) => { try { const u = new URL(href), h = bare(u.hostname); return (h === s.host || h.endsWith(`.${s.host}`)) && (!s.path || u.pathname === s.path || u.pathname.startsWith(`${s.path}/`)); } catch { return false; } };

/** pagesOf(source, { topic, names, content }, web) -> { pages: [{ source, title, url, text, lead }], gap } — candidate pages for the lookup's admission, from one typed source. `web` is web.mjs's `{ search, read }`.
 *  A refusal by the privacy door or a failure is a typed gap, never an empty answer that looks like "nothing there". */
export async function pagesOf(s, { topic, names = [], content = [] }, web) {
  const label = s.label;
  if (isLocal(s)) return localPages(s, { names, content }, { lead: PAGE_LEAD });
  if (!web) return { pages: [], gap: { gap: "web_off", why: "the web search is not turned on, and this source is on the web" } };
  const fail = (e) => ({ pages: [], gap: { gap: e?.code === "FOLD_PRIVACY" ? "held_back_by_privacy" : "web_unreachable", why: String(e?.message ?? e).slice(0, 100) } });
  const read = async (url) => { const p = await web.read(url, { source: idsOf(s, "read") }); return p?.ok ? { source: label, title: p.title || label, url: p.url ?? url, text: p.text, lead: PAGE_LEAD } : { error: p }; };
  try {
    if (s.kind === "search") {
      const p = await read(s.address.split(SLOT).join(encodeURIComponent(topic)));
      return p.error ? { pages: [], gap: { gap: p.error?.gap ?? "no_text", why: p.error?.why ?? null } } : { pages: [p] };
    }
    const found = await web.search(`${topic} site:${s.host}${s.path}`, { kind: "text", n: 8, source: idsOf(s, "search") });
    if (!found?.ok) return { pages: [], gap: { gap: found?.gap ?? "no_results", why: found?.why ?? null } };
    const hit = (found.results ?? []).filter((r) => onSite(s, r.href));
    if (!hit.length) return { pages: [], gap: { gap: "nothing_on_that_site", why: `the search found nothing on ${s.host}` } };
    const snippets = hit.map((r) => ({ source: label, title: r.title, url: r.href, text: [r.title, r.body].filter(Boolean).join(". "), lead: SNIPPET_LEAD }));
    const full = await Promise.race([Promise.all(hit.slice(0, READS).map((r) => read(r.href).catch(() => ({ error: null })))), new Promise((ok) => setTimeout(() => ok([]), BUDGET_MS))]);
    return { pages: [...full.filter((p) => !p.error), ...snippets] };
  } catch (e) { return fail(e); }
}
