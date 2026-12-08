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
  assert.match(r.reworded.text, /Harold/); assert.equal(r.reworded.standing, 'not verified'); assert.match(seen.user, /Harold/); assert.ok(!/Lisbon/.test(seen.user));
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

// ---- a large space: the index ----
import { makeIndex, makeIndexAsync, messageHtml, accountFor, allowed, speechPrompt } from '../index.mjs';
const filler = (n, w) => Array.from({ length: n }, (_, i) => `line ${i} of the ${w} report covers the usual items and the usual dates`).join('\n');
const big = () => ({ docs: [], tables: [], extra: [], files: [
  { hash: 'a1', name: 'budget.txt', text: filler(900, 'budget') + '\nThe harbour dredging contract went to Tidewater Marine for 4.2 million.\n' + filler(900, 'budget') },
  { hash: 'a2', name: 'minutes.txt', text: filler(900, 'minutes') + '\nCouncil approved the zoning variance for Pelham Street.\n' },
  { hash: 'a3', name: 'notes.txt', text: filler(50, 'notes') },
] });

test('a fact deep in a long file is found, which the old first-400-lines cap could not', () => {
  const h = retrieve('who got the harbour dredging contract', big());
  assert.equal(h[0].addr, 'file:a1'); assert.match(compose('x', h).answer, /Tidewater/);
});
test('a rare word outweighs common ones', () => { assert.equal(retrieve('zoning variance Pelham', big())[0].addr, 'file:a2'); });
test('an index is built once and reused, and answers the same when built in slices', async () => {
  const v = big(), ix = makeIndex(v), ax = await makeIndexAsync(v, { slice: 0 });
  assert.equal(ax.size, ix.size);
  assert.deepEqual(retrieve('tidewater contract', v, { index: ax }).map((x) => x.addr), retrieve('tidewater contract', v, { index: ix }).map((x) => x.addr));
});
test('building in slices can be abandoned', async () => {
  const c = new AbortController(); c.abort(); assert.equal(await makeIndexAsync(big(), { signal: c.signal }), null);
});
test('asking with a kept index uses it', async () => {
  const v = big(), index = makeIndex(v), r = await ask({ q: 'harbour dredging contract', view: v, index });
  assert.deepEqual(r.cites.slice(0, 1), ['file:a1']); assert.match(r.answer, /Tidewater/);
});

// ---- where each statement comes from ----
test('a reply carries its sources: name, place in the file, and the passage itself', async () => {
  const r = await ask({ q: 'harbour dredging contract', view: big() });
  assert.equal(r.sources[0].addr, 'file:a1'); assert.equal(r.sources[0].title, 'budget.txt');
  assert.match(r.sources[0].text, /Tidewater/); assert.ok(r.sources[0].of > 1 && r.sources[0].at >= 1);
});
test('each statement is matched to the passage it shares words with; one that matches none is marked', async () => {
  const { trace } = await import('../index.mjs');
  const hits = retrieve('harbour dredging contract', big()), t = trace('The harbour dredging contract went to Tidewater Marine.\nUnicorns govern the weather over Atlantis.', hits, ['file:a1']);
  assert.equal(t.statements[0].src, 1); assert.equal(t.statements[1].src, 0);
});
test('sources render with their passage and a way to open them', async () => {
  const r = await ask({ q: 'harbour dredging contract', view: big() });
  const html = messageHtml({ role: 'sys', text: r.answer, sources: r.sources, statements: r.statements }, { esc: (s) => String(s), md: (s) => s, ic: () => '' });
  assert.match(html, /where this comes from/); assert.match(html, /goSrc\('file:a1'\)/); assert.match(html, /Tidewater/);
});

test('where a reply came from is kept with the reply, so it is there after a reload', async () => {
  const r = await ask({ q: 'harbour dredging contract', view: big() });
  const S = { chats: [] }; foldEntry(S, { op: 'chat+', body: { id: 'c1', title: 't' } });
  const e = msgEntry('c1', 'm1', { role: 'sys', text: r.answer, sources: r.sources, statements: r.statements }); foldEntry(S, e);
  const m = S.chats[0].msgs[0]; assert.equal(m.sources[0].addr, 'file:a1'); assert.match(m.sources[0].text, /Tidewater/); assert.equal(m.statements.length, r.statements.length);
});

test('a numbered paragraph is one statement, and a bare number is not a statement', async () => {
  const { trace } = await import('../index.mjs');
  const hits = retrieve('harbour dredging contract', big()), t = trace('8. The harbour dredging contract went to Tidewater Marine.\n9.', hits, ['file:a1']);
  assert.equal(t.statements.length, 1); assert.equal(t.statements[0].src, 1);
});

// ---- the mechanical reply: whole sentences, and what was not found ----
import { reflow, sentences, extract as extractSentences } from '../index.mjs';
const wrapped = 'The harbour dredging contract was awarded to Tidewater Marine after the\nbids were opened in March and the review board met twice to compare the\nprices offered.\nA second paragraph starts here and is short.\n';
test('lines that run to the text\'s common width were wrapped by layout and join; a short line ends the paragraph', () => {
  const p = reflow(wrapped); assert.equal(p.length, 2); assert.match(p[0], /after the bids were opened/); assert.equal(p[1], 'A second paragraph starts here and is short.');
});
test('a sentence ends at a full stop before a capital, not at a number\'s own dot', () => {
  assert.deepEqual(sentences('8. The court ruled. It was final. Costs were 4.2 million.'), ['8. The court ruled.', 'It was final.', 'Costs were 4.2 million.']);
});
const fill = (n, w) => Array.from({ length: n }, (_, i) => `Item ${i} of the ${w} report covers the usual items. ${'Dates follow. '.repeat(i % 4)}`).join('\n');
const real = () => ({ docs: [], tables: [], extra: [], files: [
  { hash: 'r1', name: 'contracts.txt', text: fill(60, 'contracts') + '\nThe harbour dredging contract was awarded to Tidewater Marine in March.\nIt replaces the older arrangement with Delta Works.\n' + fill(60, 'contracts') },
  { hash: 'r2', name: 'misc.txt', text: fill(80, 'misc') },
] });
test('the reply is the sentences that answer, whole, and cites where they are', async () => {
  const r = await ask({ q: 'who was the harbour dredging contract awarded to', view: real() });
  assert.match(r.answer, /awarded to Tidewater Marine in March\./); assert.doesNotMatch(r.answer, /usual dates/);
  assert.equal(r.sources[0].addr, 'file:r1'); assert.match(r.sources[0].text, /Tidewater/);
});
test('a question the space cannot answer says what was not found, and does not present a guess as the answer', async () => {
  const r = await ask({ q: 'who approved the harbour zoning variance', view: real() });
  assert.match(r.answer, /^Not found: /); assert.match(r.answer, /approved/); assert.match(r.answer, /zoning/);
});
test('the thresholds come from the space itself, not from a number set by hand', async () => {
  const v = real(), ix = makeIndex(v); await ask({ q: 'harbour dredging contract', view: v, index: ix });
  assert.equal(typeof ix.floor, 'number'); assert.ok(ix.floor >= 0 && ix.floor <= 1);
});

// ---- layout-only header blocks, and a floor the data settles ----
import { paragraphs, PARAMS, calibrate as calibrateSpace } from '../index.mjs';
test('a run of Key: value lines is a header block; prose is not', () => {
  const p = paragraphs('From: A <a@x.test>\nTo: B <b@x.test>\nSubject: Budget concerns\n\nThe committee has not yet approved the funds for the new fiscal year and asked for more detail.\n');
  assert.deepEqual(p.map((x) => x.header), [true, true, true, false]);
});
test('body sentences answer first; the header block answers only when the body does not', async () => {
  const doc = 'Subject: Budget oversight and concerns\nTo: Council\n\nThe consolidation was approved on Tuesday but invoicing has not been amended to match the new districts.\nFunds were moved before any authorization was given.\n';
  const v = { docs: [], tables: [], extra: [], files: [{ hash: 'm1', name: 'mail.txt', text: doc }, ...Array.from({ length: 8 }, (_, i) => ({ hash: 'z' + i, name: 'z' + i + '.txt', text: 'Unrelated filler paragraph number ' + i + ' about gardens and weather.\n' }))] };
  const r = await ask({ q: 'was invoicing amended for the new districts', view: v });
  assert.doesNotMatch(r.answer, /Subject:/); assert.match(r.answer, /invoicing has not been amended/);
});
test('the floor stops being sampled when it stops moving, and every declared parameter is in one place', () => {
  const v = real(), ix = makeIndex(v), f = calibrateSpace(ix, retrieve, v);
  assert.ok(f >= 0 && f <= 1); assert.deepEqual(Object.keys(PARAMS).sort(), ['blocks', 'floorBatch', 'floorCeiling', 'floorMaxRounds', 'floorPercentile', 'sameText', 'window']);
});

// ---- several files ----
const many = () => ({ docs: [], tables: [], extra: [], files: [
  { hash: 'n1', name: 'memo.txt', text: 'The harbour dredging contract was awarded to Tidewater Marine in March.\n' + fill(30, 'memo') },
  { hash: 'n2', name: 'letter.txt', text: 'Residents object that the harbour dredging contract ignores the oyster beds.\n' + fill(30, 'letter') },
  { hash: 'n3', name: 'memo copy.txt', text: 'The harbour dredging contract was awarded to Tidewater Marine in March.\n' + fill(30, 'memo') },
  { hash: 'n4', name: 'garden.txt', text: fill(30, 'garden') },
] });
test('a question several files answer quotes each under its own name, and copies count once', async () => {
  const r = await ask({ q: 'harbour dredging contract', view: many() });
  assert.match(r.answer, /\*\*memo(\.txt| copy\.txt)\*\* \(and 1 copy\)/); assert.match(r.answer, /\*\*letter\.txt\*\*/);
  assert.match(r.answer, /oyster beds/); assert.doesNotMatch(r.answer, /garden/);
  assert.equal(r.sources.length, 2); assert.ok(r.statements.every((s) => s.src > 0));
});

// ---- speaking ----
test('with a model the reply is its words, given only the chosen excerpts, and still carries sources that are checked', async () => {
  let seen;
  const r = await ask({ q: 'harbour dredging contract', view: many(), model: async (p) => { seen = p; return 'The dredging contract went to Tidewater Marine, though residents worry about the oyster beds. a dragon also objected loudly.'; } });
  assert.match(seen.user, /Excerpts from their files/); assert.doesNotMatch(seen.user, /garden/); assert.doesNotMatch(seen.user, /\[file:/);
  assert.equal(r.source, 'fold', 'the files\' own words are the answer'); assert.match(r.reworded.text, /^The dredging contract went/);
  assert.ok(r.sources.length >= 1); assert.equal(r.reworded.standing, 'not verified');
});

const pet = () => ({ docs: [{ id: 'p', title: 'the name of my pet', kind: 'note', paras: ['Harold'] }, { id: 'l', title: 'locker code', kind: 'note', paras: ['Zanzibar-4471'] }], tables: [], files: [], extra: [] });
test('a spoken reply that invents a name or a number is not shown: the text from the files is', async () => {
  const seen = [];
  for (const [q, said, want] of [["what is the name of my pet", 'Your pet\'s name is "Fluffy".', /Harold/], ['what is the locker code', 'The locker code is 123.', /Zanzibar-4471/], ['what is the locker code', 'It is your locker code.', /Zanzibar-4471/]]) {
    const r = await ask({ q, view: pet(), model: async (p, on) => { on(said); return said; }, onToken: (x) => seen.push(x) });
    assert.equal(r.source, 'fold'); assert.match(r.answer, want); assert.match(r.checks[0].s, /not shown/);
  }
  assert.doesNotMatch(seen.join(''), /Fluffy|123/, 'the invented words never reached the screen');
});
test('a spoken reply that keeps to the files is shown', async () => {
  const r = await ask({ q: 'what is the name of my pet', view: pet(), model: async () => 'Your pet is called Harold.' });
  assert.match(r.answer, /Harold/); assert.equal(r.reworded.text, 'Your pet is called Harold.'); assert.equal(r.reworded.standing, 'not verified');
});

// ---- the account: nothing is shown that cannot be accounted for ----
test('every part of a quoted reply is stated, with its address', async () => {
  const r = await ask({ q: 'harbour dredging contract', view: many() });
  assert.equal(r.account.mode, 'tell'); assert.ok(r.account.parts.length >= 2);
  assert.ok(r.account.parts.every((p) => p.standing === 'excerpt' && p.at.startsWith('file:')), 'sentences out of a file are excerpts: ' + JSON.stringify(r.account.parts));
  assert.deepEqual(r.account.refused, []);
});
test('what is not there is a gap, naming what is missing', async () => {
  const a = (await ask({ q: 'who approved the harbour zoning variance', view: real() })).account;
  assert.equal(a.parts[0].standing, 'gap'); assert.match(a.parts[0].missing, /approved/);
  const b = (await ask({ q: 'zebra migration', view: real() })).account;
  assert.equal(b.parts[0].standing, 'gap');
});
test('a sentence the files do not hold is refused and kept in the record', () => {
  const hits = retrieve('harbour dredging contract', many()), x = 'The harbour dredging contract was awarded to Tidewater Marine in March. A dragon signed it.';
  const out = allowed(x, accountFor(x, hits));
  assert.doesNotMatch(out.answer, /dragon/); assert.deepEqual(out.refused, ['A dragon signed it.']); assert.equal(out.parts[0].standing, 'excerpt');
});
test('a lie is only told when the person asked, carries the truth underneath, and is never fed back', async () => {
  const model = async (p) => (p.system.includes('untrue') ? 'Your pet is called Mortimer.' : 'Your pet is called Harold.');
  const r = await ask({ q: 'what is the name of my pet', view: pet(), model, mode: 'lie' });
  assert.equal(r.account.parts[0].standing, 'lie'); assert.match(r.answer, /Mortimer/); assert.match(r.account.parts[0].truth[0].text, /Harold/); assert.equal(r.account.asked, 'person');
  const next = speechPrompt('and again', 'x', [{ role: 'sys', text: r.answer, account: r.account }]);
  assert.doesNotMatch(next.user, /Mortimer/);
  const told = await ask({ q: 'what is the name of my pet', view: pet(), model });
  assert.doesNotMatch(told.answer, /Mortimer/); assert.equal(told.account.mode, 'tell');
});
test('with nothing to contradict it is an invention, not a lie; without a model neither is made up', async () => {
  const r = await ask({ q: 'zebra migration routes', view: pet(), model: async () => 'Zebras migrate to Mars.', mode: 'lie' });
  assert.equal(r.account.parts[0].standing, 'invented');
  const n = await ask({ q: 'what is the name of my pet', view: pet(), mode: 'invent' });
  assert.equal(n.account.mode, 'tell'); assert.match(n.answer, /Harold/); assert.match(n.checks[0].s, /needs a speaking model/);
});
test('the record is made before the first word is shown, and is kept with the reply', async () => {
  const order = []; const r = await ask({ q: 'what is the name of my pet', view: pet(), record: async () => order.push('logged'), onToken: () => order.push('shown') });
  assert.equal(order[0], 'logged');
  const S = { chats: [] }; foldEntry(S, { op: 'chat+', body: { id: 'c', title: 't' } }); foldEntry(S, msgEntry('c', 'm', { role: 'sys', text: r.answer, account: r.account }));
  assert.equal(S.chats[0].msgs[0].account.parts[0].standing, 'stated');
});

test('when several files share only a word or two with the question, the reply says what was not found, and records the gap', async () => {
  const r = await ask({ q: 'zebra migration routes across harbour', view: many() });
  assert.match(r.answer, /^Not found: /); assert.match(r.answer, /zebra/); assert.equal(r.account.parts[0].standing, 'gap'); assert.match(r.account.parts[0].missing, /zebra/);
});

test('part of a sentence is never "stated": the rest of the sentence may say the opposite', () => {
  for (const [file, part] of [['The man who accused Davis fled.', 'Davis fled.'], ['Smith denied that he took the money.', 'He took the money.'], ['If the vote passes, the library will close.', 'The library will close.'], ['It is false that the pump was repaired.', 'The pump was repaired.']]) {
    const hits = [{ addr: 'file:x', title: 'x.txt', paras: [file] }];
    assert.equal(accountFor(part, hits)[0].standing, 'excerpt', part);
    assert.equal(accountFor(file, hits)[0].standing, 'stated', file);
    assert.equal(accountFor(file.slice(0, -1), hits)[0].standing, 'stated', 'without its final stop');
  }
});
test('a wrapped line and a stop after an abbreviation are not taken for sentence starts', () => {
  for (const [paras, part] of [[['Smith denied that', 'he took the money.'], 'He took the money.'], [['No record shows that Gov. Lee accepted the money.'], 'Lee accepted the money.']]) {
    for (const kind of ['file', 'note']) assert.notEqual(accountFor(part, [{ addr: 'x:1', title: 'x', kind, paras: kind === 'file' ? paras : [paras.join(' ')] }])[0].standing, 'stated', part + ' as ' + kind);
  }
});
test('a whole note block, a table row and a whole one-line file are stated', () => {
  assert.equal(accountFor('Zanzibar-4471', [{ addr: 'doc:l', title: 'locker code', kind: 'note', paras: ['Zanzibar-4471', 'Another block.'] }])[0].standing, 'stated');
  assert.equal(accountFor('Name = Acme | Amount = 5', [{ addr: 'tb:t', title: 't', kind: 'table', paras: ['Name = Acme | Amount = 5', 'Name = B | Amount = 6'] }])[0].standing, 'stated');
  assert.equal(accountFor('The pump was repaired.', [{ addr: 'file:f', title: 'f', kind: 'file', paras: ['The pump was repaired.'] }])[0].standing, 'stated');
});

// ---- an input that is not a question about the files ----
const chatter = () => { const v = many(); v.files.push(...Array.from({ length: 12 }, (_, i) => ({ hash: 'g' + i, name: 'g' + i + '.txt', text: 'Thanks, you can see the report. You can ask again. hi(2), ur(' + i + ') are codes.\n' + fill(8, 'g' + i) }))); return v; };
test('a lone or common word lists where it is, instead of quoting a sentence that happens to hold it', async () => {
  for (const q of ['hi', 'thanks']) {
    const r = await ask({ q, view: chatter(), model: async () => 'made up' });
    assert.match(r.answer, /^Places that hold /, q); assert.doesNotMatch(r.answer, /are codes/);
    assert.equal(r.account.parts[0].standing, 'follows'); assert.equal(r.reworded, undefined);
  }
});
test('a question that names something, or has two words that pick things out, is still answered', async () => {
  const pet = await ask({ q: 'what is the name of my pet', view: { ...chatter(), docs: [{ id: 'p', title: 'the name of my pet', kind: 'note', paras: ['Harold'] }] } });
  assert.match(pet.answer, /Harold/);
  assert.match((await ask({ q: 'harbour dredging contract', view: chatter() })).answer, /Tidewater|oyster/);
});

test('building in slices gives the same index, one large file included, and gives the thread back while it does', async () => {
  const v = { docs: [{ id: 'd', title: 'note', kind: 'note', paras: ['Harold'] }], tables: [], extra: [], files: [{ hash: 'big', name: 'big.txt', text: Array.from({ length: 9000 }, (_, i) => 'line ' + i + ' about harbour dredging and oyster beds number ' + (i * 7)).join('\n') }] };
  const whole = makeIndex(v);
  let ticks = 0; const t = setInterval(() => ticks++, 0);
  const sliced = await makeIndexAsync(v, { slice: 1 });
  clearInterval(t);
  assert.equal(sliced.size, whole.size); assert.equal(sliced.post.size, whole.post.size); assert.equal(sliced.avg, whole.avg);
  assert.deepEqual(retrieve('oyster beds', v, { index: sliced }).map((h) => [h.addr, h.best]), retrieve('oyster beds', v, { index: whole }).map((h) => [h.addr, h.best]));
  assert.ok(ticks > 0, 'other work ran while it built');
});

// ---- quoted replies as cards ----
const plain = { esc: (s) => String(s), md: (s) => 'MD:' + s, ic: () => '' };
const reply = (n, extra = {}) => ({ role: 'sys', text: 'long text', cites: Array.from({ length: n }, (_, i) => 'file:f' + i), sources: Array.from({ length: n }, (_, i) => ({ n: i + 1, addr: 'file:f' + i, title: 'File ' + i + '.pdf', at: 1, of: 3, text: 'passage' })), statements: [],
  account: { mode: 'tell', parts: Array.from({ length: n }, (_, i) => ({ text: 'words of file ' + i, standing: 'excerpt', at: 'file:f' + i })), refused: [] }, ...extra });
test('a quoted reply is a card for each file, a few open and the rest one tap away', () => {
  const html = messageHtml(reply(5), plain);
  assert.equal((html.match(/class="qcard"/g) || []).length, 5);
  assert.match(html, /<details class="qmore"><summary>2 more files<\/summary>/);
  assert.doesNotMatch(html, /MD:/, 'the long text is not repeated beside the cards');
  assert.doesNotMatch(html, /passage<\/blockquote>/);
  assert.equal((html.match(/<details/g) || []).length, 2, 'one for the other files, one for everything else');
});
test('what was not found is said above the cards, and a reply that is not quotation keeps its own words', () => {
  const gap = reply(1); gap.account.parts.unshift({ text: 'Not found: zebra', standing: 'gap', missing: 'zebra' });
  assert.match(messageHtml(gap, plain), /class="qgap">Not found: zebra/);
  assert.match(messageHtml({ role: 'sys', text: 'Mary.', account: { mode: 'tell', parts: [{ text: 'Mary.', standing: 'follows' }], refused: [] } }, plain), /MD:Mary\./);
});
