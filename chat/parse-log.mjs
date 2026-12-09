// chat/parse-log.mjs — EVERY LAYER OF EVERY PARSE GOES IN THE PHAROS LOG (the owner, 2026-12-08: "we need all the layers of parsing to be in the pharos log").
// One entry of kind `parse` for each text a turn read:
//   rows       what the chat actually read it as (the reader's words, tags and links), and the correction made to them, where one was
//   layers     Panini's canonical layers of the same text (reading/layers.mjs): morpheme, word, phrase, clause, Pāṇini's roles, discourse, the cube, and every gap
//   parsers    for the message itself: what the arithmetic, date and script parsers recognised, how much surprise each removed and left, and which was steered to
//   belief     for the message itself: each edge between referents it added, with its belief surprisal, how far it moved belief, and how much of that was load-bearing
// Nothing is summarised away. A layer that could not be made is a gap with its reason, never a missing field.
import { createHash } from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { weaveOne } from "./record.mjs";

const SIBLINGS = path.join(import.meta.dirname, "..", "..");
let LAYERS;
async function canonical(text, language) {
  try {
    process.env.ZENODOTUS ||= path.join(SIBLINGS, "Zenodotus");
    LAYERS ??= import(pathToFileURL(path.join(process.env.PANINI_HOME || path.join(SIBLINGS, "Panini"), "reading", "layers.mjs")).href);
    return await (await LAYERS).readLayers(text, { language });
  } catch (e) { LAYERS = undefined; return { gap: "no_canonical_layers", detail: String(e?.message ?? e).slice(0, 200) }; }
}

/** writeParses(log, { thread, turn, reader, message, reads: Map text → { rows, corrected }, steering, belief }) → how many entries were written */
export async function writeParses(log, { thread, turn, reader, message = null, reads, steering = null, belief = null }) {
  let n = 0;
  for (const [text, read] of reads) {
    if (!String(text).trim()) continue;
    const sha = createHash("sha256").update(text).digest("hex"), mine = text === message;
    const body = {
      thread, turn, sha256: sha, text, said: mine, language: read.language ?? "eng", reader: read.reader ?? reader,
      rows: read.rows, ...(read.corrected ? { corrected: read.corrected } : {}),
      layers: await canonical(text, read.language ?? "eng"),
      ...(mine ? { parsers: steering ? { surprisal: steering.surprisal, readings: steering.readings.map(({ answer, ...r }) => ({ ...r, answered: answer?.text ?? answer?.display ?? null })), chosen: steering.chosen?.parser ?? null } : { gap: "not_steered" } } : {}),
      ...(mine ? { belief: belief ?? { gap: "nothing_taken_in" } } : {}),
    };
    weaveOne(log, { cell: "SEG·Figure", kind: "parse", addr: `parse:${thread}:${turn}:${sha.slice(0, 24)}`, body });
    n++;
  }
  return n;
}
