// chat/prosify-record.mjs — THE PRETTY LAYER FOR A RECORD. A row of the person's own database, or an entry of a log, is first said mechanically (own-local-worker.mjs renders it as a statement, the subject first); a model may then say
// it as one plain sentence, and that sentence is CHECKED against the record before it replaces the mechanical words: every name and every number in it must already be in the record or in the question. A wording that
// brings one that is not there is refused (it is what the mouth made up), and so is one that is not there in time: the mechanical words stand. The model reads nothing of the world here; it voices what it is handed.
import { chat, modelName, BUDGET } from "./models.mjs";

const low = (s) => String(s ?? "").toLowerCase();
/** wordRecord({ question, record, rowsOf }) → { ok: true, text, model } | { ok: false, gap, brought? } */
export async function wordRecord({ question, record, rowsOf, ask = chat, model = modelName(), budget = BUDGET.prosify }) {
  if (!model || !String(record ?? "").trim()) return { ok: false, gap: "no_model" };
  let out;
  try { out = await ask([{ role: "user", content: `Someone asked: ${JSON.stringify(String(question ?? ""))}\nThis is everything a record says, field by field:\n${record}\n\nAnswer them in one plain sentence, speaking to them (say "your" where the record says "our"), using only what the record says. Add no name, number or fact that is not in it. Reply with the sentence only.` }], { temperature: 0, maxTokens: 80, seed: 1, timeout: budget }); }
  catch (e) { return { ok: false, gap: e?.name === "TimeoutError" || e?.name === "AbortError" ? "too_slow" : "unreachable", why: String(e?.message ?? e).slice(0, 80) }; }
  const text = String(out ?? "").trim().split("\n").map((x) => x.trim()).find(Boolean) ?? "";
  if (!text) return { ok: false, gap: "empty" };
  // the reader's marks, not a list of words: a name or a number is what the reader tags PROPN or NUM
  const held = new Set([record, question].flatMap((t) => (rowsOf(String(t ?? "")) ?? []).map((r) => low(r.form))));
  const brought = (rowsOf(text) ?? []).filter((r) => ["PROPN", "NUM"].includes(r.upos) && !held.has(low(r.form))).map((r) => String(r.form));
  return brought.length ? { ok: false, gap: "brought_new", brought, text } : { ok: true, text, model };
}
