// native/chat/ylir-collections.mjs — THE HOLONS OF THE CORPUS, FOR A NOUN: what is possible and what is probable at each level.
// The owner (2026-11-24): "we need to know what is possible for a given referent, and also what is probable. low = possibility, high = probability ... low vs high is about holon position" (Wilber's tenet 6:
// "the lower sets the possibilities of the higher; the higher sets the probabilities of the lower"). The corpus is a holarchy of wholes that are parts of wholes: a sentence (one use of the noun under a verb) is
// part of a document, a document of a collection (the corpus's own folders: novels, trials, holy texts, children's books ...), a collection of the corpus. At each holon:
//   POSSIBLE  is set from the level BELOW: the verbs a use of the noun is witnessed under in the parts of that holon, the union of what they attest. It rises going up (the corpus can do all that its collections
//             can) and it has no rank and no count line: a verb is possible where a use of it is witnessed (the store keeps what is seen at least twice in a collection, the build's own floor).
//   PROBABLE  is set from the level ABOVE: P(verb | noun) inside the holon, the pair's uses over every use of the noun there. It is different at each level, and the whole a thread sits in (read off the thread's
//             own pairs) sets it for the thread.
// This opens eng-by-collection.sqlite (eval/ylir-heads/build-by-collection.mjs, read-only):
//   C.possible("door")                      the verbs witnessed in the corpus (the union over its collections);  C.possible("door", "14-holy-texts")  and in one collection
//   C.where("unlock", "door")               the collections in which that pair is witnessed
//   C.probability("unlock", "door", coll)   P(verb | noun, collection);  C.top("door", { coll })  the most probable first
//   C.whole([{ verb, dep }, ...])           which collection the thread's own pairs most likely sit in: the posterior (Dirichlet-smoothed toward the corpus, uniform prior)
//   C.mixture("open", "door", posterior)    P(verb | noun) under that posterior: what the thread's whole makes probable
// Pure reads; no network; nothing written. Absent store = null (a typed absence: say it is not built, and how).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DEFAULT_FILE = path.join(os.homedir(), ".khora", "ylir-heads", "eng-by-collection.sqlite");
export const DIALS = Object.freeze({
  mu: { value: 10, why: "Dirichlet smoothing toward the whole corpus: a collection's own count for a noun is trusted against ten pseudo-uses of the corpus-wide distribution, so a noun seen three times in a small collection does not decide its collection. Declared, not fitted." },
  prior: { value: "uniform", why: "every collection starts equally likely: the thread, not the size of the collection, says where it sits (a size prior would always say the biggest)" },
});

export function openCollections({ file = DEFAULT_FILE } = {}) {
  if (!fs.existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  let stamp = null; try { stamp = JSON.parse(db.prepare("SELECT v FROM meta WHERE k = 'built'").get()?.v ?? "null"); } catch { stamp = null; }
  if (!stamp) { db.close(); return null; }   // the build writes its `built` row last
  const colls = db.prepare("SELECT coll, docs, uses FROM colls ORDER BY uses DESC").all().map((r) => ({ coll: r.coll, docs: Number(r.docs), uses: Number(r.uses) }));
  const qPair = db.prepare("SELECT n FROM pairs_coll WHERE coll = ? AND head = ? AND dep = ?"), qUses = db.prepare("SELECT n FROM deps_coll WHERE coll = ? AND dep = ?"), qPairAll = db.prepare("SELECT SUM(n) s FROM pairs_coll WHERE head = ? AND dep = ?"), qUsesAll = db.prepare("SELECT SUM(n) s FROM deps_coll WHERE dep = ?");
  const qTop = db.prepare("SELECT head, n FROM pairs_coll WHERE coll = ? AND dep = ? ORDER BY n DESC LIMIT ?"), qTopAll = db.prepare("SELECT head, SUM(n) n FROM pairs_coll WHERE dep = ? GROUP BY head ORDER BY n DESC LIMIT ?");
  const usesIn = (c, d) => Number(qUses.get(c, d)?.n ?? 0), usesAll = (d) => Number(qUsesAll.get(d)?.s ?? 0);
  const pairIn = (c, v, d) => Number(qPair.get(c, v, d)?.n ?? 0), pairAll = (v, d) => Number(qPairAll.get(v, d)?.s ?? 0);
  const norm = (x) => String(x ?? "").toLowerCase();
  const self = {
    stamp, file, collections: colls,
    /** every use of the noun under a verb, in the collection (or the whole corpus when none is named) */
    uses: (noun, coll = null) => (coll ? usesIn(coll, norm(noun)) : usesAll(norm(noun))),
    /** WHAT IS POSSIBLE, set from below: the verbs a use of the noun is witnessed under in the collection, or in the corpus (the union over its collections, with the collections each is witnessed in). Unranked: sorted by name. */
    possible(noun, coll = null) {
      const d = norm(noun);
      return coll ? db.prepare("SELECT head, n FROM pairs_coll WHERE coll = ? AND dep = ? ORDER BY head").all(coll, d).map((r) => ({ verb: r.head, n: Number(r.n) }))
        : db.prepare("SELECT head, SUM(n) n, COUNT(*) c FROM pairs_coll WHERE dep = ? GROUP BY head ORDER BY head").all(d).map((r) => ({ verb: r.head, n: Number(r.n), collections: Number(r.c) }));
    },
    /** the collections in which the pair is witnessed */
    where(verb, noun) { return db.prepare("SELECT coll, n FROM pairs_coll WHERE head = ? AND dep = ? ORDER BY n DESC").all(norm(verb), norm(noun)).map((r) => ({ coll: r.coll, n: Number(r.n) })); },
    /** P(verb | noun) in the collection (or the whole corpus): the pair's uses over every use of the noun; null when the noun is not there at all */
    probability(verb, noun, coll = null) {
      const v = norm(verb), d = norm(noun), u = coll ? usesIn(coll, d) : usesAll(d); if (!u) return null;
      const n = coll ? pairIn(coll, v, d) : pairAll(v, d);
      return { n, uses: u, p: n / u };
    },
    /** the verbs most probable for the noun in the collection (or the whole corpus), most probable first: counts and shares, never lift */
    top(noun, { coll = null, k = 8 } = {}) {
      const d = norm(noun), u = coll ? usesIn(coll, d) : usesAll(d); if (!u) return [];
      return (coll ? qTop.all(coll, d, k) : qTopAll.all(d, k)).map((r) => ({ verb: r.head, n: Number(r.n), uses: u, p: Number(r.n) / u }));
    },
    /** P(verb | noun, collection), smoothed toward the whole corpus: (n_c + mu * P_all) / (uses_c + mu) */
    smoothed(verb, noun, coll) {
      const v = norm(verb), d = norm(noun), mu = DIALS.mu.value, ua = usesAll(d); if (!ua) return null;
      const pAll = pairAll(v, d) / ua, uc = usesIn(coll, d);
      return (pairIn(coll, v, d) + mu * pAll) / (uc + mu);
    },
    /** WHICH WHOLE THE THREAD SITS IN: the posterior over collections given the thread's own (verb, noun) pairs. Only pairs the corpus holds somewhere speak (a pair seen nowhere says the same to every collection). */
    whole(pairs, { top = colls.length } = {}) {
      const ev = pairs.map((x) => ({ verb: norm(x.verb), dep: norm(x.dep) })).filter((x) => x.verb && x.dep && pairAll(x.verb, x.dep) > 0);
      const logs = colls.map((c) => ({ coll: c.coll, log: ev.reduce((s, x) => s + Math.log(self.smoothed(x.verb, x.dep, c.coll)), 0) }));
      const m = Math.max(...logs.map((x) => x.log), 0), z = logs.reduce((s, x) => s + Math.exp(x.log - m), 0);
      return { evidence: ev.length, posterior: logs.map((x) => ({ coll: x.coll, p: Math.exp(x.log - m) / z, log: x.log })).sort((a, b) => b.p - a.p).slice(0, top) };
    },
    /** P(verb | noun) under a posterior over collections: what the thread's whole makes probable */
    mixture(verb, noun, posterior) {
      let s = 0, w = 0; for (const x of posterior.posterior ?? posterior) { const q = self.smoothed(verb, noun, x.coll); if (q != null) { s += x.p * q; w += x.p; } }
      return w ? s / w : null;
    },
    close() { db.close(); },
  };
  return self;
}
