// native/chat/chain-who.mjs — WHO IS WHO, ASKED OF THE READING CHAIN. The chat's own binder leaves some pronouns to nobody ("it" in "The clerk did not sign
// it"), so a question about that claim found nothing. The chain (Panini story: janus offers, Penelope holds) is asked about what the person has told, and a
// pronoun the chat left unbound is bound where the chain holds a join and the chat knows the being at the other end. What is told stays the chat's own
// reading; only this binding comes from the chain, through its log under the chat's own.
// DECLARED: a binding the chat already made is left as it is. Needs PANINI_HOME and what story.mjs needs (see Panini chain/story.mjs); without PANINI_HOME it
// is a typed gap and nothing changes. The two read with different parsers, so a place is matched by sentence text and word; a place not found is left.
import { execFile } from "node:child_process";
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { createHash } from "node:crypto";

const plain = (t) => String(t ?? "").split(" ").filter(Boolean).join(" ");
const told = new Map();   // text digest -> the chain's joins: the same thread is not read twice

function ask(text, dir) {
  const key = createHash("sha256").update(text).digest("hex").slice(0, 20);
  if (told.has(key)) return Promise.resolve(told.get(key));
  // the text handed to the chain is a temporary file outside the log, removed when the chain has answered: the log itself may be kept encrypted
  const run = path.join(dir, `who-${key}-${Date.now()}`), handed = fs.mkdtempSync(path.join(os.tmpdir(), "who-text-")), file = path.join(handed, "text.txt");
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, `${text}\n`, { mode: 0o600 });
  const env = { ...process.env, READER_MEMORY: path.join(dir, "memory"), PHAROS_HOME: process.env.PHAROS_HOME ?? process.env.PHAROS_REPO };
  for (const k of ["PHAROS_LIB", "PHAROS", "PHAROS_LOG", "PHAROS_SCOPE", "STORY_LIB", "STORY_ONLY", "STORY_DOC"]) delete env[k];
  return new Promise((ok, no) => execFile(process.execPath, [path.join(process.env.PANINI_HOME, "chain", "who.mjs"), file, run], { env, timeout: 180000, maxBuffer: 1 << 24 }, (e, out, err) => {
    fs.rmSync(handed, { recursive: true, force: true });
    if (e) return no(new Error(String(err || e.message).split("\n").filter(Boolean).slice(-2).join(" ")));
    try { const joins = JSON.parse(out.trim().split("\n").pop()).joins; told.set(key, joins); ok(joins); } catch (x) { no(x); }
  }));
}

/** bindFromChain(parse, cast, { dir }) -> { bound: [{ order, word, to }], gap? }. Writes into cast.mentionOf. parse: the told sentences, in order. */
export async function bindFromChain(parse, cast, { dir }) {
  if (!process.env.PANINI_HOME) return { bound: [], gap: { gap: "no_reading_chain", detail: "set PANINI_HOME (and what chain/story.mjs needs)" } };
  if (!parse.length) return { bound: [] };   // nothing the person told: the chain is not run on empty text
  let joins;
  try { joins = await ask(parse.map((p) => p.text).join(" "), dir); } catch (e) { return { bound: [], gap: { gap: "reading_chain_failed", detail: e.message } }; }
  const rowAt = ({ sentence, word, nth }) => { const p = parse.find((x) => plain(x.text) === plain(sentence)); const rows = p?.rows.filter((r) => r.form === word) ?? []; return rows[nth] ? { p, r: rows[nth] } : null; };
  const bound = [];
  for (const j of joins) {
    const from = rowAt(j.from), to = rowAt(j.to); if (!from || !to || from.r.upos !== "PRON") continue;
    const at = `${from.p.order}.${from.r.id}`, ref = cast.mentionOf[`${to.p.order}.${to.r.id}`];
    if (cast.mentionOf[at] || !ref) continue;
    cast.mentionOf[at] = ref; bound.push({ order: from.p.order, id: from.r.id, word: from.r.form, to: to.r.form, ref });
  }
  return { bound };
}
