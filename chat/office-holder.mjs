// native/chat/office-holder.mjs — WHO HOLDS AN OFFICE NOW: the gap "who is the president?" has a shape (a person asked for by description), and Wikidata can fill it.
// The owner (2026-11-24): "get the version of this app working that can answer all this: who is the president?" and, after the first version answered for the United States: "it needs to reason about what country they
// might mean, don't have it assume US". And: "make sure there is no special door for this". The thread names no door: it asks which doors are declared to fill the gap's shape (doors.mjs `fills`), and this is one.
// What it does, with Wikidata's own ids as the only vocabulary (P39 position held, P580 start, P582 end, P1001 applies to jurisdiction):
//   1. offices are found by what they are called (entity search: the description, the description + " of", and, when the question names a place, the description + " of " + the place)
//   2. each is weighed by how many language editions of Wikipedia have it (its sitelinks: the giver's own measure of how widely known it is)
//   3. an OFFICE is an item that applies to a jurisdiction (P1001); a bare title ("king", "president") does not, and many people hold a title at once, so a title is not asked for its holder. It must carry every word asked.
//   4. the holder is the person whose position-held statement for the office has a start no later than today (the clock the chat is given) and no end. Two statements can both qualify, and Wikidata carries noise (found 2026-12-09:
//      a French lawyer's item claimed "President of India" from 2024, a claim on the person's side alone). So the OFFICE'S OWN record is read too (P1308, officeholder): a holder it lists outweighs one it does not, and only among equals
//      the latest start wins. Where the office lists nobody the evidence does not discriminate and the latest start wins as before. The one set aside is said, with why. A holder the giver gives no NAME in English (or `mul`) is not said at all.
//   5. WHICH COUNTRY (or body) is meant is REASONED, not assumed. In this order, by evidence: (a) the place the question names ("the president of France"), (b) a place named earlier in the thread that is the jurisdiction of
//      exactly one office, (c) nothing: then no country is picked. The offices that have a holder are listed with their holders, most widely known first, and the person is asked which one they meant.
//   officeHolder(description, { getJson, now, places, context }) -> { ok, basis, text, office?, holder?, candidates, trail, cites, introduce?, data } | { ok: false, gap, text }
import { NAME_LANGUAGES } from "./givens.mjs";
const API = "https://www.wikidata.org/w/api.php", SPARQL = "https://query.wikidata.org/sparql", PAGE = "https://www.wikidata.org/wiki/";
export const DIALS = Object.freeze({
  weighed: { value: 20, why: "offices whose holders are asked of the query service: the most widely known ones (by sitelinks); the service is slow and rate-limited, and an office outside the first twenty is not one a person means by its bare name" },
  waitMs: { value: 30000, why: "how long the query service is waited for (the chat's other givers wait eight seconds; this one is slower by its nature)" },
  perSearch: { value: 10, why: "entity-search hits asked for each name of the office: enough that the widely known offices of one name are all there (the weighing by sitelinks, not the order of the search, picks among them)" },
  listed: { value: 4, why: "offices listed with their holders when no country is known: a person asked 'which?' needs the few they most likely mean, and the rest is one question away" },
});
const q = (o) => new URLSearchParams(o).toString();
const idOf = (uri) => String(uri ?? "").split("/").pop();
const MONTH = (d) => new Intl.DateTimeFormat("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
const wordsOf = (label) => new Set(String(label ?? "").toLowerCase().split(" ").map((w) => [...w].filter((c) => c.toLowerCase() !== c.toUpperCase() || (c >= "0" && c <= "9")).join("")).filter(Boolean));
/** a holder the office's own record lists outweighs one it does not; among equals (both listed, both not, or no list given) the latest start */
const outweighs = (a, b) => (a.listedByOffice === true) !== (b.listedByOffice === true) ? a.listedByOffice === true : a.start > b.start;
const norm = (s) => [...String(s ?? "").toLowerCase().split(" ").filter(Boolean)].join(" ");

export async function officeHolder(description, { getJson, now = new Date(), places = [], context = [] } = {}) {
  const words = String(description ?? "").split(" ").filter(Boolean), desc = words.join(" ").toLowerCase(), head = words.at(-1)?.toLowerCase(), named = [...new Set(places.map(norm).filter(Boolean))];
  if (!desc) return { ok: false, gap: "needs_argument", text: "Which office?" };
  const today = new Date(now).toISOString().slice(0, 10);
  // 1. the offices called that
  const generic = [...new Set([`${desc} of`, desc, `${head} of`, head])], byPlace = named.flatMap((p) => [...new Set([`${desc} of ${p}`, `${head} of ${p}`])]);
  const found = new Map(), viaPlace = new Set();
  for (const name of [...byPlace, ...generic]) {
    let j; try { j = await getJson(`${API}?${q({ action: "wbsearchentities", search: name, language: "en", type: "item", limit: String(DIALS.perSearch.value), format: "json" })}`); } catch (e) { if (!found.size) throw e; continue; }
    for (const r of j?.search ?? []) if (r.id) { if (!found.has(r.id)) found.set(r.id, { id: r.id, label: r.label ?? r.id, description: r.description ?? null }); if (byPlace.includes(name)) viaPlace.add(r.id); }
  }
  if (!found.size) return { ok: false, gap: "no_such_office", text: `Wikidata has no office called “${desc}”.` };
  // 2. how widely known each is (its sitelinks)
  const ids = [...found.keys()].slice(0, 50), links = new Map();
  const sj = await getJson(`${API}?${q({ action: "wbgetentities", ids: ids.join("|"), props: "sitelinks", format: "json" })}`);
  for (const id of ids) links.set(id, Object.keys(sj?.entities?.[id]?.sitelinks ?? {}).length);
  // 3 and 4. which offices there are (they must carry every word asked, and apply to a jurisdiction) and who holds each now
  const asked = async (need) => {
    const fit = ids.filter((id) => need.every((w) => wordsOf(found.get(id).label).has(w))); if (!fit.length) return null;
    const weighed = [...fit].sort((a, b) => (links.get(b) ?? 0) - (links.get(a) ?? 0) || a.localeCompare(b)).slice(0, DIALS.weighed.value);
    const sparql = `SELECT ?office ?person ?personLabel ?start ?named ?jurisdictionLabel WHERE { VALUES ?office { ${weighed.map((i) => `wd:${i}`).join(" ")} } ?office wdt:P1001 ?jurisdiction . ?person p:P39 ?st . ?st ps:P39 ?office ; pq:P580 ?start . FILTER NOT EXISTS { ?st pq:P582 ?end } BIND(EXISTS { ?office wdt:P1308 ?person } AS ?named) SERVICE wikibase:label { bd:serviceParam wikibase:language "${NAME_LANGUAGES.join(",")}". } }`;
    const rj = await getJson(`${SPARQL}?${q({ query: sparql, format: "json" })}`, DIALS.waitMs.value), held = new Map(), listed = [], where = new Map();   // office -> the holder with the latest start no later than today; where: office -> its jurisdictions
    for (const b of rj?.results?.bindings ?? []) {
      const office = idOf(b.office?.value), start = String(b.start?.value ?? "").slice(0, 10), pid = idOf(b.person?.value), person = { id: pid, label: b.personLabel?.value && b.personLabel.value !== pid ? b.personLabel.value : null, start, listedByOffice: b.named === undefined ? null : String(b.named.value) === "true" }; if (!office || !start) continue;
      if (b.jurisdictionLabel?.value) { if (!where.has(office)) where.set(office, new Set()); where.get(office).add(b.jurisdictionLabel.value); }
      listed.push({ office, ...person }); if (start > today) continue;
      const have = held.get(office); if (!have || outweighs(person, have)) held.set(office, person);
    }
    return held.size ? { held, listed, where, fit: fit.length, weighed: weighed.length, need } : null;
  };
  const need = [...wordsOf(desc)], hit = (await asked(need)) ?? (need.length > 1 ? await asked([...wordsOf(head)]) : null);
  const holders = hit?.held ?? new Map(), unnamed = new Map([...holders].filter(([, p]) => !p.label)); for (const id of unnamed.keys()) holders.delete(id);
  const ranked = [...holders.keys()].sort((a, b) => (links.get(b) ?? 0) - (links.get(a) ?? 0) || a.localeCompare(b));
  const ed = (id) => `${links.get(id) ?? 0} language editions`;
  if (!ranked.length && unnamed.size) { const [oid, p] = [...unnamed][0]; return { ok: false, gap: "holder_unnamed", text: `Wikidata lists a current holder of the ${found.get(oid)?.label ?? desc}, but gives that item no name I can read.`, cites: [{ label: "Wikidata", id: p.id, url: `${PAGE}${p.id}` }], trail: [{ rung: "holds it", where: `${found.get(oid)?.label ?? desc}: an item with no name in ${NAME_LANGUAGES.join(" or ")}`, verdict: "an id is not a name: it is not said as the answer" }] }; }
  if (!ranked.length) return { ok: false, gap: "no_current_holder", text: named.length ? `I found no office called “${desc}” of ${named.join(" or ")} with a holder who has a start date and no end.` : `Wikidata lists offices called “${desc}”, but none with a holder who has a start date and no end.` };
  const placeOf = (id) => [...(hit.where.get(id) ?? [])];
  const cand = (id) => ({ id, label: found.get(id).label, holder: holders.get(id), jurisdictions: placeOf(id), sitelinks: links.get(id) ?? 0 });
  // 5. WHICH COUNTRY: the question names one; else the thread does (exactly one office's jurisdiction is a name the thread holds); else none is picked
  const inQuestion = named.length ? ranked.filter((id) => viaPlace.has(id) || placeOf(id).some((p) => named.includes(norm(p))) || named.some((p) => wordsOf(found.get(id).label).has(p))) : [];
  const ctx = new Set(context.map(norm).filter(Boolean)), inThread = !named.length ? ranked.filter((id) => placeOf(id).some((p) => ctx.has(norm(p)))) : [];
  if (named.length && !inQuestion.length) return { ok: false, gap: "no_such_office_there", text: `I found no office called “${desc}” of ${named.join(" or ")} with a current holder on Wikidata.`, trail: [{ rung: "country named in the question", where: named.join(", "), verdict: `no office called “${desc}” that applies to it has a holder with a start date and no end` }] };
  const basis = inQuestion.length ? "question" : inThread.length ? "thread" : ranked.length === 1 ? "only" : "none", pool = basis === "question" ? inQuestion : basis === "thread" ? inThread : ranked;   // "only": nothing says which, but only one office fits, so nothing is chosen among alternatives
  const noise = (id) => hit.listed.filter((x) => x.office === id && x.id !== holders.get(id).id).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 4);
  const known = [...found.values()].sort((a, b) => (links.get(b.id) ?? 0) - (links.get(a.id) ?? 0) || a.id.localeCompare(b.id));
  const when = (id) => MONTH(new Date(`${holders.get(id).start}T00:00:00Z`));
  const trail = [
    { rung: "offices found", where: `${found.size} items on Wikidata named like “${desc}”`, verdict: known.slice(0, 6).map((o) => `${o.label} (${ed(o.id)})`).join("; ") },
    { rung: "kept", where: `${hit.fit} carry every word of ${hit.need.map((w) => `“${w}”`).join(" and ")}; ${holders.size} of the ${hit.weighed} weighed apply to a jurisdiction and have a holder with a start date and no end`, verdict: "a bare title (“president” alone) applies to no jurisdiction and is not asked for a holder: many people hold a title at once" },
    ...ranked.slice(0, DIALS.listed.value).map((id) => ({ rung: "holds it", where: `${found.get(id).label}${placeOf(id).length ? ` (${placeOf(id).join(", ")})` : ""}: ${holders.get(id).label}, since ${when(id)}`, verdict: ed(id) })),
    { rung: "country named in the question", where: named.length ? named.join(", ") : "none", verdict: named.length ? (inQuestion.length ? `${inQuestion.length} office${inQuestion.length === 1 ? "" : "s"} of that place` : "no office of that place") : "the question does not say which country (or body) is meant" },
    { rung: "country named in the thread", where: context.length ? (inThread.length ? inThread.flatMap(placeOf).filter((p) => ctx.has(norm(p))).join(", ") : `none of the ${context.length} names you have given me is the jurisdiction of one of these offices`) : "nothing has been said", verdict: named.length ? "not needed: the question names one" : inThread.length ? "the thread names the place, so that is the office meant" : "no evidence there either" },
  ];
  if (basis !== "none") {
    const top = pool[0], office = found.get(top), holder = holders.get(top), where = basis === "thread" ? placeOf(top).find((p) => ctx.has(norm(p))) : placeOf(top)[0], line = `${holder.label} has been the ${office.label} since ${when(top)}.`;
    const noisy = noise(top);
    return { ok: true, basis, text: basis === "thread" ? `${line} I took ${where} because you mentioned it.` : line, office: { id: top, label: office.label, sitelinks: links.get(top) }, holder: { id: holder.id, label: holder.label }, since: holder.start, candidates: pool.map(cand),
      trail: [...trail, ...(noisy.length ? [{ rung: "set aside", where: `also listed as holding ${office.label} with no end date: ${noisy.map((x) => `${x.label ?? "an item with no name I can read"} (${x.start > today ? "starts after today" : `started ${x.start}`}${x.listedByOffice === false ? ", and the office's own record does not list them" : ""})`).join(", ")}`, verdict: holder.listedByOffice === true && noisy.some((x) => x.listedByOffice === false) ? `the giver carries noise: the office's own record lists ${holder.label}, and a claim on the person's side alone is set aside; among holders the office lists the latest start no later than today (${today}) is taken, and the date is said` : `the giver carries noise: only the latest start no later than today (${today}) is taken, and the date is said` }] : []),
        { rung: "chose", where: office.label, verdict: basis === "question" ? "the office of the place the question names" + (pool.length > 1 ? `; the most widely known of ${pool.length} that fit (${ed(top)})` : "") : basis === "only" ? "the only office that fits: nothing was chosen among alternatives" : `the office of ${where}, which you mentioned (${ed(top)})` }],
      introduce: { text: `${holder.label} is the ${office.label}.`, source: "Wikidata" }, cites: [{ label: "Wikidata", id: holder.id, url: `${PAGE}${holder.id}` }], data: { office: top, holder: holder.id, basis, candidates: ranked.length, today } };
  }
  // no country is known: say so, give the offices that fit with their holders, and ask which was meant (nothing is added to the thread: no office is taken as the one)
  const shown = ranked.slice(0, DIALS.listed.value), lines = shown.map((id) => `the ${found.get(id).label} is ${holders.get(id).label} (since ${when(id)})`);
  const text = `That depends on the country. ${lines.map((l, i) => (i === 0 ? l[0].toUpperCase() + l.slice(1) : l)).join("; ")}. Which one did you mean?`;
  return { ok: true, basis, text, candidates: shown.map(cand), asks: "which office", trail: [...trail, { rung: "chose", where: "no office", verdict: `nothing in the question or the thread says which, so none is taken as the one: the ${shown.length} most widely known are listed with their holders and the question is put back to you` }],
    cites: shown.map((id) => ({ label: "Wikidata", id: holders.get(id).id, url: `${PAGE}${holders.get(id).id}` })), data: { basis, candidates: ranked.length, today } };
}
