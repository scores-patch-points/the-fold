/** QUESTIONS ABOUT AN ATTACHED FILE are answered from the file (seen 2026-12-05: "what is this about?" answered 0 of 10, "what did X do?" sent to the whole library).
 *  Who is meant is the reader's referent id (cast.mentionOf), so a "he" the reader bound counts as the one it is bound to. What is said is the file's own sentences, quoted.
 *  DECLARED, typed in, English: the two question shapes (a bare "what … this …?", and "what did <name> do?"), and how many beings and sentences are said back. */
const BEINGS = 3, DEEDS = 3;
const low = (r) => String(r?.form ?? "").toLowerCase(), lemma = (r) => String(r?.lemma ?? r?.form ?? "").toLowerCase();
const joined = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
const quoted = (ps) => ps.map((p) => `“${p.text}”`).join(" ");

/** "this" with nothing else to hang on: no deed and no name in the question, so it points at what was just handed over */
export const asksOfThis = (rows) => rows.some((r) => lemma(r) === "what") && rows.some((r) => low(r) === "this") && !rows.some((r) => r.upos === "VERB" || r.upos === "PROPN");
/** → the name asked about in "what did <name> do?", else null */
export function asksDeeds(rows) {
  const verb = rows.find((r) => r.upos === "VERB" && lemma(r) === "do"); if (!verb || !rows.some((r) => lemma(r) === "what")) return null;
  const words = rows.filter((r) => !["PUNCT", "AUX"].includes(r.upos) && r !== verb && lemma(r) !== "what");
  return words.length && words.every((r) => r.upos === "PROPN" || r.upos === "DET") ? words.filter((r) => r.upos === "PROPN") : null;
}

const out = (text, ps, how) => ({ type: "answer", handled: true, text, evidence: ps.map((p) => ({ order: p.order, text: p.text, given: "your file" })), cites: [{ label: "your file" }], trace: [{ step: "from_file", asked: how }] });

/** fileReply(message, { file: {from, to}, parse, cast, label(ref), rowsOf }) → a reply, or null where the question is not one of these or the file does not name who is asked about */
export function fileReply(message, { file, parse, cast, label, rowsOf }) {
  if (!file || !String(message).trim().endsWith("?")) return null;
  const rows = rowsOf(String(message).trim()) ?? [], mine = parse.slice(file.from, file.to), refAt = (p, r) => cast?.mentionOf?.[`${p.order}.${r.id}`] ?? null;
  const does = (p, ref) => p.rows.some((r) => /^[nc]subj(?!:pass)(?!.*pass)/.test(r.deprel ?? "") && refAt(p, r) === ref && p.rows.find((h) => h.id === r.head)?.upos === "VERB");
  if (asksOfThis(rows)) {
    const seen = new Map(); for (const p of mine) for (const r of p.rows) { const ref = refAt(p, r); if (!ref) continue; const b = seen.get(ref) ?? { ref, n: 0, name: null, proper: false }; b.n++; if (r.upos === "PROPN" || r.upos === "NOUN") { b.name ??= label(ref) ?? r.form; b.proper ||= r.upos === "PROPN"; } seen.set(ref, b); }
    const top = [...seen.values()].filter((b) => b.name).sort((a, b) => b.n - a.n || b.proper - a.proper).slice(0, BEINGS);
    if (!top.length) return mine.length ? out(`It begins: ${quoted(mine.slice(0, 1))}`, mine.slice(0, 1), "this") : null;
    const said = top.map((b) => (b.proper ? b.name : `the ${String(b.name).replace(/^((the|a|an|this|that|these|those) )+/i, "")}`));
    const first = mine.find((p) => does(p, top[0].ref)) ?? mine.find((p) => p.rows.some((r) => refAt(p, r) === top[0].ref));
    return out(`It's mostly about ${joined(said)}. For instance: ${quoted([first])}`, [first], "this");
  }
  const who = asksDeeds(rows); if (!who?.length) return null;
  const wanted = who.map(low), name = who.map((r) => r.form).join(" ");
  let ref = null, named = []; for (const p of mine) { const hit = p.rows.filter((r) => wanted.includes(low(r))); if (hit.length < wanted.length) continue; named.push(p); ref ??= refAt(p, hit.at(-1)); }
  if (!named.length) return null;
  const deeds = ref ? mine.filter((p) => does(p, ref)) : [];
  if (deeds.length) return out(`In your file: ${quoted(deeds.slice(0, DEEDS))}${deeds.length > DEEDS ? ` (${deeds.length - DEEDS} more like that.)` : ""}`, deeds.slice(0, DEEDS), "deeds");
  return out(`Your file names ${name}, but I don't find it saying ${name} did anything. It does say: ${quoted(named.slice(0, 1))}`, named.slice(0, 1), "deeds_none");
}
