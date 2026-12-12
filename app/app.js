(function () {
  'use strict';
  var E = window.ClaimEngine, DATA = window.ClaimCases.cases;
  var app = document.getElementById('app');
  var LABEL = { bill: 'Bill', summary: 'Discharge summary', policy: 'Policy' };
  var ORDER = ['bill', 'summary', 'policy'];
  var VERDICT = { go: 'Go', fix: 'Fix', risk: 'Risk' };
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var TEMPLATES = {
    summary: ['DISCHARGE SUMMARY', 'Hospital:', 'Patient:', 'Age:', 'Sex:', 'Date of admission: DD-Mon-YYYY', 'Date of discharge: DD-Mon-YYYY',
      'Admission type: Planned or Emergency', 'Pre-authorisation reference:', 'Diagnosis:', 'Procedure:', 'Cause of admission:',
      'Treating doctor:', 'Doctor registration no:', 'Doctor signature: Yes or No'].join('\n'),
    bill: ['FINAL BILL', 'Hospital:', 'Bill no:', 'Patient:', 'Date of admission: DD-Mon-YYYY', 'Date of discharge: DD-Mon-YYYY', 'Room category:',
      'Item | Qty | Rate | Amount', '(one line per charge, as: name | quantity | rate | amount)', 'Total billed:'].join('\n'),
    policy: ['HEALTH POLICY SCHEDULE', 'Policy name:', 'Policy number:', 'Insured:', 'Date of birth: DD-Mon-YYYY', 'Policy start date: DD-Mon-YYYY',
      'Sum insured: Rs', 'Room rent limit: Rs per day', 'Proportionate deduction: Yes or No', 'Co-payment: %',
      'Waiting period, <condition>: <n> months (one line per condition)', 'Waiting period exceptions:', 'Sub-limit, <condition>: Rs (one line per condition)',
      'Pre-authorisation:', 'Non-payable items: comma separated list'].join('\n')
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function money(n) { return E.inr(n).replace('-', '−'); }
  function fmtTime(d) {
    try { return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, still ? 0 : ms); }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function $(sel, root) { return (root || document).querySelector(sel); }

  var state = {
    view: 'queue', cur: null, log: [], who: '', ai: null, dl: null, aiBusy: false,
    cases: DATA.map(function (c) {
      return { id: c.id, meta: c, texts: clone(c.texts), original: clone(c.texts), result: null, stale: false, running: false, step: -1,
        signed: null, tab: c.needsAI ? 'summary' : 'bill', editing: false, editStart: '', sel: null, resNote: '', docNote: '', showFix: false, reveal: false };
    })
  };
  function cur() { return state.cases.filter(function (c) { return c.id === state.cur; })[0] || null; }
  function addLog(c, event, detail) { state.log.unshift({ t: new Date(), patient: c.meta.patient, event: event, detail: detail }); }
  function billTotal(c) { return E.parseDoc(c.texts.bill).items.reduce(function (a, i) { return a + i.amount; }, 0); }
  function stayText(c) {
    var f = E.parseDoc(c.texts.bill).fields, a = f['date of admission'], d = f['date of discharge'];
    if (!a || !d) return '';
    return a.value === d.value ? a.value + ', day care' : a.value + ' to ' + d.value;
  }
  function chip(v, big) {
    if (!v) return '<span class="chip c-none' + (big ? ' xl' : '') + '">Not checked</span>';
    return '<span class="chip c-' + v + (big ? ' xl' : '') + '"><i></i>' + VERDICT[v] + '</span>';
  }

  /* ---------- shell ---------- */
  function shell() {
    app.innerHTML =
      '<div class="bg"><span class="g1"></span><span class="g2"></span><span class="grid"></span></div>' +
      '<header class="top"><div class="brand"><span class="mark"><svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">' +
      '<path d="M3 7.8l3 3L12 4.4" stroke="#0A0E19" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>ClaimReady</div>' +
      '<nav class="nav" aria-label="Main"><button data-act="nav" data-v="queue">Claim queue</button>' +
      '<button data-act="nav" data-v="audit">Audit log</button><span class="navind"></span></nav>' +
      '<div class="live"><span class="dotl"></span>Prototype · synthetic patients</div></header><main id="stage"></main>';
  }
  function navSync() {
    var v = state.view === 'case' ? 'queue' : state.view, nav = $('.nav'), ind = $('.navind');
    var btns = nav.querySelectorAll('button'), on = null;
    btns.forEach(function (b) { var is = b.dataset.v === v; b.classList.toggle('on', is); if (is) on = b; });
    btns[1].textContent = 'Audit log' + (state.log.length ? ' (' + state.log.length + ')' : '');
    if (on) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = 'translateX(' + on.offsetLeft + 'px)'; }
  }

  /* ---------- queue ---------- */
  function viewQueue() {
    var checked = state.cases.filter(function (c) { return c.result && !c.stale; }), open = 0, risk = 0, billed = 0;
    state.cases.forEach(function (c) { billed += billTotal(c); });
    checked.forEach(function (c) { open += c.result.nFix; risk += c.result.atRisk; });
    function tile(k, v, i, small) {
      return '<div class="stat" style="animation-delay:' + (i * 60) + 'ms"><div class="k">' + k + '</div><div class="v' + (small ? ' sm' : '') + '"' +
        (small ? '' : ' data-count="' + v.n + '" data-pre="' + (v.pre || '') + '"') + '>' + (small ? v : (v.pre || '') + '0') + '</div></div>';
    }
    var stats = tile('Claims waiting', { n: state.cases.length }, 0) +
      tile('Total billed', { n: billed, pre: '₹' }, 1) +
      (checked.length ? tile('Things to fix', { n: open }, 2) : tile('Things to fix', 'Not checked', 2, true)) +
      (checked.length ? tile('At risk', { n: risk, pre: '₹' }, 3) : tile('At risk', 'Not checked', 3, true));

    var rows = state.cases.map(function (c, i) {
      var r = c.result && !c.stale ? c.result : null;
      return '<button class="row' + (r ? ' v-' + r.verdict : '') + '" data-act="open" data-id="' + c.id + '" style="animation-delay:' + (160 + i * 70) + 'ms">' +
        '<span class="rail"></span>' +
        '<span><span class="who">' + esc(c.meta.patient) + '</span><span class="sub">' + esc(c.meta.hospital) + '</span></span>' +
        '<span class="proc">' + esc(c.meta.procedure) + '<span class="sub">' + esc(c.meta.needsAI ? 'Discharge note is free text' : stayText(c)) + '</span></span>' +
        '<span class="n b num">' + money(billTotal(c)) + '</span>' +
        '<span>' + (c.stale ? '<span class="chip c-none">Re-check</span>' : chip(r && r.verdict)) + '</span>' +
        '<span class="n sg num">' + (r ? money(r.payable) + (r.atRisk ? ' <span class="sub">at risk</span>' : '') : '<span class="sub">Not checked</span>') + '</span>' +
        '<span class="arw">→</span></button>';
    }).join('');

    return el('<section class="view"><div class="r"><p class="eyebrow">Billing desk · live queue</p>' +
      '<h1 class="big">Discharges waiting for a claim check</h1>' +
      '<p class="lede">Open a claim, run the check, fix what it marks, then sign off. Nothing leaves the desk until a person signs.</p></div>' +
      '<div class="stats">' + stats + '</div><div class="rows">' + rows + '</div>' +
      '<p class="foot">Estimates come from the documents provided and the rules in the policy text. The insurer makes the decision. All people, hospitals, policies and amounts here are made up.</p></section>');
  }

  /* ---------- audit ---------- */
  function viewAudit() {
    var body = state.log.length
      ? '<div class="tl">' + state.log.map(function (l, i) {
          return '<div class="ev" style="animation-delay:' + (i * 60) + 'ms"><div class="when">' + esc(fmtTime(l.t)) + '</div>' +
            '<div class="what">' + esc(l.event) + ' · <span class="who2">' + esc(l.patient) + '</span></div>' +
            '<div class="dt">' + esc(l.detail) + '</div></div>';
        }).join('') + '</div>'
      : '<p class="empty">Nothing logged yet. Run a check or sign off a claim and it appears here.</p>';
    return el('<section class="view"><div class="r"><p class="eyebrow">Trail</p><h1 class="big">Audit log</h1>' +
      '<p class="lede">Every check, every edit and every sign-off, with who and when.</p></div>' + body + '</section>');
  }

  /* ---------- case ---------- */
  function viewCase(c) {
    var node = el('<section class="view"><div class="crumb r"><button class="ghost" data-act="nav" data-v="queue">← Claim queue</button></div>' +
      '<div class="chead r"><div><h1>' + esc(c.meta.patient) + '</h1><p class="meta">' + esc(c.meta.procedure) + ' · ' + esc(c.meta.hospital) + ' · ' + esc(stayText(c)) + '</p></div>' +
      '<div id="vchip">' + chip(c.result && !c.stale ? c.result.verdict : null, true) + '</div></div>' +
      '<div class="split"><aside class="docs" id="docs"></aside><section class="res" id="res"></section></div></section>');
    return node;
  }

  function marksFor(c) {
    var out = { map: {}, counts: { bill: 0, summary: 0, policy: 0 }, risk: {} };
    var r = c.result && !c.stale ? c.result : null;
    if (!r) return out;
    r.findings.forEach(function (f, i) {
      var seen = {};
      f.evidence.forEach(function (ev) {
        if (ev.line == null) return;
        var k = ev.doc + ':' + ev.line;
        out.map[k] = out.map[k] || [];
        if (!out.map[k].some(function (m) { return m.i === i; })) out.map[k].push({ i: i, sev: f.severity });
        if (!seen[ev.doc] && f.severity !== 'info') { seen[ev.doc] = 1; out.counts[ev.doc]++; if (f.severity === 'risk') out.risk[ev.doc] = 1; }
      });
    });
    return out;
  }

  function paintDocs(c) {
    var host = $('#docs'); if (!host) return;
    var m = marksFor(c), changed = c.texts[c.tab] !== c.original[c.tab];
    var tabs = ORDER.map(function (k) {
      return '<button class="tab' + (c.tab === k ? ' on' : '') + '" data-act="tab" data-tab="' + k + '">' + LABEL[k] +
        (m.counts[k] ? '<span class="tct' + (m.risk[k] ? ' risk' : '') + '">' + m.counts[k] + '</span>' : '') + '</button>';
    }).join('');
    var tools = c.editing
      ? (state.ai ? '<button class="mini" data-act="ai"' + (state.aiBusy ? ' disabled' : '') + '>' + (state.aiBusy ? 'Reading…' : '✦ Read with AI') + '</button>' : '') +
        (changed ? '<button class="mini" data-act="reset">Reset</button>' : '') + '<button class="mini" data-act="done">Done</button>'
      : (changed ? '<button class="mini" data-act="reset">Reset</button>' : '') + '<button class="mini" data-act="edit">Edit text</button>';
    var body;
    if (c.editing) {
      body = '<textarea class="edit" id="doc-edit" spellcheck="false" aria-label="' + LABEL[c.tab] + ' text">' + esc(c.texts[c.tab]) + '</textarea>';
    } else {
      var lines = c.texts[c.tab].split('\n');
      var rank = { risk: 3, fix: 2, info: 1 };
      body = '<div class="pagewrap"><div class="beam"></div><div class="page" id="page">' + lines.map(function (t, i) {
        var mk = m.map[c.tab + ':' + i] || [], top = '';
        mk.forEach(function (x) { if (!top || rank[x.sev] > rank[top]) top = x.sev; });
        var sel = c.sel !== null && mk.some(function (x) { return x.i === c.sel; });
        var d = c.reveal ? ' style="--d:' + (0.08 + 1.28 * (i / Math.max(lines.length - 1, 1))).toFixed(2) + 's"' : '';
        return '<div class="ln' + (top ? ' mk mk-' + top + (c.reveal ? ' rv' : '') : '') + (sel ? ' sel' : '') + '"' + d + '>' +
          '<span class="no">' + (i + 1) + '</span><span class="tx">' + (esc(t) || '&nbsp;') + '</span>' +
          '<span class="bd">' + mk.map(function (x) { return '<span class="bdg ' + x.sev + '">' + (x.i + 1) + '</span>'; }).join('') + '</span></div>';
      }).join('') + '</div></div>';
    }
    host.innerHTML = '<div class="tabs">' + tabs + '<div class="dtools">' + tools + '</div><span class="tabind"></span></div>' +
      (c.docNote ? '<div class="dnote">' + esc(c.docNote) + '</div>' : '') + body;
    var on = host.querySelector('.tab.on'), ind = host.querySelector('.tabind');
    if (on && ind) { ind.style.width = on.offsetWidth + 'px'; ind.style.transform = 'translateX(' + on.offsetLeft + 'px)'; }
    var page = host.querySelector('#page');
    if (page) page.style.setProperty('--sweep', (page.clientHeight + 150) + 'px');
    if (c.sel !== null && page) {
      var line = page.querySelector('.ln.sel');
      if (line) page.scrollTop = Math.max(0, line.offsetTop - page.clientHeight / 2 + line.offsetHeight / 2);
    }
  }

  function countUp(node) {
    var to = +node.dataset.count, pre = node.dataset.pre || '';
    if (still) { node.textContent = pre + to.toLocaleString('en-IN'); return; }
    var t0 = performance.now(), dur = 900;
    (function tick(t) {
      var p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      node.textContent = pre + Math.round(to * e).toLocaleString('en-IN');
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }
  function runCounts(root) { (root || document).querySelectorAll('[data-count]').forEach(countUp); }

  function paintRes(c) {
    var host = $('#res'); if (!host) return;
    var vc = $('#vchip');
    if (vc) vc.innerHTML = (c.running || !c.result || c.stale) ? '' : chip(c.result.verdict, true);

    if (c.running) {
      var names = ['Reading the three documents', 'Checking each rule against the policy', 'Marking up the claim'];
      host.innerHTML = '<div class="shell"><h2>Running the claim check</h2><p class="t">Reading the bill, the discharge summary and the policy.</p><div class="steps">' +
        names.map(function (s, i) { return '<div class="step ' + (c.step > i ? 'done' : c.step === i ? 'now' : '') + '"><span class="ic"></span>' + s + '</div>'; }).join('') + '</div></div>';
      return;
    }
    if (!c.result) {
      host.innerHTML = '<div class="shell idle"><h2>Not checked yet</h2>' +
        '<p class="t">ClaimReady reads the bill, the discharge summary and the policy, then marks what the insurer would query.</p>' +
        '<button class="btn pri lg" data-act="run">Run claim check</button>' + (c.resNote ? '<div class="warn">' + esc(c.resNote) + '</div>' : '') +
        '<p class="sec">What it checks</p><ul class="checks">' +
        ['Names, ages and dates agree across the three documents',
         'Diagnosis, doctor registration number and signature are present',
         'Pre-authorisation for a planned admission',
         'The bill adds up, line by line',
         'Non-payable items, room rent cap, sub-limits, co-pay, sum insured',
         'Waiting periods, with the accident exception'
        ].map(function (s2, i) { return '<li style="animation-delay:' + (120 + i * 55) + 'ms">' + s2 + '</li>'; }).join('') + '</ul></div>';
      return;
    }
    var r = c.result;
    var head = r.verdict === 'go' ? 'Ready to send. Nothing to fix.'
      : r.verdict === 'risk' ? 'Likely to be rejected. Raise it before discharge.'
      : r.nFix + (r.nFix === 1 ? ' thing' : ' things') + ' to fix before this goes to the insurer.';
    var wf = r.waterfall.map(function (w, i) {
      return '<tr' + (i ? ' class="cut"' : '') + '><td>' + esc(w.label) + '</td><td>' + money(w.amount) + '</td></tr>';
    }).join('') + '<tr class="end"><td>Estimated payable</td><td>' + money(r.payable) + '</td></tr>';

    var n = 0;
    function item(f, i) {
      var hasEv = f.evidence.some(function (ev) { return ev.line != null; });
      n++;
      return '<button class="fd ' + f.severity + (c.sel === i ? ' sel' : '') + '" data-act="show" data-i="' + i + '" style="animation-delay:' + (120 + n * 70) + 'ms">' +
        '<span class="num">' + (i + 1) + '</span><span><span class="ft"><span class="h3">' + esc(f.title) + '</span>' +
        (f.amount ? '<span class="amt">' + (f.severity === 'info' ? '' : f.severity === 'risk' ? 'at risk ' : '−') + money(f.amount).replace('−', '') + '</span>' : '') + '</span>' +
        '<span class="det">' + esc(f.detail) + '</span>' + (f.fix ? '<span class="todo"><b>To do</b> — ' + esc(f.fix) + '</span>' : '') +
        '<span class="rule">rule: ' + esc(f.rule) + '</span>' + (hasEv ? '<span class="jump">Show in document →</span>' : '') + '</span></button>';
    }
    var act = r.findings.map(function (f, i) { return f.severity !== 'info' ? item(f, i) : ''; }).join('');
    var inf = r.findings.map(function (f, i) { return f.severity === 'info' ? item(f, i) : ''; }).join('');
    var sign = c.signed
      ? '<div class="stamp"><svg width="17" height="17" viewBox="0 0 15 15" fill="none"><path d="M3 7.8l3 3L12 4.4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        'Signed off by ' + esc(c.signed.by) + ' at ' + esc(fmtTime(c.signed.t)) + '</div>'
      : '<div class="lab">Sign off</div><div class="rowf"><input class="f" id="who" value="' + esc(state.who) + '" placeholder="Billing desk staff name" autocomplete="off" aria-label="Signed off by">' +
        '<button class="btn pri" data-act="signoff">Sign off and log</button></div>';

    host.innerHTML = '<div class="' + (c.stale ? 'stale' : '') + '"><div class="warn stalewarn">The documents changed after this check. Run it again to update the result.</div>' +
      '<div class="rbody"><div class="verdict v-' + r.verdict + '">' + chip(r.verdict, true) + '<h2>' + esc(head) + '</h2></div>' +
      '<div class="payrow"><span class="big" data-count="' + r.payable + '" data-pre="₹">₹0</span><span class="of">estimated payable of ' + money(r.billed) + ' billed</span></div>' +
      (r.atRisk ? '<p class="riskline">' + money(r.atRisk) + ' is at risk. If the insurer applies the waiting period, nothing is payable.</p>' : '') +
      (act ? '<p class="sec">What the insurer would query</p><div>' + act + '</div>' : '') +
      (inf ? '<p class="sec">Good to know</p><div>' + inf + '</div>' : '') +
      '<p class="sec">How the estimate is worked out</p><table class="wf">' + wf + '</table>' +
      '<div class="signbox">' + sign + '<div class="rowf" style="margin-top:14px"><button class="btn" data-act="run">Run again</button>' +
      '<button class="btn" data-act="copy">Copy fix-list</button>' + (state.dl ? '<button class="btn" data-act="download">Download</button>' : '') +
      '<span class="flash" id="flash" role="status"></span></div>' +
      (c.showFix ? '<textarea class="edit" readonly style="min-height:200px;margin-top:14px;border:1px solid var(--hair2);border-radius:12px" aria-label="Fix-list text">' + esc(E.fixListText(c.meta, r)) + '</textarea>' : '') +
      '</div></div></div>';
    if (!c.stale) runCounts(host);
  }

  function paintCase(c) { paintDocs(c); paintRes(c); }

  /* ---------- navigation ---------- */
  function build() {
    var c = cur();
    return state.view === 'audit' ? viewAudit() : (state.view === 'case' && c) ? viewCase(c) : viewQueue();
  }
  function goto(view, id) {
    state.view = view; if (id !== undefined) state.cur = id;
    var stage = $('#stage');
    stage.classList.add('swap');
    setTimeout(function () {
      stage.innerHTML = '';
      stage.appendChild(build());
      stage.classList.remove('swap');
      var c = cur();
      if (state.view === 'case' && c) paintCase(c);
      runCounts(stage);
      navSync();
      window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    }, still ? 0 : 140);
  }

  /* ---------- actions ---------- */
  function showFinding(c, i) {
    var ev = c.result.findings[i].evidence.filter(function (x) { return x.line != null; })[0];
    if (ev) { c.tab = ev.doc; c.editing = false; }
    c.sel = i;
  }
  function flash(msg) { var e2 = $('#flash'); if (e2) { e2.textContent = msg; e2.style.animation = 'none'; void e2.offsetWidth; e2.style.animation = ''; } }

  async function run(c) {
    if (c.running) return;
    var bad = ORDER.filter(function (k) { return E.fieldCount(c.texts[k]) < 3; });
    if (bad.length) {
      c.resNote = 'The rules cannot read the ' + bad.map(function (k) { return LABEL[k].toLowerCase(); }).join(' and ') + ' yet. Open the ' +
        LABEL[bad[0]].toLowerCase() + ', choose Edit text, then ' + (state.ai ? 'Read with AI' : 'type it in the standard format') + '. Then run the check.';
      c.tab = bad[0]; c.result = null; paintCase(c); return;
    }
    c.resNote = ''; c.signed = null; c.showFix = false; c.sel = null; c.editing = false;
    c.result = E.check(c.texts); c.stale = false; c.reveal = true;
    c.running = true; c.step = 0;
    paintCase(c);
    var page = $('#page');
    if (page) page.scrollTop = 0;
    var wrap = $('#docs .pagewrap'); if (wrap && !still) wrap.classList.add('scanning');
    await sleep(520); c.step = 1; paintRes(c);
    await sleep(520); c.step = 2; paintRes(c);
    await sleep(500);
    c.running = false; c.reveal = false;
    var here = c.result.findings.findIndex(function (f) {
      return f.severity !== 'info' && f.evidence.some(function (ev) { return ev.line != null && ev.doc === c.tab; });
    });
    if (here >= 0) c.sel = here;
    addLog(c, 'Check run', VERDICT[c.result.verdict] + '. ' + (c.result.nFix + c.result.nRisk) + ' to fix. Estimated payable ' + money(c.result.payable) + ' of ' + money(c.result.billed) + '.');
    paintRes(c);
    var host = $('#docs'); if (host) { var keep = host.querySelector('.pagewrap'); if (keep) keep.classList.remove('scanning'); }
    paintDocs(c);
    navSync();
  }

  function buildPrompt(kind, text) {
    return 'You convert a hospital claim document into a fixed plain-text format so that a rules engine can read it.\n' +
      'Rules:\n- Output only the converted document. No commentary, no code fences.\n- Copy facts exactly as the source states them. Never guess or infer.\n' +
      '- If the source does not state a field, keep the field line and leave its value empty.\n- Write dates as DD-Mon-YYYY, for example 09-Nov-2026. Write amounts as digits with commas.\n' +
      '- Keep every field line, in this order.\n\nFormat:\n' + TEMPLATES[kind] + '\n\nSource document:\n' + text;
  }
  async function aiRead(c) {
    var kind = c.tab;
    if (!state.ai || state.aiBusy) return;
    state.aiBusy = true; c.docNote = 'Claude is reading the ' + LABEL[kind].toLowerCase() + '…'; paintDocs(c);
    try {
      var out = await state.ai(buildPrompt(kind, c.texts[kind]), { modelTier: 'quick', cache: false });
      var t = String(out && out.text || '').replace(/^\s*```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
      if (E.fieldCount(t) < 3) throw new Error('the answer was not in the standard format');
      c.texts[kind] = t; c.stale = !!c.result; c.editing = false;
      c.docNote = 'Converted by Claude into the standard format. Check it against the original, then run the check. Reset brings the original back.';
      addLog(c, 'Document read by AI', LABEL[kind] + ' converted to the standard format.');
    } catch (err) {
      c.docNote = 'Could not read the document' + (err && err.message ? ': ' + err.message : '') + '. You can type it in the standard format instead.';
    }
    state.aiBusy = false; paintDocs(c); paintRes(c); navSync();
  }

  function ripple(btn, ev) {
    if (still) return;
    var b = btn.getBoundingClientRect(), d = Math.max(b.width, b.height), s = document.createElement('span');
    s.className = 'rip'; s.style.width = s.style.height = d + 'px';
    s.style.left = (ev.clientX - b.left - d / 2) + 'px'; s.style.top = (ev.clientY - b.top - d / 2) + 'px';
    btn.appendChild(s); setTimeout(function () { s.remove(); }, 600);
  }

  function act(name, node) {
    var c = cur();
    if (name === 'nav') { goto(node.dataset.v); return; }
    if (name === 'open') { goto('case', node.dataset.id); return; }
    if (!c) return;
    if (name === 'tab') { c.tab = node.dataset.tab; c.editing = false; c.sel = null; paintDocs(c); }
    else if (name === 'edit') { c.editing = true; c.editStart = c.texts[c.tab]; paintDocs(c); var ta = $('#doc-edit'); if (ta) ta.focus(); }
    else if (name === 'done') {
      if (c.texts[c.tab] !== c.editStart) { c.stale = !!c.result; addLog(c, 'Document edited', LABEL[c.tab] + ' text changed.'); }
      c.editing = false; paintDocs(c); paintRes(c); navSync();
    }
    else if (name === 'reset') { c.texts[c.tab] = c.original[c.tab]; c.docNote = ''; c.stale = !!c.result; c.editing = false; paintCase(c); }
    else if (name === 'ai') { aiRead(c); }
    else if (name === 'run') { run(c); }
    else if (name === 'show') { if (c.result && !c.stale) { showFinding(c, +node.dataset.i); paintCase(c); } }
    else if (name === 'signoff') {
      var who = (state.who || '').trim();
      if (!who) { flash('Enter your name to sign off.'); var i2 = $('#who'); if (i2) i2.focus(); return; }
      var r = c.result, n = r.nFix + r.nRisk;
      c.signed = { by: who, t: new Date() };
      addLog(c, 'Signed off', 'By ' + who + '. Result ' + VERDICT[r.verdict] + (n ? ' with ' + n + ' open ' + (n === 1 ? 'finding' : 'findings') : '') + '.');
      paintRes(c); navSync();
    }
    else if (name === 'copy') {
      var text = E.fixListText(c.meta, c.result);
      var fail = function () { c.showFix = true; paintRes(c); flash('Copy was blocked here. Select the text below.'); };
      try { navigator.clipboard.writeText(text).then(function () { flash('Copied.'); }, fail); } catch (e) { fail(); }
    }
    else if (name === 'download') {
      var fn = 'claimready-fixlist-' + c.meta.patient.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.txt';
      state.dl.save({ filename: fn, data: E.fixListText(c.meta, c.result) }).then(function () { flash('Saved.'); }, function (err) {
        flash(err && err.code === 'declined' ? 'Not saved.' : 'Could not save here. Use Copy fix-list instead.');
      });
    }
  }

  app.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-act]');
    if (!t) return;
    if (t.classList.contains('btn')) ripple(t, ev);
    act(t.dataset.act, t);
  });
  app.addEventListener('input', function (ev) {
    var t = ev.target, c = cur();
    if (t.id === 'doc-edit' && c) {
      c.texts[c.tab] = t.value;
      if (c.result && !c.stale) { c.stale = true; var r = $('#res > div'); if (r) r.classList.add('stale'); }
    } else if (t.id === 'who') { state.who = t.value; }
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && state.view === 'case' && !$('#doc-edit')) goto('queue');
  });
  window.addEventListener('resize', function () { navSync(); var c = cur(); if (state.view === 'case' && c && !c.running) paintDocs(c); });

  try {
    if (window.claude && window.claude.use) {
      window.claude.use('sample').then(function (s) { state.ai = s || null; var c = cur(); if (c && c.editing) paintDocs(c); }, function () {});
      window.claude.use('downloads').then(function (d) { state.dl = d || null; var c = cur(); if (c && c.result && !c.running) paintRes(c); }, function () {});
    }
  } catch (e) { /* capabilities unavailable */ }

  shell();
  $('#stage').appendChild(build());
  runCounts(document);
  navSync();
})();
