import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ask, compose, retrieve, foldEntry, chatEntry, msgEntry, descendants, tree, windowed, WINDOW, listHtml, chatHtml } from '../index.mjs';

const view = {
  docs: [
    { id: 'd1', title: 'the name of my pet', kind: 'note', paras: ['Harold'] },
    { id: 'd2', title: 'Trip to Lisbon', kind: 'doc', paras: ['Flights are booked for May.', 'The hotel costs 120 euros a night.'] },
  ],
  tables: [{ id: 't1', name: 'Contracts', fields: ['Supplier', 'Amount'], rows: [['Acme', '100'], ['Beta', '250']] }],
  files: [],
};
test('a note whose title is the question answers with its content, and cites it', async () => {
  const r = await ask({ q: "what's the name of my pet?", view });
  assert.match(r.answer, /Harold/);
  assert.ok(!/^doc:/.test(r.answer));
  assert.deepEqual(r.cites.slice(0, 1), ['doc:d1']);
  assert.equal(r.checks[0].standing, 'supported');
});
test('a paragraph question answers with that paragraph, not the title', async () => {
  const r = await ask({ q: 'how much does the hotel cost per night in Lisbon', view });
  assert.match(r.answer, /120 euros/); assert.match(r.answer, /\[doc:d2\]/);
});
test('worded another way, the same note answers', async () => {
  for (const q of ['pet name?', 'Tell me my pet\'s name', 'whats my pets name']) assert.match((await ask({ q, view })).answer, /Harold/, q);
});
test('an attached item leads whatever its words', () => { const v = { ...view, extra: [{ addr: 'file:h1', kind: 'file', title: 'x.csv', text: 'cols: a, b', pin: true }] }; assert.equal(retrieve('pet name', v)[0].addr, 'file:h1'); });
test('tables are read as rows', () => { assert.match(compose('contracts', retrieve('contracts amount', view)).answer, /Acme/); });
test('nothing relevant says so, and cites nothing', async () => { const r = await ask({ q: 'zebra migration', view }); assert.deepEqual(r.cites, []); assert.match(r.answer, /Nothing/); });
test('a deleted note is not in the view, so it is not in the answer', async () => {
  const r = await ask({ q: 'name of my pet', view: { ...view, docs: view.docs.slice(1) } });
  assert.ok(!/Harold/.test(r.answer));
});
test('the reply streams in pieces and a model, when given, gets only the passages', async () => {
  const chunks = []; await ask({ q: 'name of my pet', view, onToken: (t) => chunks.push(t) });
  assert.ok(chunks.length >= 1 && /Harold/.test(chunks.join('')));
  let seen; const r = await ask({ q: 'name of my pet', view, model: async (p, on) => { seen = p; on('Harold [doc:d1]'); return 'Harold [doc:d1]'; } });
  assert.equal(r.source, 'model'); assert.match(seen.user, /Harold/); assert.ok(!/Lisbon/.test(seen.user));
});
test('a model that fails leaves the composed reply', async () => {
  const r = await ask({ q: 'name of my pet', view, model: async () => { throw new Error('down'); } });
  assert.equal(r.source, 'fold'); assert.match(r.answer, /Harold/);
});
test('chats fold from entries: messages in order, rename and move, history intact', () => {
  const S = {}; const log = [chatEntry({ id: 'c1', title: 'pets' }), msgEntry('c1', 'm1', { role: 'user', text: 'hi' }), msgEntry('c1', 'm2', { role: 'sys', text: 'Harold', cites: ['doc:d1'] }), { op: 'chat=', body: { id: 'c1', title: 'My pet' } }];
  log.forEach((e, i) => foldEntry(S, { ...e, id: 'e' + i, ts: i }));
  assert.equal(S.chats[0].title, 'My pet'); assert.deepEqual(S.chats[0].msgs.map((m) => m.text), ['hi', 'Harold']); assert.deepEqual(S.chats[0].msgs[1].cites, ['doc:d1']);
});
test('threads nest under their parent and go with it', () => {
  const chats = [{ id: 'a' }, { id: 'b', parentId: 'a' }, { id: 'c', parentId: 'b' }, { id: 'x', projectId: 'p' }];
  assert.deepEqual([...descendants(chats, 'a')].sort(), ['a', 'b', 'c']);
  const t = tree(chats, [{ id: 'p', name: 'P' }], {}); assert.equal(t.loose[0].kids[0].kids[0].chat.id, 'c'); assert.equal(t.projects[0].chats[0].chat.id, 'x');
});
test('a long chat paints only its tail until asked', () => {
  const msgs = Array.from({ length: WINDOW + 30 }, (_, i) => ({ i }));
  assert.equal(windowed(msgs).shown.length, WINDOW); assert.equal(windowed(msgs).hidden, 30); assert.equal(windowed(msgs, true).hidden, 0);
});
const h = { esc: (s) => String(s), md: (s) => String(s), ic: (n) => '<i ' + n + '>' };
test('markup carries the page\'s own classes', () => {
  const html = chatHtml({ chat: { msgs: [{ role: 'user', text: 'q' }, { role: 'sys', text: 'Harold', checks: [{ s: 'x', standing: 'supported' }] }] }, h });
  assert.match(html, /class="cchat"/); assert.match(html, /class="composer"/); assert.match(html, /id="cq"/);
  assert.match(listHtml({ chats: [{ id: 'c1', title: 'pets' }], projects: [], collapsed: {}, activeId: 'c1', projectDocs: () => [], h }), /citem on/);
});
