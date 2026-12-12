(function () {
  'use strict';
  var E = window.ClaimEngine, DATA = window.ClaimCases.cases;
  var app = document.getElementById('app');
  var LABEL = { bill: 'Bill', summary: 'Discharge summary', policy: 'Policy' };
  var ORDER = ['bill', 'summary', 'policy'];
  var VERDICT = { go: 'Go', fix: 'Fix', risk: 'Risk' };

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
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var state = {
    view: 'queue', cur: null, log: [], who: '', ai: null, dl: null, aiBusy: false,
    cases: DATA.map(function (c) {
      return { id: c.id, meta: c, texts: clone(c.texts), original: clone(c.texts), result: null, stale: false, running: false, step: 0,
        signed: null, tab: c.needsAI ? 'summary' : 'bill', editing: false, editStart: '', sel: null, resNote: '', docNote: '', showFix: false };
    })
  };
  function cur() { return state.cases.filter(function (c) { return c.id === state.cur; })[0] || null; }
  function addLog(c, event, detail) { state.log.unshift({ t: new Date(), patient: c.meta.patient, event: event, detail: detail }); }

  function pill(v, big) {
    if (!v) return '<span class="pill p-none">Not checked</span>';
    return '<span class="pill p-' + v + (big ? ' p-big' : '') + '">' + VERDICT[v] + '</span>';
  }
  function billTotal(c) { return E.parseDoc(c.texts.bill).items.reduce(function (a, i) { return a + i.amount; }, 0); }
  function stayText(c) {
    var f = E.parseDoc(c.texts.bill).fields, a = f['date of admission'], d = f['date of discharge'];
    if (!a || !d) return '';
    return a.value === d.value ? a.value + ', day care' : a.value + ' to ' + d.value;
  }

  /* ---------- views ---------- */
  function viewTop() {
    var v = state.view === 'case' ? 'queue' : state.view;
    return '<header class="top"><div class="brand"><span class="mark"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 7.4l2.6 2.6L11 4.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>ClaimReady</div>' +
      '<nav aria-label="Main"><button class="' + (v === 'queue' ? 'on' : '') + '" data-act="nav" data-v="queue">Claim queue</button>' +
      '<button class="' + (v === 'audit' ? 'on' : '') + '" data-act="nav" data-v="audit">Audit log' + (state.log.length ? ' (' + state.log.length + ')' : '') + '</button></nav>' +
      '<div class="proto">Prototype with synthetic patients</div></header>';
  }

  function viewQueue() {
    var checked = state.cases.filter(function (c) { return c.result; }), open = 0, risk = 0;
    checked.forEach(function (c) { open += c.result.nFix; risk += c.result.atRisk; });
    var sum = checked.length
      ? '<b>' + checked.length + ' of ' + state.cases.length + '</b> checked. <b>' + open + '</b> ' + (open === 1 ? 'thing' : 'things') + ' to fix. <b>' + money(risk) + '</b> at risk of rejection.'
      : 'Nothing checked yet. Open a claim to start.';
    var rows = state.cases.map(function (c) {
      var r = c.result && !c.stale ? c.result : null;
      return '<tr><td><button class="rowbtn" data-act="open" data-id="' + c.id + '">' + esc(c.meta.patient) + '</button><div class="psub">' + esc(c.meta.hospital) + '</div></td>' +
        '<td>' + esc(c.meta.procedure) + '<div class="psub">' + esc(c.meta.needsAI ? 'Discharge note is free text' : stayText(c)) + '</div></td>' +
        '<td class="n">' + money(billTotal(c)) + '</td>' +
        '<td>' + (c.stale ? '<span class="pill p-none">Check again</span>' : pill(r && r.verdict)) + '</td>' +
        '<td class="n">' + (r ? money(r.payable) + (r.atRisk ? ' <span class="dim">at risk</span>' : '') : '<span class="dim">–</span>') + '</td>' +
        '<td>' + (c.signed ? 'Signed off by ' + esc(c.signed.by) : '<span class="dim">–</span>') + '</td></tr>';
    }).join('');
    return '<main class="wrap"><h1 class="h1">Discharges waiting for a claim check</h1>' +
      '<p class="sub">Open a claim, run the check, fix what it marks, then sign off. Nothing leaves the desk until a person signs.</p>' +
      '<p class="sum">' + sum + '</p>' +
      '<div class="tblwrap"><table class="q"><thead><tr><th>Patient</th><th>Procedure</th><th class="n">Billed</th><th>Check</th><th class="n">Estimated payable</th><th>Sign-off</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="foot">Estimates come from the documents provided and the rules in the policy text. The insurer makes the decision. All people, hospitals and policies here are made up.</p></main>';
  }

  function viewAudit() {
    var rows = state.log.map(function (l) {
      return '<tr><td>' + esc(fmtTime(l.t)) + '</td><td>' + esc(l.patient) + '</td><td>' + esc(l.event) + '</td><td class="wrapc">' + esc(l.detail) + '</td></tr>';
    }).join('');
    return '<main class="wrap"><h1 class="h1">Audit log</h1><p class="sub">Every check, every edit and every sign-off, with who and when.</p>' +
      (state.log.length ? '<div class="tblwrap" style="margin-top:28px"><table class="q lg"><thead><tr><th>Time</th><th>Claim</th><th>Event</th><th>Detail</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="empty">Nothing logged yet. Run a check or sign off a claim and it appears here.</p>') + '</main>';
  }

  function viewDocs(c) {
    var r = c.result && !c.stale ? c.result : null, marks = {}, counts = { bill: 0, summary: 0, policy: 0 }, riskIn = {};
    if (r) r.findings.forEach(function (f, i) {
      var seen = {};
      f.evidence.forEach(function (ev) {
        if (ev.line == null) return;
        var k = ev.doc + ':' + ev.line;
        marks[k] = marks[k] || [];
        if (!marks[k].some(function (m) { return m.i === i; })) marks[k].push({ i: i, sev: f.severity });
        if (!seen[ev.doc] && f.severity !== 'info') { seen[ev.doc] = 1; counts[ev.doc]++; if (f.severity === 'risk') riskIn[ev.doc] = 1; }
      });
    });
    var tabs = ORDER.map(function (k) {
      return '<button class="tab' + (c.tab === k ? ' on' : '') + '" data-act="tab" data-tab="' + k + '">' + LABEL[k] +
        (counts[k] ? '<span class="tcount' + (riskIn[k] ? ' risk' : '') + '">' + counts[k] + '</span>' : '') + '</button>';
    }).join('');
    var changed = c.texts[c.tab] !== c.original[c.tab];
    var tools = c.editing
      ? (state.ai ? '<button class="link" data-act="ai"' + (state.aiBusy ? ' disabled' : '') + '>' + (state.aiBusy ? 'Reading…' : 'Read with AI') + '</button>' : '') +
        (changed ? '<button class="link" data-act="reset">Reset</button>' : '') + '<button class="link" data-act="done">Done</button>'
      : (changed ? '<button class="link" data-act="reset">Reset</button>' : '') + '<button class="link" data-act="edit">Edit text</button>';
    var body;
    if (c.editing) {
      body = '<textarea class="edit" id="doc-edit" spellcheck="false" aria-label="' + LABEL[c.tab] + ' text">' + esc(c.texts[c.tab]) + '</textarea>';
    } else {
      body = '<div class="page" id="page">' + c.texts[c.tab].split('\n').map(function (t, i) {
        var m = marks[c.tab + ':' + i] || [], top = '', rk = { risk: 3, fix: 2, info: 1 };
        m.forEach(function (x) { if (!top || rk[x.sev] > rk[top]) top = x.sev; });
        var sel = c.sel !== null && m.some(function (x) { return x.i === c.sel; });
        return '<div class="ln' + (top ? ' mk-' + top : '') + (sel ? ' sel' : '') + '"><span class="no">' + (i + 1) + '</span><span class="tx">' + (esc(t) || '&nbsp;') + '</span>' +
          '<span class="bd">' + m.map(function (x) { return '<span class="bdg ' + x.sev + '">' + (x.i + 1) + '</span>'; }).join('') + '</span></div>';
      }).join('') + '</div>';
    }
    return '<section class="docs" aria-label="Documents"><div class="tabs">' + tabs + '<div class="tools">' + tools + '</div></div>' +
      (c.docNote ? '<div class="docnote">' + esc(c.docNote) + '</div>' : '') + body + '</section>';
  }

  function viewRes(c) {
    if (c.running) {
      var st = ['Reading the three documents', 'Checking each rule against the policy', 'Marking up the claim'];
      return '<section class="res" id="res"><div class="idle"><h2>Checking the claim</h2><ul class="steps">' +
        st.map(function (s, i) { return '<li class="' + (c.step > i ? 'done' : '') + '">' + s + '</li>'; }).join('') + '</ul></div></section>';
    }
    if (!c.result) {
      return '<section class="res" id="res"><div class="idle"><h2>Not checked yet</h2><p>ClaimReady reads the bill, the discharge summary and the policy, then marks what the insurer would query.</p>' +
        '<button class="btn primary" data-act="run">Run claim check</button>' + (c.resNote ? '<p class="warn">' + esc(c.resNote) + '</p>' : '') + '</div></section>';
    }
    var r = c.result, head = r.verdict === 'go' ? 'Ready to send. Nothing to fix.'
      : r.verdict === 'risk' ? 'Likely to be rejected. Raise it before discharge.'
      : r.nFix + (r.nFix === 1 ? ' thing' : ' things') + ' to fix before this goes to the insurer.';
    var wf = r.waterfall.map(function (w) { return '<tr><td>' + esc(w.label) + '</td><td>' + money(w.amount) + '</td></tr>'; }).join('') +
      '<tr class="end"><td>Estimated payable</td><td>' + money(r.payable) + '</td></tr>';
    function item(f, i) {
      var hasEv = f.evidence.some(function (ev) { return ev.line != null; });
      return '<li class="fd ' + f.severity + (c.sel === i ? ' sel' : '') + '" data-act="show" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><div>' +
        '<div class="ft"><h3>' + esc(f.title) + '</h3>' + (f.amount ? '<span class="amt">' + (f.severity === 'info' ? '' : f.severity === 'risk' ? 'at risk ' : '−') + money(f.amount).replace('−', '') + '</span>' : '') + '</div>' +
        '<p class="fdet">' + esc(f.detail) + '</p>' + (f.fix ? '<p class="ffix"><b>To do:</b> ' + esc(f.fix) + '</p>' : '') +
        '<p class="frule">Rule: ' + esc(f.rule) + '</p>' + (hasEv ? '<button class="link" data-act="show" data-i="' + i + '">Show in document</button>' : '') + '</div></li>';
    }
    var act = r.findings.map(function (f, i) { return f.severity !== 'info' ? item(f, i) : ''; }).join('');
    var inf = r.findings.map(function (f, i) { return f.severity === 'info' ? item(f, i) : ''; }).join('');
    var sign = c.signed
      ? '<p class="signed">Signed off by ' + esc(c.signed.by) + ' at ' + esc(fmtTime(c.signed.t)) + '. Logged.</p>'
      : '<label for="who">Signed off by</label><div class="row"><input id="who" value="' + esc(state.who) + '" placeholder="Billing desk staff name" autocomplete="off"><button class="btn primary" data-act="signoff">Sign off and log</button></div>';
    var fixText = E.fixListText(c.meta, r);
    return '<section class="res' + (c.stale ? ' stale' : '') + '" id="res"><p class="stalenote">The documents changed after this check. Check again to update it.</p>' +
      '<div class="vhead">' + pill(r.verdict, true) + '<h2>' + esc(head) + '</h2></div>' +
      '<div class="rbody"><div class="pay"><span class="big">' + money(r.payable) + '</span><span class="of">estimated payable of ' + money(r.billed) + ' billed</span></div>' +
      (r.atRisk ? '<p class="riskline">' + money(r.atRisk) + ' is at risk. If the insurer applies the waiting period, nothing is payable.</p>' : '') +
      (act ? '<p class="sec">What the insurer would query</p><ul class="fl">' + act + '</ul>' : '') +
      (inf ? '<p class="sec">Good to know</p><ul class="fl">' + inf + '</ul>' : '') +
      '<p class="sec">How the estimate is worked out</p><table class="wf">' + wf + '</table>' +
      '<div class="sign">' + sign + '<div class="row" style="margin-top:12px"><button class="btn" data-act="run">Check again</button><button class="btn" data-act="copy">Copy fix-list</button>' +
      (state.dl ? '<button class="btn" data-act="download">Download fix-list</button>' : '') + '<span id="flash" class="dim" role="status"></span></div>' +
      (c.showFix ? '<textarea class="edit" readonly style="min-height:200px;margin-top:12px;border:1px solid var(--line2);border-radius:8px" aria-label="Fix-list text">' + esc(fixText) + '</textarea>' : '') +
      '</div></div></section>';
  }

  function viewCase(c) {
    var f = E.parseDoc(c.texts.bill).fields;
    return '<main class="wrap"><p class="back"><button class="link" data-act="nav" data-v="queue">← Claim queue</button></p>' +
      '<h1 class="h1">' + esc(c.meta.patient) + '</h1><p class="meta">' + esc(c.meta.procedure) + '. ' + esc(c.meta.hospital) + '. ' + esc(stayText(c)) + '.</p>' +
      '<div class="case">' + viewDocs(c) + viewRes(c) + '</div></main>';
  }

  function render(keepScroll) {
    var y = keepScroll ? window.scrollY : 0, c = cur();
    app.innerHTML = viewTop() + (state.view === 'audit' ? viewAudit() : state.view === 'case' && c ? viewCase(c) : viewQueue());
    window.scrollTo(0, y);
    var s = app.querySelector('.ln.sel');
    if (s && s.scrollIntoView) { try { s.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
  }
  function softRender() {
    var a = document.activeElement;
    if (a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT')) return;
    render(true);
  }

  /* ---------- actions ---------- */
  function showFinding(c, i) {
    var f = c.result.findings[i];
    var ev = f.evidence.filter(function (x) { return x.line != null; })[0];
    if (ev) { c.tab = ev.doc; c.editing = false; }
    c.sel = i;
  }
  function flash(msg) { var el = document.getElementById('flash'); if (el) el.textContent = msg; }

  async function run(c) {
    if (c.running) return;
    var bad = ORDER.filter(function (k) { return E.fieldCount(c.texts[k]) < 3; });
    if (bad.length) {
      c.resNote = 'The rules cannot read the ' + bad.map(function (k) { return LABEL[k].toLowerCase(); }).join(' and ') + ' yet. Open the ' +
        LABEL[bad[0]].toLowerCase() + ', choose Edit text, then ' + (state.ai ? 'Read with AI' : 'type it in the standard format') + '. Then run the check.';
      c.tab = bad[0]; render(true); return;
    }
    c.running = true; c.step = 0; c.resNote = ''; c.signed = null; c.showFix = false; render(true);
    for (var i = 1; i <= 3; i++) { await sleep(480); c.step = i; render(true); }
    c.result = E.check(c.texts); c.stale = false; c.running = false; c.sel = null;
    var first = c.result.findings.findIndex(function (f) { return f.severity !== 'info'; });
    if (first >= 0) showFinding(c, first);
    addLog(c, 'Check run', VERDICT[c.result.verdict] + '. ' + (c.result.nFix + c.result.nRisk) + ' to fix. Estimated payable ' + money(c.result.payable) + ' of ' + money(c.result.billed) + '.');
    render(true);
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
    state.aiBusy = true; c.docNote = 'Claude is reading the ' + LABEL[kind].toLowerCase() + '.'; render(true);
    try {
      var out = await state.ai(buildPrompt(kind, c.texts[kind]), { modelTier: 'quick', cache: false });
      var t = String(out && out.text || '').replace(/^\s*```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
      if (E.fieldCount(t) < 3) throw new Error('The answer was not in the standard format.');
      c.texts[kind] = t; c.stale = !!c.result; c.editing = false;
      c.docNote = 'Converted by Claude into the standard format. Check it against the original text, then run the check. Reset brings the original back.';
      addLog(c, 'Document read by AI', LABEL[kind] + ' converted to the standard format.');
    } catch (err) {
      c.docNote = 'Could not read the document' + (err && err.message ? ': ' + err.message : '.') + ' You can type it in the standard format instead.';
    }
    state.aiBusy = false; render(true);
  }

  function act(name, el) {
    var c = cur();
    if (name === 'nav') { state.view = el.dataset.v; state.cur = null; render(); return; }
    if (name === 'open') { state.cur = el.dataset.id; state.view = 'case'; render(); return; }
    if (!c) return;
    if (name === 'tab') { c.tab = el.dataset.tab; c.editing = false; c.sel = null; render(true); }
    else if (name === 'edit') { c.editing = true; c.editStart = c.texts[c.tab]; render(true); }
    else if (name === 'done') {
      if (c.texts[c.tab] !== c.editStart) { c.stale = !!c.result; addLog(c, 'Document edited', LABEL[c.tab] + ' text changed.'); }
      c.editing = false; render(true);
    }
    else if (name === 'reset') { c.texts[c.tab] = c.original[c.tab]; c.docNote = ''; c.stale = !!c.result; c.editing = false; render(true); }
    else if (name === 'ai') { aiRead(c); }
    else if (name === 'run') { run(c); }
    else if (name === 'show') { if (c.result && !c.stale) { showFinding(c, +el.dataset.i); render(true); } }
    else if (name === 'signoff') {
      var who = (state.who || '').trim();
      if (!who) { flash('Enter your name to sign off.'); return; }
      var r = c.result;
      c.signed = { by: who, t: new Date() };
      addLog(c, 'Signed off', 'By ' + who + '. Result ' + VERDICT[r.verdict] + (r.nFix + r.nRisk ? ' with ' + (r.nFix + r.nRisk) + ' open ' + (r.nFix + r.nRisk === 1 ? 'finding' : 'findings') : '') + '.');
      render(true);
    }
    else if (name === 'copy') {
      var text = E.fixListText(c.meta, c.result);
      var done = function () { flash('Copied.'); };
      var fail = function () { c.showFix = true; render(true); flash('Copy was blocked here. Select the text below.'); };
      try { navigator.clipboard.writeText(text).then(done, fail); } catch (e) { fail(); }
    }
    else if (name === 'download') {
      var name2 = 'claimready-fixlist-' + c.meta.patient.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.txt';
      state.dl.save({ filename: name2, data: E.fixListText(c.meta, c.result) }).then(function () { flash('Saved.'); }, function (err) {
        flash(err && err.code === 'declined' ? 'Not saved.' : 'Could not save here. Use Copy fix-list instead.');
      });
    }
  }

  app.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-act]');
    if (t) act(t.dataset.act, t);
  });
  app.addEventListener('input', function (ev) {
    var t = ev.target, c = cur();
    if (t.id === 'doc-edit' && c) {
      c.texts[c.tab] = t.value;
      if (c.result) { c.stale = true; var r = document.getElementById('res'); if (r) r.classList.add('stale'); }
    } else if (t.id === 'who') { state.who = t.value; }
  });

  /* Optional capabilities arrive later; the app works without them. */
  try {
    if (window.claude && window.claude.use) {
      window.claude.use('sample').then(function (s) { state.ai = s || null; softRender(); }, function () { /* no AI here */ });
      window.claude.use('downloads').then(function (d) { state.dl = d || null; softRender(); }, function () { /* no downloads here */ });
    }
  } catch (e) { /* capabilities unavailable */ }

  render();
})();
