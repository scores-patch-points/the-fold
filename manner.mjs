// native/chat/manner.mjs — HOW A PUBLISHED PERSONA PROMPT SAYS TO REPLY, only the part that bears (owner 2026-12-05: "reply using instructions from the
// Frontier Lab personas without sticking the whole prompt in there. We would only want to fold in and insert what's relevant"). The persona reader already
// takes the sentences saying what its protagonist does or should do (personas.mjs). From those, the few NEAREST the moment are handed to the small model;
// nearness only nominates, and the gate that checks what is said is unchanged, so no instruction can make the reply assert anything.
// LEFT OUT, declared, typed in: prohibitions (a prompt gives information, not "never"), anything about tools, files or links (the mouth has none), and long
// sentences. At most three, within a declared budget of letters.
export const DIALS = Object.freeze({ keep: 3, letters: 420, longest: 220 });
const OUT = ["tool", "search", "file", "artifact", "http", "`", "<", "memory", "code", "image", "citation", "{", "api"];
const MOMENT = { told: "How to reply when a person tells you something about their life", unsaid: "How to reply when a person asks something you do not know", verdict: "How to answer a direct question plainly" };
const low = (s) => String(s ?? "").toLowerCase();

export const usable = (persona) => (persona?.instructions ?? []).filter((b) => !b.negative && b.text.length <= DIALS.longest && !OUT.some((w) => low(b.text).includes(w))).map((b) => b.text.split(/\s+/).join(" "));
/** manner({ persona, kind, message, embed(texts) -> vectors, gary }) -> { lines, from, of } */
export async function manner({ persona, kind, message, embed, gary = null, cache = new Map() }) {
  const lines = usable(persona); if (!lines.length) return { lines: [], from: persona?.label ?? persona?.name ?? null, of: 0 };
  const key = persona.path ?? persona.name; let vs = cache.get(key);
  if (!vs) { vs = []; for (let i = 0; i < lines.length; i += 64) vs.push(...(await embed(lines.slice(i, i + 64)))); cache.set(key, vs); }
  const [q] = await embed([`${MOMENT[kind] ?? MOMENT.told}: ${message}`]);
  const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); }, u = unit(q);
  const near = lines.map((text, i) => ({ text, s: unit(vs[i]).reduce((a, x, k) => a + x * u[k], 0) })).sort((a, b) => b.s - a.s);
  const chosen = []; let size = 0;
  for (const c of near) {
    if (chosen.length >= DIALS.keep || size + c.text.length > DIALS.letters) continue;
    // the prompt's own name for itself is said as "you"
    const said = persona.name ? c.text.split(persona.name).join("you") : c.text;
    if (gary?.check([{ role: "system", content: said }, { role: "user", content: message }], {}).findings.some((f) => f.severity === "refuse" && f.rule !== "no-oracle-mode")) continue;
    chosen.push(said); size += said.length;
  }
  return { lines: chosen, from: persona.label ?? persona.name, of: lines.length };
}
