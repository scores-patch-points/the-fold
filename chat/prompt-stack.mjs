// chat/prompt-stack.mjs — THE ESCALATION SPINE of layered prompting. Four goals, one decision per message:
//   privacy    the frontier is the ONLY layer that leaves the machine; personal facts never do, and it is handed the smallest thing that answers
//   speed      a message the local reasoner can settle never reaches a model at all
//   efficiency the frontier's context is the minimal brief (what bears on the message), not the record, not the window
//   reasoning  L0 (janus, penelope, reason.mjs) owns inference; the frontier only produces long-form text and code
// The layers are the organs that already exist (mechanical/janus/penelope = L0; the small local model nominates/words = L1; the frontier = L2).
// This file decides the ONE boundary that matters — does this message escalate to L2 — and, when it does, what is the smallest thing to hand it.
// For-whom, like everything else: the brief is de-personalized at the boundary (addresses and keys are Gary's to strike; nothing else leaves).
const low = (s) => String(s ?? "").toLowerCase();
const w = (r) => low(r?.lemma ?? r?.form);

// the things L0/L1 do not do well — and only these escalate. "summarize"/"explain"/"describe" stay local: the fold can do those from its own record.
const GENERATION = new Set(["write", "compose", "draft", "generate", "essay", "poem", "story", "article", "speech", "email", "letter", "outline", "rewrite"]);
const CODE = new Set(["code", "implement", "function", "script", "program", "debug", "refactor", "regex", "sql", "query", "commit"]);
const TECH = new Set(["python", "javascript", "typescript", "sql", "java", "rust", "html", "css", "json", "xml"]);

/** escalateTo(message, rows) -> { layer: "frontier" | "local", why } : the per-message routing decision, read off the reader's marks. */
export function escalateTo(message, rows) {
  const ws = (rows ?? []).filter((r) => r?.upos !== "PUNCT");
  const words = new Set(ws.map(w));
  const asks = /[?؟]\s*$/.test(String(message ?? "").trim());
  const has = (set) => [...set].some((x) => words.has(x));
  const how = words.has("how") && asks;
  if (has(CODE) || (has(TECH) && (how || has(GENERATION)))) return { layer: "frontier", why: "code" };
  if (has(GENERATION) && !asks) return { layer: "frontier", why: "long_form" };
  if (has(GENERATION) && asks) return { layer: "frontier", why: "produce_then_answer" };
  return { layer: "local", why: "reasoning_or_wording" };
}

/** chooseModel({ message, rows, current, remote, remoteAvailable }) -> { model, layer, why }: the call site's one decision, pure.
 *  A turn already naming the remote model stays there; a local model is kept unless escalateTo says frontier AND the caller says the remote is
 *  available (the privacy door allows it and the listing holds it). Nothing here calls anything. */
export function chooseModel({ message, rows, current, remote = null, remoteAvailable = false }) {
  if (current && remote && String(current) === String(remote)) return { model: current, layer: "frontier", why: "named" };
  const want = escalateTo(message, rows);
  if (want.layer !== "frontier") return { model: current, layer: "local", why: want.why };
  if (remoteAvailable && remote) return { model: remote, layer: "frontier", why: want.why };
  return { model: current, layer: "local", why: "frontier_unavailable", want: want.why };
}

/** minimalBrief(message, told, { rowsOf }) -> { message, told }: the smallest thing to hand the frontier. ONLY the told sentences that share a name
 *  with the message go over. An unresolved pronoun gets NOTHING personal, never everything (a last-N fallback would drag unrelated PII). */
export function minimalBrief(message, told, { rowsOf = null } = {}) {
  const mrows = (rowsOf ? rowsOf(message) : []) ?? [];
  const names = new Set(mrows.filter((r) => r?.upos === "PROPN").map((r) => low(r.form)));
  const bear = (told ?? []).filter((t) => {
    const trows = rowsOf ? rowsOf(t.text ?? t) : [];
    return trows.some((r) => r?.upos === "PROPN" && names.has(low(r.form)));
  });
  return { message, told: bear.slice(-6) };
}

// — ANONYMIZE: lint ALL PII, hand only the bare relational skeleton. The karakas+ ARE the structure that is kept: the predicate and the roles
// stay exactly as told; only the beings that fill them are replaced by opaque IDs. The key never leaves the machine. The reply is
// de-anonymized BEFORE it is ingested, so the local graph stays in real names and Penelope still judges real claims.
const OPAQUES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => `NAME_${l}`);   // a plain article ("A") is never mistaken for a placeholder on the way back

/** anonymizeBrief(sentences, { rowsOf, names }) -> { brief: [strings with A/B/...], key: { A: realName, ... } }.
 *  Names come from the reader's PROPN tags AND from `names` (the cast's known referents): the reader mistags unusual names ("Anabel" -> DET),
 *  so the cast — which knows every being introduced — is authoritative. Longest first, so "Anabel" never collapses into "Ana". */
export function anonymizeBrief(sentences, { rowsOf, names = [] } = {}) {
  const key = {}, seen = new Map(); let n = 0;
  const idFor = (form) => { const k = low(form); if (!seen.has(k)) { seen.set(k, OPAQUES[n++] ?? `X${n}`); key[seen.get(k)] = form; } return seen.get(k); };
  const known = new Set((names ?? []).map((x) => low(typeof x === "string" ? x : x?.[0] ?? "")));
  const brief = (sentences ?? []).map((s) => {
    const text = typeof s === "string" ? s : s?.text ?? "";
    const rows = rowsOf ? rowsOf(text) : [];
    const tagged = rows.filter((r) => r?.upos === "PROPN").map((r) => String(r.form));
    const all = [...new Set([...tagged, ...[...known].filter((k) => k && new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(text))])].sort((a, b) => b.length - a.length);
    let out = text;
    for (const nm of all) { const re = new RegExp("\\b" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi"); if (!re.test(out)) continue; const id = idFor(nm); out = out.replace(re, id); }
    return out;
  });
  return { brief, key };
}

/** deAnonymize(text, key) -> the frontier's A/B reply mapped back to real names, before it is read in. */
export function deAnonymize(text, key) {
  let out = String(text ?? "");
  for (const [id, real] of Object.entries(key ?? {}).sort(([a], [b]) => b.length - a.length)) out = out.replace(new RegExp(`\\b${id}\\b`, "g"), real);
  return out;
}
