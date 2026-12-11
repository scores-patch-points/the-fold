// chat/own-local.mjs — reads a LOCAL source of the person's own (files, a SQLite file, a pharos log) in a worker thread: read-only, time-boxed, never the network (own-local-worker.mjs).
// A worker so that a large file or database never holds up the chat; a deadline so that a slow one gives what it has and says it was cut short. Nothing leaves this computer: these sources need no internet.
import { Worker } from "node:worker_threads";

// DECLARED resource bounds (what one question may cost), not judgements about what is true
const BOOT_MS = Number(process.env.FOLD_LOCAL_BOOT_MS) || 30_000;   // how long a worker may take just to start (the test runner starts hundreds of processes at once and says so in chat/test-env.mjs)
export const LIMITS = Object.freeze({ budgetMs: 5000, files: 3000, bytes: 64_000_000, fileBytes: 1_000_000, depth: 8, tables: 60, rowsPerTable: 20, pages: 8, candidates: 50, blocks: 12, blockChars: 600 });

/** localPages(source, { names, content }) -> { pages: [{ source, title, url, text, lead }], gap, scanned, partial } */
export function localPages(s, { names = [], content = [] } = {}, { limits = LIMITS, lead = 80 } = {}) {
  if (!names.length && !content.length) return Promise.resolve({ pages: [], gap: { gap: "nothing_to_look_up", why: "the question names nothing to look for" } });
  return new Promise((resolve) => {
    let done = false, timer = null;
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); clearTimeout(boot); w.terminate().catch(() => {}); resolve(r); };
    const w = new Worker(new URL("./own-local-worker.mjs", import.meta.url), { workerData: { kind: s.kind, root: s.path, names, content, L: limits },
      execArgv: [], env: { ...process.env, NODE_OPTIONS: "" } });   // a plain worker: none of this process's preloads (the test runner's, the privacy door's) are run again inside it
    // the time box starts when the worker is running (a busy machine can take seconds just to start one), and the worker keeps its own deadline inside it; a worker that never starts is given up on
    const boot = setTimeout(() => finish({ pages: [], gap: { gap: "too_slow", why: "the reader did not start in time" } }), BOOT_MS);
    const started = () => { clearTimeout(boot); clearTimeout(timer); timer = setTimeout(() => finish({ pages: [], gap: { gap: "too_slow", why: `${s.label} did not answer in ${limits.budgetMs / 1000} s` } }), limits.budgetMs + 1500); };
    w.on("message", (m) => m.started ? started() : finish(m.ok ? { pages: m.pages.map((p) => ({ source: s.label, ...p, lead })), scanned: m.scanned, partial: m.partial, ...(m.partial ? { gap: { gap: "cut_short", why: `${s.label} was only read in part: it took longer than ${limits.budgetMs / 1000} s` } } : {}) } : { pages: [], gap: { gap: m.gap, why: m.why } }));
    w.on("error", (e) => finish({ pages: [], gap: { gap: "unreadable", why: String(e?.message ?? e).slice(0, 120) } }));
  });
}
