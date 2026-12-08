// native/chat/phrase-memory.mjs — WHAT WAS FOUND IS KEPT, in pharos, with the context it was met in, so the next time needs no request at all (owner
// 2026-12-05: "preserve these things, and relevant context around it, in the log, so it is instant next time"). A later entry adds to or supersedes an
// earlier one; nothing is erased. A lookup that failed is not kept: unreachable is not "there is none".
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = new URL(".", import.meta.url).pathname;
const KINDS = [["phrase_remembered", "INS·Figure"], ["phrase_met", "INS·Figure"], ["slot_open", "DEF·Figure"], ["slot_fit", "EVA·Figure"]];
export async function openPhraseMemory(dir) {
  const pharosHome = process.env.PHAROS_HOME ? path.resolve(process.env.PHAROS_HOME) : path.resolve(here, "..", "..", "..", "pharos");
  const P = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);
  const h = P.open("fold-phrases", { dir, writer: "khora-chat" });
  for (const [name, cell] of KINDS) if (!P.hasKind(h, name)) P.weave(h, { cell: "DEF·Figure", kind: "kind", addr: `kind:${name}`, body: { name, cell } });
  const known = new Map();
  for (const e of P.fold(h, {}).entries) if (e.kind === "phrase_remembered") known.set(e.body.phrase, { ...known.get(e.body.phrase), ...e.body });
  const write = (kind, addr, body) => P.weave(h, { cell: Object.fromEntries(KINDS)[kind], kind, addr, body: { ...body, at: new Date().toISOString() } });
  return {
    recall: (phrase) => known.get(phrase) ?? null,
    keep(phrase, part) { write("phrase_remembered", `phrase:${phrase}`, { phrase, ...part }); known.set(phrase, { ...known.get(phrase), phrase, ...part }); },
    note: (kind, addr, body) => write(kind, addr, body),
  };
}
