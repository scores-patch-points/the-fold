// chat/think.mjs — THE SMALL MODEL'S ONE NOMINATION: what kind of message comes next (thoughts.mjs says what makes it proper). The model is asked one plain question with a closed answer; what it returns is
// refused unless it is exactly one of the kinds. It never writes a sentence that is shown, and nothing waits for it: the thread asks after a reply has gone out.
import { chat, modelName } from "./models.mjs";
import { promptFor, parseNext, SCHEMA_FORMAT } from "./thoughts.mjs";

/** expectNext(recent) -> { kind, by } or null (no model, a refused answer, or an error: a missing thought is a gap, never a guess). `recent`: [{ said, replied, unanswered }] */
export async function expectNext(recent, { ask = chat, model = modelName(), signal = null } = {}) {
  if (!model || !recent?.length) return null;
  try {
    const out = await ask([{ role: "user", content: promptFor(recent) }], { temperature: 0, maxTokens: 20, seed: 1, timeout: 20_000, format: SCHEMA_FORMAT, signal });
    const kind = parseNext(out); return kind ? { kind, by: model } : null;
  } catch { return null; }
}
