// native/chat/discourse-panel.js — THE PANEL: the chat's theory of the discourse, read off its own record (discourse.mjs, GET /api/discourse).
// A side panel on the chat page. It adds one button to the header, shows the system view (stocks, flows, feedback, boundary) and the checks of the theory against its own ledger, with the turns that decide each.
// Nothing here is generated: every line is a field of the Discourse@1 object, which is built from one ledger entry per message the user typed. Plain words; no byte addresses.
(() => {
  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }, esc = (s) => { let o = ""; for (const c of String(s ?? "")) o += ENT[c] ?? c; return o; };

  const link = document.createElement("link"); link.rel = "stylesheet"; link.href = "/discourse-panel.css"; document.head.appendChild(link);   // a file, not an inline style: the page's policy allows only its own

  const btn = document.createElement("button"); btn.id = "dsc-b"; btn.type = "button"; btn.title = "The chat's theory of the discourse: what it thinks is going on, and where that fails its own checks"; btn.innerHTML = 'Discourse<span class="n none"></span>';
  const hdr = document.querySelector("header"), nw = document.getElementById("nw"); hdr.insertBefore(btn, nw);
  const panel = document.createElement("aside"); panel.id = "dsc"; panel.setAttribute("aria-label", "Theory of the discourse");
  panel.innerHTML = '<header><span class="title">Theory of the discourse</span><button class="x" type="button" aria-label="Close">×</button></header><div class="scrub" hidden><button type="button" class="pv" aria-label="Previous turn" title="Previous turn">◀</button><input type="range" min="0" max="0" value="0" aria-label="Turn: what the chat thought the conversation was about after this message"><button type="button" class="nx" aria-label="Next turn" title="Next turn">▶</button><button type="button" class="lv on" title="Follow the conversation as it goes">Live</button><div class="at"></div></div><div class="sc"></div>';
  document.body.appendChild(panel); const sc = panel.querySelector(".sc");
  // THE CURSOR: null follows the conversation (live); a number holds the view at the moment that many messages had been answered. Nothing is stored here: each position is asked of the chat's record (GET /api/discourse?at=n).
  const bar = panel.querySelector(".scrub"), rng = bar.querySelector("input"), at = bar.querySelector(".at"), lv = bar.querySelector(".lv"); let cursor = null;
  const go = (n) => { cursor = n; load(); };
  rng.addEventListener("input", () => go(Number(rng.value)));
  bar.querySelector(".pv").addEventListener("click", () => go(Math.max(0, Number(rng.value) - 1)));
  bar.querySelector(".nx").addEventListener("click", () => go(Math.min(Number(rng.max), Number(rng.value) + 1)));
  lv.addEventListener("click", () => { cursor = null; load(); });
  const set = (on) => { panel.classList.toggle("open", on); document.body.classList.toggle("dsc-open", on); try { sessionStorage.setItem("dsc", on ? "1" : "0"); } catch { /* no storage: the panel just starts closed */ } if (on) load(); };
  btn.addEventListener("click", () => set(!panel.classList.contains("open"))); panel.querySelector(".x").addEventListener("click", () => set(false));

  const chip = (c) => `<span class="st ${c.ok === null ? "NA" : c.ok ? "PASS" : c.severity === "warn" ? "WARN" : "FAIL"}">${c.ok === null ? "N/A" : c.ok ? "PASS" : c.severity === "warn" ? "WARN" : "FAIL"}</span>`;
  let cur = null;
  const turnCard = (t) => {
    const bad = t.flags.some((f) => f.severity === "fail");
    return `<div class="tn ${bad ? "bad" : ""}${cur === t.n ? " cur" : ""}" id="dsc-t${t.n}"><div class="h">${t.n}. <span>you:</span> ${esc(t.message)}${t.flags.map((f) => `<span class="fl ${f.severity}">${f.id}</span>`).join("")}</div>
      <div class="ln"><span class="k">taken as</span>${esc(t.taken.label)}${t.taken.open ? ` <span class="m">(or ${esc(t.taken.alternatives.join(" / "))}: still open)</span>` : ""}${t.taken.marks.length ? ` <span class="m">· on ${esc(t.taken.marks.join("; "))}</span>` : ""}${t.taken.aboutChat ? ' <span class="m">· its subject is “you”</span>' : ""}</div>
      ${t.did.length ? `<div class="ln"><span class="k">did</span>${t.did.map(esc).join('<br><span class="k"></span>')}</div>` : ""}
      <div class="ln"><span class="k">changed</span>${t.changed.length ? esc(t.changed.join(" · ")) : '<span class="m">nothing in what it holds</span>'}</div>
      <div class="ln"><span class="k">replied</span>${esc(t.replied.text)} <span class="m">(${esc(t.replied.type ?? "?")}${t.replied.gap ? `, gap: ${esc(t.replied.gap)}` : ""}${t.replied.from ? `, from ${esc(t.replied.from)}` : ""})</span></div>
      ${t.claims.map((c) => `<div class="cl"><i>${esc(c.standing)}</i> ${esc(c.label)}${c.basis ? ` <span class="m">— ${esc(c.basis)}</span>` : ""}</div>`).join("")}</div>`;
  };
  const aboutBlock = (a) => !a ? "" : `<h4>What I think we are talking about${cursor === null ? "" : " then"}</h4><div class="grid"><div><small>who or what</small>${a.focus.length ? a.focus.map((f) => `${esc(f.name)} <span class="m">${f.score}</span>`).join("<br>") : "nobody stands clear"}</div><div><small>last talked about</small>${a.scope.length ? a.scope.map(esc).join(", ") : "none"}</div><div><small>you have told me / I took back</small>${a.standing.told} / ${a.standing.withdrawn}</div><div><small>I am waiting to answer</small>${a.open.length ? a.open.map((o) => `“${esc(o.asked)}”`).join("<br>") : "none"}</div></div>`;
  // WHAT IT BELIEVES, in plain terms (d.beliefs, Beliefs@1): the sentences it holds and who said each, the beings it knows, what it is unsure of; each line is a field of the record
  const beliefBlock = (b) => {
    if (!b) return "";
    const then = cursor === null ? "" : " then";
    const hold = (h) => `<div class="bl${h.status === "taken back" ? " gone" : ""}"><div class="t">${esc(h.text)}</div><div class="m">${h.from === "you" ? "you told me" : `${esc(h.from)} said so (I have not checked it)`}${h.turn != null ? ` · message ${h.turn}` : ""}${h.status === "taken back" ? ` · <b>taken back</b> at message ${h.takenBackAt}` : ""}</div></div>`;
    const unsure = (u) => `<div class="bl"><div class="t">${esc(u.what)}</div><div class="m">${esc(u.why)} · message ${u.turn}</div></div>`;
    return `<h4>What I believe${then}</h4>${b.holds.length ? b.holds.map(hold).join("") : '<div class="m">Nothing yet: nothing told to me, nothing looked up.</div>'}
      <h4>Who and what I know about${then}</h4>${b.beings.length ? `<div>${b.beings.map((x) => `<span class="chip">${esc(x.name)}</span>`).join("")}</div>` : '<div class="m">no one yet</div>'}
      <h4>What I am unsure of${then}</h4>${b.unsure.length ? b.unsure.map(unsure).join("") : '<div class="m">nothing is open</div>'}
      <h4>Where my answers have come from${then}</h4>${(b.draws ?? []).length ? b.draws.map((x) => `<div class="ln"><span class="k">message ${x.turn}</span>${esc(x.source ?? "a source")} · ${x.register === "own" ? "your own sources" : "the world"}${(x.names ?? []).length ? ` · about ${esc(x.names.join(", "))}` : ""}</div>`).join("") + (b.leans ? `<div class="m">So for the next question I ask ${b.leans.register === "own" ? "your own sources" : "the world"} first.</div>` : "") + (b.choices ?? []).map((c) => `<div class="ln"><span class="k">message ${c.n}</span>you chose ${c.register === "own" ? "your own sources" : "the world"} for ${esc((c.names ?? []).join(", "))}</div>`).join("") : '<div class="m">nothing sourced yet: I ask your own sources first</div>'}`;
  };
  // A MODEL'S GUESS (d.thinks, Thoughts@1): the kind of message it expects next, never more than "possible", and how its settled guesses have gone beside what chance and the plain baseline give
  const thinkBlock = (t) => {
    if (!t) return "";
    const then = cursor === null ? "" : " then", c = t.calibration, pct = (x) => `${Math.round(x * 100)}%`;
    const guess = t.expects ? `<div class="bl"><div class="t">${esc(t.expects.gloss)}</div><div class="m">a ${esc(t.expects.kind)} · ${t.expects.mechanical ? "because I just asked you something" : `a guess by ${esc(t.expects.by ?? "a small model")}, not something I know`}</div></div>` : '<div class="m">no guess yet</div>';
    const src = (c.bySource ?? []).length > 1 ? `<div class="m">${c.bySource.map((x) => `${esc(x.by ?? "unknown")}: ${x.hits} of ${x.n}`).join(" · ")}</div>` : "";
    const score = c.n ? `${src}<div class="m">${c.hits} of ${c.n} right (${pct(c.rate)}) · always guessing “${esc(c.baseline.kind)}” would be right ${pct(c.baseline.rate)} · ${c.beatsNull ? "better than shuffled guesses" : "no better than shuffled guesses yet"}</div>` : "";
    const rec = t.record.length ? t.record.map((p) => `<div class="ln"><span class="k">after ${p.turn}</span>I expected ${esc(p.expected)}; you sent ${esc(p.got)} ${p.hit ? "✓" : "✗"}</div>`).join("") : '<div class="m">none settled yet</div>';
    return `<h4>What I expect you to say next${then}</h4>${guess}<h4>How my guesses have gone${then}</h4>${score}${rec}`;
  };
  const render = (d) => {
    cur = d.cursor ?? null;
    bar.hidden = !(d.turns_total > 0); rng.max = d.turns_total; rng.value = d.cursor; lv.classList.toggle("on", cursor === null);
    const last = d.turns[d.turns.length - 1];
    at.textContent = !d.cursor ? `Before anything was said · ${d.turns_total} message${d.turns_total === 1 ? "" : "s"} in all` : `${cursor === null ? "Live: " : ""}after message ${d.cursor} of ${d.turns_total}: “${(last?.message ?? "").slice(0, 90)}”`;
    if (!d.turns.length && d.turns_total > 0) { sc.innerHTML = `<p class="lede">Nothing had been said yet.</p>${aboutBlock(d.about)}`; return; }
    if (!d.turns.length) { sc.innerHTML = '<div class="empty">Nothing to read yet. Say something and this shows what the chat thinks is going on.</div>'; return; }
    const a = d.account, fails = d.checks.filter((c) => c.ok === false && c.severity === "fail").length, S = d.stocks;
    sc.innerHTML = `${aboutBlock(d.about)}
      ${beliefBlock(d.beliefs)}
      ${thinkBlock(d.thinks)}
      <h4>The message at the cursor</h4>${turnCard(last)}
      <details class="sec"><summary>How I read each message</summary><h4>Flows: each message, what it was taken as, what was done, what changed</h4>${d.turns.map(turnCard).join("")}</details>
      <details class="sec"><summary>Self-checks: is my own account of this conversation consistent? <span class="m">${fails ? `${fails} failing` : "all passing"}</span></summary><p class="lede">What the chat thinks is going on, read off its own record. Every line is a field of one ledger entry per message you typed; nothing here is generated.</p>
      <div class="sum"><b>${a.accounted} of ${a.turns}</b> messages accounted for${a.unaccounted.length ? `; not accounted: ${a.unaccounted.map((n) => `<a href="#dsc-t${n}" data-t="${n}">${n}</a>`).join(", ")}` : ""}</div><h4>Fit: the theory against its own record</h4>
      ${d.checks.map((c) => `<div class="ck">${chip(c)}<span class="r"><b>${esc(c.id)}</b> ${esc(c.rule)}</span>${c.evidence.length ? `<ul>${c.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}</div>`).join("")}</details>
      <details class="sec"><summary>What I got wrong or could not do</summary><h4>Feedback: you pushing back on an answer</h4>${d.loops.length ? d.loops.map((l) => `<div class="ln"><span class="k">turn ${l.turn}</span>“${esc(l.said)}” → ${l.revised ? "something was revised" : "<b>nothing was revised</b>"}${l.changed.length ? ` <span class="m">(${esc(l.changed.join(" · "))})</span>` : ""}</div>`).join("") : '<div class="m">none yet</div>'}<h4>Boundary: what it could not read or place</h4>${d.boundary.length ? d.boundary.map((b) => `<div class="ln"><span class="k">turn ${b.turn}</span>“${esc(b.said)}” <span class="m">(${esc(b.could_not)})</span></div>`).join("") : '<div class="m">none yet</div>'}</details>
      <details class="sec"><summary>What I have learned from how conversations go</summary><h4>REC: what it has recorded and learned</h4><div class="m">${esc(d.learned.note)}</div>${d.learned.rows.length ? d.learned.rows.map((r) => `<div class="ln"><span class="k">${esc(r.reading)}</span>${esc(r.signature)} <span class="m">· ${r.accepted} went on, ${r.rejected} pushed back · standing ${r.score}</span></div>`).join("") : '<div class="m">nothing judged yet in this thread or in the log</div>'}<h4>Rules it has made</h4>${d.learned.rules.length ? d.learned.rules.map((r) => `<div class="ln"><span class="k">${esc(r.reading)}</span>first for ${esc(r.sig)} <span class="m">· beats its null (p ${r.p}) over ${r.judged} judgments</span></div>`).join("") : '<div class="m">none: the record does not yet beat its shuffled null</div>'}<h4>Rules about rules (after Wilson's ants)</h4>${d.learned.laws.map((m) => `<div class="ck"><b>${esc(m.id)} ${esc(m.name)}</b> ${esc(m.law)}<ul><li>why: ${esc(m.why)}</li><li>now: ${esc(m.now)}</li></ul></div>`).join("")}</details>
      <details class="sec"><summary>The counts, the theory in its own terms, and the raw record</summary><h4>Stocks: what it holds ${cursor === null ? "now" : "then"}</h4>
      <div class="grid"><div><small>sentences held</small>${S.held.sentences}</div><div><small>beings known</small>${S.held.beings}</div><div><small>focus</small>${esc(S.focus ?? "none")}</div><div><small>waiting on you</small>${esc(S.waiting_on_you ?? "nothing")}</div><div><small>open gap</small>${esc(S.open_gap ?? "none")}</div><div><small>settled by you</small>${S.held.settled_by_you} · set aside ${S.held.set_aside}</div><div><small>claims from a giver</small>${S.claims.given_by_a_giver}</div><div><small>language</small>${esc(S.language ?? "?")}</div></div><h4>The theory, in its own terms</h4><div class="m">${d.theory.parts.map(esc).join("<br>")}</div><h4>Raw</h4><details><summary>${esc(d.schema)} · as of turn ${d.as_of_turn} · ${esc(d.thread ?? "")}</summary><pre>${esc(JSON.stringify(d, null, 1))}</pre></details></details>`;
    for (const x of sc.querySelectorAll("a[data-t]")) x.addEventListener("click", (e) => { e.preventDefault(); document.getElementById(`dsc-t${x.dataset.t}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); });
    const n = btn.querySelector(".n"); n.className = "n" + (fails ? "" : " ok"); n.textContent = fails ? String(fails) : "✓";
  };
  let busy = false, again = false;
  async function load() { if (busy) { again = true; return; } busy = true; try { const r = await fetch(cursor === null ? "/api/discourse" : `/api/discourse?at=${cursor}`); if (r.ok) render(await r.json()); } catch { /* the chat is busy or gone: the panel keeps what it showed */ } busy = false; if (again) { again = false; load(); } }
  let timer = null; const soon = () => { clearTimeout(timer); timer = setTimeout(load, 500); };
  const thread = document.getElementById("thread"); if (thread) new MutationObserver(soon).observe(thread, { childList: true, subtree: true });
  try { if (sessionStorage.getItem("dsc") === "1") set(true); else load(); } catch { load(); }
})();
