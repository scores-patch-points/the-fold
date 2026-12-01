// native/chat/discourse-panel.js — THE PANEL: the chat's theory of the discourse, read off its own record (discourse.mjs, GET /api/discourse).
// A side panel on the chat page. It adds one button to the header, shows the system view (stocks, flows, feedback, boundary) and the checks of the theory against its own ledger, with the turns that decide each.
// Nothing here is generated: every line is a field of the Discourse@1 object, which is built from one ledger entry per message the user typed. Plain words; no byte addresses.
(() => {
  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }, esc = (s) => { let o = ""; for (const c of String(s ?? "")) o += ENT[c] ?? c; return o; };
  const css = `
  #dsc-b { position:relative; } #dsc-b .n { display:inline-block; min-width:16px; padding:0 5px; margin-left:6px; border-radius:9px; font-size:11px; line-height:16px; text-align:center; background:#b91c1c; color:#fff; }
  #dsc-b .n.ok { background:#15803d; } #dsc-b .n.none { display:none; }
  #dsc { position:fixed; top:0; right:0; bottom:0; width:460px; max-width:100vw; z-index:20; display:none; flex-direction:column; background:var(--panel); border-left:1px solid var(--line); box-shadow:-6px 0 24px rgba(0,0,0,.12); font-size:13.5px; line-height:1.5; }
  #dsc.open { display:flex; } body.dsc-open { padding-right:460px; } @media (max-width: 1000px) { body.dsc-open { padding-right:0; padding-bottom:52vh; } #dsc { top:auto; left:0; right:0; width:100vw; height:52vh; border-left:0; border-top:1px solid var(--line); box-shadow:0 -6px 24px rgba(0,0,0,.12); } }   /* a narrow window: a sheet under the chat, so the message box stays in reach */
  #dsc header { padding:10px 14px; border-bottom:1px solid var(--line); background:var(--panel); } #dsc header .title { font-size:14px; } #dsc .x { margin-left:auto; border:0; background:transparent; color:var(--muted); font-size:18px; cursor:pointer; }
  #dsc .sc { flex:1; overflow:auto; padding:6px 14px 40px; } #dsc h4 { margin:18px 0 6px; font-size:11.5px; letter-spacing:.05em; text-transform:uppercase; color:var(--muted); font-weight:600; }
  #dsc a { color:var(--accent); } #dsc .lede { color:var(--muted); margin:8px 0 0; font-size:12.5px; } #dsc .sum { font-size:15px; margin:10px 0 2px; } #dsc .sum b { color:var(--accent); }
  #dsc .ck { border:1px solid var(--line); border-radius:8px; padding:7px 10px; margin:6px 0; background:var(--bg); } #dsc .ck .r { margin-left:6px; } #dsc .ck ul { margin:4px 0 0 16px; padding:0; color:var(--muted); } #dsc .ck li { margin:2px 0; }
  #dsc .st { display:inline-block; font:600 10.5px ui-monospace, Menlo, monospace; padding:1px 6px; border-radius:5px; color:#fff; } .st.FAIL { background:#b91c1c; } .st.WARN { background:#a16207; } .st.PASS { background:#15803d; } .st.NA { background:#6b7280; }
  #dsc .tn { border-left:2px solid var(--line); padding:2px 0 2px 10px; margin:12px 0; } #dsc .tn.bad { border-left-color:#b91c1c; } #dsc .tn .h { font-weight:600; } #dsc .tn .h span { color:var(--muted); font-weight:400; }
  #dsc .ln { margin:3px 0; } #dsc .ln .k { display:inline-block; min-width:68px; color:var(--muted); font-size:11.5px; text-transform:uppercase; letter-spacing:.03em; } #dsc .m { color:var(--muted); }
  #dsc .fl { display:inline-block; font:600 10.5px ui-monospace, Menlo, monospace; padding:0 5px; border-radius:5px; border:1px solid #b91c1c; color:#b91c1c; margin-left:4px; } #dsc .fl.warn { border-color:#a16207; color:#a16207; }
  #dsc .cl { margin:2px 0 2px 68px; font-size:12.5px; } #dsc .cl i { font-style:normal; font:600 10.5px ui-monospace, Menlo, monospace; color:var(--accent); }
  #dsc .grid { display:grid; grid-template-columns:1fr 1fr; gap:4px 12px; } #dsc .grid div { border:1px solid var(--line); border-radius:8px; padding:5px 9px; background:var(--bg); } #dsc .grid small { display:block; color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:.03em; }
  #dsc pre { white-space:pre-wrap; word-break:break-word; font:11.5px/1.5 ui-monospace, Menlo, monospace; color:var(--muted); background:var(--bg); padding:8px; border-radius:8px; max-height:260px; overflow:auto; }
  #dsc details > summary { cursor:pointer; color:var(--muted); } #dsc .empty { color:var(--muted); padding:30px 0; text-align:center; }`;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  const btn = document.createElement("button"); btn.id = "dsc-b"; btn.type = "button"; btn.title = "The chat's theory of the discourse: what it thinks is going on, and where that fails its own checks"; btn.innerHTML = 'Discourse<span class="n none"></span>';
  const hdr = document.querySelector("header"), nw = document.getElementById("nw"); hdr.insertBefore(btn, nw);
  const panel = document.createElement("aside"); panel.id = "dsc"; panel.setAttribute("aria-label", "Theory of the discourse");
  panel.innerHTML = '<header><span class="title">Theory of the discourse</span><button class="x" type="button" aria-label="Close">×</button></header><div class="sc"></div>';
  document.body.appendChild(panel); const sc = panel.querySelector(".sc");
  const set = (on) => { panel.classList.toggle("open", on); document.body.classList.toggle("dsc-open", on); try { sessionStorage.setItem("dsc", on ? "1" : "0"); } catch { /* no storage: the panel just starts closed */ } if (on) load(); };
  btn.addEventListener("click", () => set(!panel.classList.contains("open"))); panel.querySelector(".x").addEventListener("click", () => set(false));

  const chip = (c) => `<span class="st ${c.ok === null ? "NA" : c.ok ? "PASS" : c.severity === "warn" ? "WARN" : "FAIL"}">${c.ok === null ? "N/A" : c.ok ? "PASS" : c.severity === "warn" ? "WARN" : "FAIL"}</span>`;
  const turnCard = (t) => {
    const bad = t.flags.some((f) => f.severity === "fail");
    return `<div class="tn ${bad ? "bad" : ""}" id="dsc-t${t.n}"><div class="h">${t.n}. <span>you:</span> ${esc(t.message)}${t.flags.map((f) => `<span class="fl ${f.severity}">${f.id}</span>`).join("")}</div>
      <div class="ln"><span class="k">taken as</span>${esc(t.taken.label)}${t.taken.open ? ` <span class="m">(or ${esc(t.taken.alternatives.join(" / "))}: still open)</span>` : ""}${t.taken.marks.length ? ` <span class="m">· on ${esc(t.taken.marks.join("; "))}</span>` : ""}${t.taken.aboutChat ? ' <span class="m">· its subject is “you”</span>' : ""}</div>
      ${t.did.length ? `<div class="ln"><span class="k">did</span>${t.did.map(esc).join('<br><span class="k"></span>')}</div>` : ""}
      <div class="ln"><span class="k">changed</span>${t.changed.length ? esc(t.changed.join(" · ")) : '<span class="m">nothing in what it holds</span>'}</div>
      <div class="ln"><span class="k">replied</span>${esc(t.replied.text)} <span class="m">(${esc(t.replied.type ?? "?")}${t.replied.gap ? `, gap: ${esc(t.replied.gap)}` : ""}${t.replied.from ? `, from ${esc(t.replied.from)}` : ""})</span></div>
      ${t.claims.map((c) => `<div class="cl"><i>${esc(c.standing)}</i> ${esc(c.label)}${c.basis ? ` <span class="m">— ${esc(c.basis)}</span>` : ""}</div>`).join("")}</div>`;
  };
  const render = (d) => {
    if (!d.turns.length) { sc.innerHTML = '<div class="empty">Nothing to read yet. Say something and this shows what the chat thinks is going on.</div>'; return; }
    const a = d.account, fails = d.checks.filter((c) => c.ok === false && c.severity === "fail").length, S = d.stocks;
    sc.innerHTML = `<p class="lede">What the chat thinks is going on, read off its own record. Every line is a field of one ledger entry per message you typed; nothing here is generated.</p>
      <div class="sum"><b>${a.accounted} of ${a.turns}</b> messages accounted for${a.unaccounted.length ? `; not accounted: ${a.unaccounted.map((n) => `<a href="#dsc-t${n}" data-t="${n}">${n}</a>`).join(", ")}` : ""}</div>
      <h4>Fit: the theory against its own record</h4>
      ${d.checks.map((c) => `<div class="ck">${chip(c)}<span class="r"><b>${esc(c.id)}</b> ${esc(c.rule)}</span>${c.evidence.length ? `<ul>${c.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}</div>`).join("")}
      <h4>Flows: each message, what it was taken as, what was done, what changed</h4>${d.turns.map(turnCard).join("")}
      <h4>Stocks: what it holds now</h4>
      <div class="grid"><div><small>sentences held</small>${S.held.sentences}</div><div><small>beings known</small>${S.held.beings}</div><div><small>focus</small>${esc(S.focus ?? "none")}</div><div><small>waiting on you</small>${esc(S.waiting_on_you ?? "nothing")}</div><div><small>open gap</small>${esc(S.open_gap ?? "none")}</div><div><small>settled by you</small>${S.held.settled_by_you} · set aside ${S.held.set_aside}</div><div><small>claims from a giver</small>${S.claims.given_by_a_giver}</div><div><small>language</small>${esc(S.language ?? "?")}</div></div>
      <h4>Feedback: you pushing back on an answer</h4>${d.loops.length ? d.loops.map((l) => `<div class="ln"><span class="k">turn ${l.turn}</span>“${esc(l.said)}” → ${l.revised ? "something was revised" : "<b>nothing was revised</b>"}${l.changed.length ? ` <span class="m">(${esc(l.changed.join(" · "))})</span>` : ""}</div>`).join("") : '<div class="m">none yet</div>'}
      <h4>Boundary: what it could not read or place</h4>${d.boundary.length ? d.boundary.map((b) => `<div class="ln"><span class="k">turn ${b.turn}</span>“${esc(b.said)}” <span class="m">(${esc(b.could_not)})</span></div>`).join("") : '<div class="m">none yet</div>'}
      <h4>REC: what it has recorded and learned</h4><div class="m">${esc(d.learned.note)}</div>${d.learned.rows.length ? d.learned.rows.map((r) => `<div class="ln"><span class="k">${esc(r.reading)}</span>${esc(r.signature)} <span class="m">· ${r.accepted} went on, ${r.rejected} pushed back · standing ${r.score}</span></div>`).join("") : '<div class="m">nothing judged yet in this thread or in the log</div>'}
      <h4>Rules it has made</h4>${d.learned.rules.length ? d.learned.rules.map((r) => `<div class="ln"><span class="k">${esc(r.reading)}</span>first for ${esc(r.sig)} <span class="m">· beats its null (p ${r.p}) over ${r.judged} judgments</span></div>`).join("") : '<div class="m">none: the record does not yet beat its shuffled null</div>'}
      <h4>Rules about rules (after Wilson's ants)</h4>${d.learned.laws.map((m) => `<div class="ck"><b>${esc(m.id)} ${esc(m.name)}</b> ${esc(m.law)}<ul><li>why: ${esc(m.why)}</li><li>now: ${esc(m.now)}</li></ul></div>`).join("")}
      <h4>The theory, in its own terms</h4><div class="m">${d.theory.parts.map(esc).join("<br>")}</div>
      <h4>Raw</h4><details><summary>${esc(d.schema)} · as of turn ${d.as_of_turn} · ${esc(d.thread ?? "")}</summary><pre>${esc(JSON.stringify(d, null, 1))}</pre></details>`;
    for (const x of sc.querySelectorAll("a[data-t]")) x.addEventListener("click", (e) => { e.preventDefault(); document.getElementById(`dsc-t${x.dataset.t}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); });
    const n = btn.querySelector(".n"); n.className = "n" + (fails ? "" : " ok"); n.textContent = fails ? String(fails) : "✓";
  };
  let busy = false, again = false;
  async function load() { if (busy) { again = true; return; } busy = true; try { const r = await fetch("/api/discourse"); if (r.ok) render(await r.json()); } catch { /* the chat is busy or gone: the panel keeps what it showed */ } busy = false; if (again) { again = false; load(); } }
  let timer = null; const soon = () => { clearTimeout(timer); timer = setTimeout(load, 500); };
  const thread = document.getElementById("thread"); if (thread) new MutationObserver(soon).observe(thread, { childList: true, subtree: true });
  try { if (sessionStorage.getItem("dsc") === "1") set(true); else load(); } catch { load(); }
})();
