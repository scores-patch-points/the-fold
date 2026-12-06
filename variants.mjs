// native/chat/variants.mjs — TYPED SHORTCUTS, read through a dictionary: "wat was his deal w the horse". A word the reader barely knows is looked up in
// Wiktionary; where an entry says it is a spelling or short form of another, that word is NOMINATED in its place for reading, a closed-class reading
// preferred. A word with an interjection of its own ("yo") is left alone. What the person typed is kept beside it, never overwritten; every finding is
// kept in the log, so it is asked once. Only the single word is sent, through the privacy door.
// DECLARED, typed in, English: which gloss openings count, the closed classes, and how rarely the reader must have seen a word before it is asked about.
export const DIALS = Object.freeze({ rare: 5, longest: 6 });
const OF = ["alternative spelling of ", "pronunciation spelling of ", "abbreviation of ", "initialism of ", "contraction of ", "alternative letter-case form of ", "eye dialect spelling of ", "misspelling of "];
const CLOSED = ["Pronoun", "Preposition", "Adverb", "Determiner", "Phrase", "Conjunction", "Contraction"];
const bare = (html) => { let out = "", tag = false; for (const c of String(html ?? "")) { if (c === "<") tag = true; else if (c === ">") tag = false; else if (!tag) out += c; } return out.trim(); };
const get = async (word) => { const r = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word)}`, { headers: { "user-agent": "khora-chat", accept: "application/json" }, signal: AbortSignal.timeout(6000) }); if (r.status === 404) return null; if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const targetOf = (gloss) => { const g = gloss.toLowerCase(), hit = OF.find((o) => g.startsWith(o)); if (!hit) return null; let t = gloss.slice(hit.length); for (const stop of [".", ",", ";", "(", ":"]) { const i = t.indexOf(stop); if (i > 0) t = t.slice(0, i); } return t.trim() || null; };

/** meant(word) -> the word nominated in its place, or null */
export async function meant(word, { lookup = get, depth = 0 } = {}) {
  const entry = await lookup(word); const parts = entry?.en ?? []; if (!parts.length || parts.some((p) => p.partOfSpeech === "Interjection")) return null;
  const found = parts.flatMap((p) => (p.definitions ?? []).map((d) => ({ pos: p.partOfSpeech, to: targetOf(bare(d.definition)) }))).filter((x) => x.to && CLOSED.includes(x.pos));
  const to = found[0]?.to; if (!to) return null;
  if (depth < 1 && to.toLowerCase() === word.toLowerCase()) return meant(to, { lookup, depth: depth + 1 });
  return to.toLowerCase() === word.toLowerCase() ? null : to;
}
/** readThrough(message, { seen(word) -> how often the reader met it, memory, lookup }) -> { text, changed: [[typed, read]] } */
export async function readThrough(message, { seen, memory = null, lookup = get }) {
  const words = String(message).split(" "), changed = [];
  for (let i = 0; i < words.length; i++) {
    let w = words[i], tail = ""; while (w && "?!.,".includes(w[w.length - 1])) { tail = w[w.length - 1] + tail; w = w.slice(0, -1); }
    if (!w || w.length > DIALS.longest || w !== w.toLowerCase() || ![...w].every((c) => c >= "a" && c <= "z") || w === "i" || w === "a" || (seen(w) ?? 0) > DIALS.rare) continue;
    const kept = memory?.recall(`variant:${w}`); let to = kept ? kept.to : undefined;
    if (to === undefined) { try { to = await meant(w, { lookup }); } catch { continue; } memory?.keep(`variant:${w}`, { to }); }
    if (to) { changed.push([w, to]); words[i] = to + tail; }
  }
  let text = words.join(" ");
  const first = text.split(" ")[0].toLowerCase().split("'")[0];
  if (changed.length && !text.endsWith("?") && ["what", "where", "who", "why", "how", "when"].includes(first)) text += "?";
  return { text, changed };
}
