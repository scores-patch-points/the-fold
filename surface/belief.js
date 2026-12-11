// The belief graph proof page: it runs the engine's battery (chat/belief-proof.mjs) and draws what the engine sends. It decides nothing. Everything is put on the page as TEXT or SVG attributes, never as markup.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...kids) => { p.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false)); return p; };
const NS = "http://www.w3.org/2000/svg";
const sv = (tag, attrs = {}, text = null) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); if (text != null) e.textContent = text; return e; };

function scoreboard(r) {
  const box = (n, label, cls) => add(el("div", `box ${cls}`), el("b", "", String(n)), el("span", "", label));
  const odd = r.cases.filter((c) => c.surprise);
  const wanted = r.cases.filter((c) => c.predict === "fail" && !c.pass).length;
  return add(el("div"), el("h2", "", "Result"), add(el("div", "score"), box(r.passed, `of ${r.cases.length} cases pass`, "pass"), box(r.failed, "fail", "fail"), box(wanted, "failed as predicted (known limits)", ""), box(odd.length, "predictions wrong", "odd")),
    el("p", "note", odd.length ? `Where the prediction was wrong: ${odd.map((c) => `“${c.id}” (predicted ${c.predict}, ${c.pass ? "passed" : "failed"})`).join("; ")}.` : "Every prediction held."));
}

// the graph: beings on a circle, each claim a curve between the beings it binds, drawn in the colour of whoever said it; claims that are OPPOSED across the two models are dashed red
function drawGraph(g) {
  const W = 940, H = 520, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 78, nodes = g.nodes, pos = new Map();
  nodes.forEach((n, i) => { const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2; pos.set(n.id, { x: cx + R * 1.45 * Math.cos(a), y: cy + R * Math.sin(a) }); });
  const svg = sv("svg", { class: "net", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "The belief graph: beings and the claims between them, by who said them" });
  const defs = sv("defs"); for (const [id, fill] of [["told", "#8a8a96"], ["A", "#2f6fed"], ["B", "#d98e3f"], ["opp", "#d32f2f"]]) add(defs, add(sv("marker", { id: `ar-${id}`, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }), sv("path", { d: "M 0 0 L 10 5 L 0 10 z", fill }))); svg.append(defs);
  const oppClaims = new Set([...g.opposed, ...g.nominated].flatMap((o) => [o.a, o.b])), seenPair = new Map();
  for (const e of g.edges) {
    const a = pos.get(e.from), b = pos.get(e.to); if (!a || !b) continue;
    const key = [e.from, e.to].sort().join("|"), k = seenPair.get(key) ?? 0; seenPair.set(key, k + 1);
    const opp = oppClaims.has(e.claim), grp = sv("g", { class: `edge ${e.by}${opp ? " opp" : ""}` });
    let d, lx, ly;
    if (e.self) { d = `M ${a.x - 8} ${a.y - 26} C ${a.x - 44} ${a.y - 78 - k * 12}, ${a.x + 44} ${a.y - 78 - k * 12}, ${a.x + 8} ${a.y - 26}`; lx = a.x; ly = a.y - 74 - k * 12; }
    else {
      // the bend is measured against ONE direction for the pair (sorted), so two claims between the same beings in opposite directions bend to opposite sides and never lie on each other; the path itself runs from the agent to the other being
      const [p, q] = [e.from, e.to].sort(), P = pos.get(p), Q = pos.get(q), dx = Q.x - P.x, dy = Q.y - P.y, len = Math.hypot(dx, dy) || 1, off = (k % 2 ? -1 : 1) * (26 + Math.floor(k / 2) * 24);
      const qx = (a.x + b.x) / 2 - (dy / len) * off, qy = (a.y + b.y) / 2 + (dx / len) * off; d = `M ${a.x} ${a.y} Q ${qx} ${qy} ${b.x} ${b.y}`; lx = (a.x + 2 * qx + b.x) / 4; ly = (a.y + 2 * qy + b.y) / 4;
    }
    const path = sv("path", { d }); path.setAttribute("marker-end", `url(#ar-${opp ? "opp" : e.by})`);
    add(grp, path, sv("text", { x: lx, y: ly }, `${e.label}${e.role ? ` (${e.role})` : ""}`)); svg.append(grp);
  }
  for (const n of nodes) { const p = pos.get(n.id), grp = sv("g", { class: "node" }); add(grp, sv("circle", { cx: p.x, cy: p.y, r: 24 }), sv("text", { x: p.x, y: p.y }, n.id.length > 9 ? `${n.id.slice(0, 8)}…` : n.id)); svg.append(grp); }
  return svg;
}
function graphSection(g) {
  if (!g || g.error) return add(el("div"), el("h2", "", "The graph"), el("p", "bp-err", `The graph could not be built: ${g?.error ?? "no graph"}`));
  const sec = el("div");
  add(sec, el("h2", "", "The graph of one conversation"), el("p", "note", `You told it: “${g.told}” Two models then each said something. Each model's words were read into its own fold. The graph draws every claim between the beings it binds, in the colour of whoever said it. Claims Penelope judges not the same, and claims the structure only nominates as different, are dashed red.`),
    add(el("div", "legend"), add(el("span"), el("i", "sw told"), "what you told"), add(el("span"), el("i", "sw a"), "model A"), add(el("span"), el("i", "sw b"), "model B"), add(el("span"), el("i", "sw opp"), "not the same / nominated")),
    add(el("p", "said"), el("b", "", "Model A said: "), g.said.A), add(el("p", "said"), el("b", "", "Model B said: "), g.said.B), drawGraph(g));
  const d = g.diff;
  add(sec, el("h2", "", "What differs between them, read from the structure"), add(el("ul", "opp-list"),
    el("li", "", `Beings only A brought: ${d.entities.onlyA.join(", ") || "none"}. Only B: ${d.entities.onlyB.join(", ") || "none"}. Both: ${d.entities.both.join(", ") || "none"}.`),
    el("li", "", `Claims: ${d.claims.both} the same in both, ${d.claims.conditional.length} the same if you accept a tie, ${d.claims.onlyA} only A's, ${d.claims.onlyB} only B's.`),
    ...d.claims.opposed.map((o) => el("li", "", `Not the same (Penelope): A holds “${o.a}” and B holds “${o.b}” (${o.how}).`)),
    ...d.claims.nominated.map((o) => el("li", "", `Structure nominates, Penelope cannot tell: A “${o.a}” and B “${o.b}” — ${o.how}.`)),
    el("li", "", `Where each stands to what you told, by Penelope. A: ${Object.entries(d.standing[0]).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") || "nothing"}. B: ${Object.entries(d.standing[1]).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") || "nothing"}.`),
    el("li", "", `Pronouns in B's words: ${g.bindingsB.length ? g.bindingsB.map((b) => `“${b.form}” → ${b.chat ?? "(open)"}${b.via ? ` (${b.via})` : ""}`).join("; ") : "none"}.`)));
  const tbl = el("table", "ent"), head = el("tr"); add(head, ...["Being", "What A believes about it", "What B believes about it"].map((t) => el("th", "", t))); add(tbl, head);
  for (const [who, sides] of Object.entries(g.byEntity)) add(tbl, add(el("tr"), el("td", "", who), el("td", "", sides[0].join("  ·  ") || "—"), el("td", "", sides[1].join("  ·  ") || "—")));
  return add(sec, el("h2", "", "Belief structure by being"), tbl);
}
function casesSection(cases) {
  const tbl = el("table", "cases"), head = el("tr"); add(head, ...["", "What it tests", "The graph should say", "It said", "Result", "Predicted"].map((t) => el("th", "", t))); add(tbl, head);
  let group = null, n = 0;
  for (const c of cases) {
    if (c.group !== group) { group = c.group; const gtd = el("td", "", group); gtd.colSpan = 6; add(tbl, add(el("tr", "group"), gtd)); }
    add(tbl, add(el("tr"), el("td", "", String(++n)), el("td", "", c.tests), el("td", "", c.expected), el("td", "", c.actual), el("td", `res ${c.pass ? "pass" : "fail"}`, c.pass ? "PASS" : "FAIL"), el("td", `pred${c.surprise ? " odd" : ""}`, `${c.predict}${c.surprise ? " — wrong" : ""}`)));
  }
  return add(el("div"), el("h2", "", "Every case"), tbl);
}

async function run() {
  $("run").disabled = true; $("err").replaceChildren(); $("status").textContent = "Running the cases on fresh threads: about a minute…";
  try {
    const r = await fetch("/api/belief/proof", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? r.statusText);
    $("scoreboard").replaceChildren(scoreboard(j)); $("graph").replaceChildren(graphSection(j.graph)); $("cases").replaceChildren(casesSection(j.cases));
    for (const id of ["scoreboard", "graph", "cases"]) $(id).hidden = false; $("status").textContent = `Ran ${j.cases.length} cases just now.`;
  } catch (e) { $("err").replaceChildren(el("p", "bp-err", `The proof did not run: ${e.message}`)); $("status").textContent = ""; }
  finally { $("run").disabled = false; }
}
$("run").addEventListener("click", run);
