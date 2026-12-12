/* ClaimReady rules engine. Reads three plain-text documents, applies explicit rules, never guesses.
   Free text is first converted to this format (by a person, or by Claude on request); the rules below decide. */
(function (root) {
  'use strict';

  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseDate(s) {
    var m = /(\d{1,2})[-\s\/]([A-Za-z]{3})[A-Za-z]*[-\s\/,]*(\d{4})/.exec(s || '');
    if (!m) return null;
    var mon = MONTHS[m[2].toLowerCase()];
    if (mon === undefined) return null;
    return new Date(Date.UTC(+m[3], mon, +m[1]));
  }
  function fmtDate(d) {
    return d ? ('0' + d.getUTCDate()).slice(-2) + '-' + MON[d.getUTCMonth()] + '-' + d.getUTCFullYear() : '';
  }
  function money(s) {
    var m = /(\d[\d,]*(?:\.\d+)?)/.exec(String(s == null ? '' : s));
    return m ? Math.round(parseFloat(m[1].replace(/,/g, ''))) : null;
  }
  function inr(n) {
    n = Math.round(n);
    var neg = n < 0, s = String(Math.abs(n));
    if (s.length > 3) {
      var last = s.slice(-3), rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
      s = rest + ',' + last;
    }
    return (neg ? '-' : '') + '₹' + s;
  }
  function norm(s) {
    return String(s || '').toLowerCase().replace(/\b(mr|mrs|ms|dr|smt|shri)\b\.?/g, '')
      .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function monthsBetween(a, b) {
    var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (b.getUTCDate() < a.getUTCDate()) m -= 1;
    return m;
  }
  function ageAt(dob, d) {
    var a = d.getUTCFullYear() - dob.getUTCFullYear();
    if (d.getUTCMonth() < dob.getUTCMonth() || (d.getUTCMonth() === dob.getUTCMonth() && d.getUTCDate() < dob.getUTCDate())) a -= 1;
    return a;
  }
  function dayDiff(a, b) { return Math.round((b - a) / 86400000); }

  /* Reads "Key: value" lines and "Item | Qty | Rate | Amount" rows. Keeps each line number for evidence. */
  function parseDoc(text) {
    var lines = String(text || '').split('\n'), fields = {}, items = [];
    lines.forEach(function (raw, i) {
      var line = raw.trim();
      if (!line) return;
      if (line.indexOf('|') >= 0) {
        var p = line.split('|').map(function (x) { return x.trim(); });
        if (p.length >= 4 && /^(rs\.?\s*)?\d[\d,]*(\.\d+)?$/i.test(p[3])) {
          items.push({ name: p[0], qty: money(p[1]) || 1, rate: money(p[2]) || 0, amount: money(p[3]) || 0, line: i });
        }
        return;
      }
      var m = /^([^:]{2,60}):\s*(.*)$/.exec(line);
      if (m) fields[m[1].trim().toLowerCase().replace(/\s+/g, ' ')] = { value: m[2].trim(), line: i };
    });
    return { lines: lines, fields: fields, items: items };
  }
  function val(d, k) { return d.fields[k] ? d.fields[k].value : ''; }
  function ln(d, k) { return d.fields[k] ? d.fields[k].line : null; }

  function readPolicy(d) {
    var P = {
      insured: val(d, 'insured'), dob: parseDate(val(d, 'date of birth')), start: parseDate(val(d, 'policy start date')),
      sumInsured: money(val(d, 'sum insured')), roomCap: money(val(d, 'room rent limit')),
      proportionate: /^y/i.test(val(d, 'proportionate deduction')),
      copay: parseFloat(val(d, 'co-payment')) || 0,
      preauthRequired: /required/i.test(val(d, 'pre-authorisation')),
      accidentExempt: /accident/i.test(val(d, 'waiting period exceptions')),
      nonPayable: val(d, 'non-payable items').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean),
      waiting: [], sublimits: []
    };
    Object.keys(d.fields).forEach(function (k) {
      var m = /^waiting period,\s*(.+)$/.exec(k);
      if (m) P.waiting.push({ cond: m[1], months: parseInt(d.fields[k].value, 10) || 0, line: d.fields[k].line });
      m = /^sub-limit,\s*(.+)$/.exec(k);
      if (m) P.sublimits.push({ cond: m[1], amount: money(d.fields[k].value), perEye: /per eye/i.test(d.fields[k].value), line: d.fields[k].line });
    });
    return P;
  }

  var SYN = {
    'joint replacement': ['knee replacement', 'hip replacement', 'joint replacement', 'arthroplasty'],
    'cataract': ['cataract', 'phaco', 'intraocular lens', 'iol']
  };
  function matches(cond, hay) {
    var words = SYN[cond] || [cond];
    hay = hay.toLowerCase();
    return words.some(function (w) { return hay.indexOf(w) >= 0; });
  }

  function check(texts) {
    var pd = parseDoc(texts.policy), bd = parseDoc(texts.bill), sd = parseDoc(texts.summary);
    var P = readPolicy(pd);
    var B = { patient: val(bd, 'patient'), admission: parseDate(val(bd, 'date of admission')), discharge: parseDate(val(bd, 'date of discharge')),
      items: bd.items, printedTotal: money(val(bd, 'total billed')) };
    var S = { patient: val(sd, 'patient'), age: parseInt(val(sd, 'age'), 10), admission: parseDate(val(sd, 'date of admission')),
      discharge: parseDate(val(sd, 'date of discharge')), type: val(sd, 'admission type'), preauth: val(sd, 'pre-authorisation reference'),
      diagnosis: val(sd, 'diagnosis'), procedure: val(sd, 'procedure'), cause: val(sd, 'cause of admission'),
      doctor: val(sd, 'treating doctor'), regNo: val(sd, 'doctor registration no'), signed: /^y/i.test(val(sd, 'doctor signature')) };

    var F = [];
    function add(o) { o.amount = o.amount || 0; o.evidence = o.evidence || []; F.push(o); }
    function e(doc, d, key, note) { return { doc: doc, line: ln(d, key), note: note }; }

    var admission = S.admission || B.admission, discharge = S.discharge || B.discharge;
    var nights = admission && discharge ? dayDiff(admission, discharge) : null;

    /* 1. Documents agree with each other */
    var names = [norm(P.insured), norm(B.patient), norm(S.patient)].filter(Boolean);
    if (names.length > 1 && names.some(function (n) { return n !== names[0]; })) {
      add({ id: 'names', severity: 'fix', title: 'Patient name differs between documents',
        detail: 'Policy: ' + P.insured + '. Bill: ' + B.patient + '. Discharge summary: ' + S.patient + '.',
        fix: 'Correct the document that does not match the policy and reprint it.',
        rule: 'Names on the policy, bill and discharge summary must match.',
        evidence: [e('policy', pd, 'insured', 'Policy name'), e('bill', bd, 'patient', 'Bill name'), e('summary', sd, 'patient', 'Summary name')] });
    }
    if (P.dob && !isNaN(S.age) && admission && Math.abs(ageAt(P.dob, admission) - S.age) > 1) {
      add({ id: 'age', severity: 'fix', title: 'Age does not match the policy date of birth',
        detail: 'Summary says ' + S.age + '. Policy date of birth gives ' + ageAt(P.dob, admission) + ' on admission.',
        fix: 'Check the date of birth on the policy and the age on the summary.',
        rule: 'Age on the summary must match the date of birth within one year.',
        evidence: [e('policy', pd, 'date of birth', 'Date of birth'), e('summary', sd, 'age', 'Age')] });
    }
    if (B.admission && S.admission && B.discharge && S.discharge &&
        (dayDiff(B.admission, S.admission) !== 0 || dayDiff(B.discharge, S.discharge) !== 0)) {
      add({ id: 'dates', severity: 'fix', title: 'Dates differ between bill and discharge summary',
        detail: 'Bill: ' + fmtDate(B.admission) + ' to ' + fmtDate(B.discharge) + '. Summary: ' + fmtDate(S.admission) + ' to ' + fmtDate(S.discharge) + '.',
        fix: 'Confirm the real dates and correct the wrong document.',
        rule: 'Admission and discharge dates must match across documents.',
        evidence: [e('bill', bd, 'date of admission', 'Bill admission'), e('bill', bd, 'date of discharge', 'Bill discharge'),
          e('summary', sd, 'date of admission', 'Summary admission'), e('summary', sd, 'date of discharge', 'Summary discharge')] });
    }
    if (nights !== null && nights < 0) {
      add({ id: 'order', severity: 'fix', title: 'Discharge is before admission',
        detail: 'Admission ' + fmtDate(admission) + ', discharge ' + fmtDate(discharge) + '.',
        fix: 'Correct the dates.', rule: 'Discharge cannot be before admission.',
        evidence: [e('summary', sd, 'date of admission', 'Admission'), e('summary', sd, 'date of discharge', 'Discharge')] });
    }
    var room = B.items.filter(function (it) { return /room rent|bed charges|ward/i.test(it.name); })[0];
    if (room && nights !== null && nights > 0 && room.qty !== nights) {
      add({ id: 'roomdays', severity: 'fix', title: 'Room days do not match the stay',
        detail: 'Room rent is billed for ' + room.qty + ' days. The stay was ' + nights + ' nights.',
        fix: 'Correct the room days on the bill.', rule: 'Room days billed must equal nights stayed.',
        evidence: [{ doc: 'bill', line: room.line, note: 'Room days' }, e('summary', sd, 'date of discharge', 'Stay')] });
    }

    /* 2. Documents are complete */
    var who = S.doctor || 'the treating doctor';
    if (!S.diagnosis) {
      add({ id: 'diagnosis', severity: 'fix', title: 'Diagnosis is blank',
        detail: 'The insurer cannot decide a claim without a diagnosis.',
        fix: 'Ask ' + who + ' to add the diagnosis and sign the summary again.',
        rule: 'Discharge summary must state a diagnosis.', evidence: [e('summary', sd, 'diagnosis', 'Diagnosis is empty')] });
    }
    if (!S.regNo) {
      add({ id: 'regno', severity: 'fix', title: 'Doctor registration number is missing',
        detail: 'Claims are queried when the treating doctor cannot be verified.',
        fix: 'Add the medical council registration number of ' + who + '.',
        rule: 'Discharge summary must carry the doctor registration number.', evidence: [e('summary', sd, 'doctor registration no', 'Registration number is empty')] });
    }
    if (!S.signed) {
      add({ id: 'signature', severity: 'fix', title: 'Discharge summary is not signed',
        detail: 'An unsigned summary is a common reason for a query.', fix: 'Get the summary signed and stamped by ' + who + '.',
        rule: 'Discharge summary must be signed.', evidence: [e('summary', sd, 'doctor signature', 'Not signed')] });
    }
    if (P.preauthRequired && /planned/i.test(S.type) && !S.preauth) {
      add({ id: 'preauth', severity: 'fix', title: 'No pre-authorisation reference',
        detail: 'This is a planned admission and the policy requires pre-authorisation.',
        fix: 'Get the reference from the insurer or TPA, or record why the admission was an emergency.',
        rule: 'Planned admissions need a pre-authorisation reference.',
        evidence: [e('summary', sd, 'pre-authorisation reference', 'Reference is empty'), e('policy', pd, 'pre-authorisation', 'Policy requires it')] });
    }

    /* 3. Bill adds up */
    var lineSum = B.items.reduce(function (a, it) { return a + it.amount; }, 0);
    if (B.printedTotal !== null && B.printedTotal !== lineSum) {
      add({ id: 'total', severity: 'fix', title: 'Bill total does not match its lines',
        detail: 'Lines add up to ' + inr(lineSum) + '. The bill says ' + inr(B.printedTotal) + ', a difference of ' + inr(Math.abs(B.printedTotal - lineSum)) + '.',
        fix: 'Correct the bill and reprint it before it goes out.', rule: 'Printed total must equal the sum of the lines.',
        evidence: [e('bill', bd, 'total billed', 'Printed total')] });
    }
    var badLines = B.items.filter(function (it) { return it.qty * it.rate !== it.amount; });
    badLines.forEach(function (it) {
      add({ id: 'line-' + it.line, severity: 'fix', title: 'Line amount does not equal quantity times rate',
        detail: it.name + ': ' + it.qty + ' x ' + inr(it.rate) + ' is ' + inr(it.qty * it.rate) + ', billed ' + inr(it.amount) + '.',
        fix: 'Correct the line.', rule: 'Quantity times rate must equal the amount.', evidence: [{ doc: 'bill', line: it.line, note: 'Line' }] });
    });

    /* 4. Money: what the policy will pay, in a fixed order */
    var billed = lineSum;
    var np = B.items.filter(function (it) { return P.nonPayable.some(function (k) { return it.name.toLowerCase().indexOf(k) >= 0; }); });
    var npAmt = np.reduce(function (a, it) { return a + it.amount; }, 0);
    if (npAmt > 0) {
      add({ id: 'nonpayable', severity: 'fix', amount: npAmt, title: 'Items the policy does not pay for',
        detail: np.map(function (it) { return it.name + ' ' + inr(it.amount); }).join('; ') + '. These match the non-payable list.',
        fix: 'Move these to the patient’s own bill so the claim is not queried.',
        rule: 'Items on the policy’s non-payable list are removed from the claim.',
        evidence: np.map(function (it) { return { doc: 'bill', line: it.line, note: 'Non-payable' }; }).concat([e('policy', pd, 'non-payable items', 'Policy list')]) });
    }
    var roomExcess = 0;
    if (room && P.roomCap && room.rate > P.roomCap) {
      roomExcess = (room.rate - P.roomCap) * room.qty;
      add({ id: 'roomrent', severity: 'fix', amount: roomExcess, title: 'Room rent is above the policy limit',
        detail: 'Billed ' + inr(room.rate) + ' a day for ' + room.qty + ' days. The policy pays up to ' + inr(P.roomCap) + ' a day. ' + inr(roomExcess) + ' will not be paid.',
        fix: 'Tell the family before discharge and bill the ' + inr(roomExcess) + ' to the patient.',
        rule: 'Room rent above the daily limit is borne by the insured (no proportionate deduction in this policy).',
        evidence: [{ doc: 'bill', line: room.line, note: 'Room rent' }, e('policy', pd, 'room rent limit', 'Policy limit')] });
    }
    if (P.proportionate) {
      add({ id: 'prop', severity: 'info', title: 'This policy applies proportionate deduction',
        detail: 'The prototype does not model it. Other charges may be reduced further.', fix: 'Check the policy wording.',
        rule: 'Not modelled in this prototype.', evidence: [e('policy', pd, 'proportionate deduction', 'Policy clause')] });
    }
    var eligible = billed - npAmt - roomExcess, subCut = 0;
    var hay = (S.procedure + ' ' + S.diagnosis + ' ' + B.items.map(function (i) { return i.name; }).join(' '));
    P.sublimits.forEach(function (sl) {
      if (!matches(sl.cond, hay) || !sl.amount) return;
      var eyes = sl.perEye && /both|bilateral/i.test(S.procedure + ' ' + S.diagnosis) ? 2 : 1;
      var limit = sl.amount * eyes;
      if (eligible > limit) {
        subCut = eligible - limit; eligible = limit;
        add({ id: 'sublimit', severity: 'fix', amount: subCut, title: 'Bill is above the ' + sl.cond + ' limit',
          detail: 'The policy pays up to ' + inr(limit) + ' for ' + sl.cond + '. ' + inr(subCut) + ' will not be paid.',
          fix: 'Tell the family before discharge.', rule: 'Claims for a condition with a sub-limit are capped at that limit.',
          evidence: [e('policy', pd, 'sub-limit, ' + sl.cond, 'Policy limit')] });
      } else {
        add({ id: 'sublimit-ok', severity: 'info', title: 'Bill is within the ' + sl.cond + ' limit',
          detail: inr(eligible) + ' billed. The policy pays up to ' + inr(limit) + (sl.perEye ? ' per eye.' : '.'),
          fix: '', rule: 'Sub-limit check.', evidence: [e('policy', pd, 'sub-limit, ' + sl.cond, 'Policy limit')] });
      }
    });
    var copayAmt = 0;
    if (P.copay > 0) {
      copayAmt = Math.round(eligible * P.copay / 100); eligible -= copayAmt;
      add({ id: 'copay', severity: 'info', amount: copayAmt, title: 'Co-payment of ' + P.copay + '% applies',
        detail: 'The patient pays ' + inr(copayAmt) + '. The insurer pays the rest.', fix: '',
        rule: 'Co-payment is a fixed share of the payable amount.', evidence: [e('policy', pd, 'co-payment', 'Policy clause')] });
    }
    var siCut = 0;
    if (P.sumInsured && eligible > P.sumInsured) {
      siCut = eligible - P.sumInsured; eligible = P.sumInsured;
      add({ id: 'si', severity: 'fix', amount: siCut, title: 'Claim is above the sum insured',
        detail: 'The sum insured is ' + inr(P.sumInsured) + '. ' + inr(siCut) + ' will not be paid.', fix: 'Tell the family before discharge.',
        rule: 'Payable amount cannot exceed the sum insured.', evidence: [e('policy', pd, 'sum insured', 'Policy limit')] });
    }
    var payable = eligible;

    /* 5. Waiting period: a risk the desk cannot fix */
    var atRisk = 0;
    if (P.start && admission) {
      var months = monthsBetween(P.start, admission);
      P.waiting.forEach(function (w) {
        if (!matches(w.cond, hay) || months >= w.months) return;
        var accident = P.accidentExempt && /accident|injury|trauma|fracture/i.test(S.cause + ' ' + S.diagnosis);
        if (accident) return;
        atRisk = payable;
        add({ id: 'waiting', severity: 'risk', amount: payable, title: 'Admission is inside the waiting period',
          detail: 'Policy started ' + fmtDate(P.start) + '. Admission on ' + fmtDate(admission) + ' is month ' + months + '. ' +
            w.cond.charAt(0).toUpperCase() + w.cond.slice(1) + ' is covered after ' + w.months + ' months, unless the cause is an accident.',
          fix: 'Check the policy history and ask the insurer before discharge. The family may need to plan for the full bill.',
          rule: 'Months from policy start to admission must reach the waiting period for the condition.',
          evidence: [e('policy', pd, 'waiting period, ' + w.cond, 'Waiting period'), e('policy', pd, 'policy start date', 'Start date'),
            e('summary', sd, 'date of admission', 'Admission'), e('summary', sd, 'cause of admission', 'Cause')] });
      });
    }

    var rank = { risk: 0, fix: 1, info: 2 };
    F = F.map(function (f, i) { f._i = i; return f; }).sort(function (a, b) { return rank[a.severity] - rank[b.severity] || a._i - b._i; });
    var nRisk = F.filter(function (f) { return f.severity === 'risk'; }).length;
    var nFix = F.filter(function (f) { return f.severity === 'fix'; }).length;
    var verdict = nRisk ? 'risk' : nFix ? 'fix' : 'go';

    var waterfall = [{ label: 'Billed', amount: billed }];
    if (npAmt) waterfall.push({ label: 'Items the policy does not pay for', amount: -npAmt });
    if (roomExcess) waterfall.push({ label: 'Room rent above the limit', amount: -roomExcess });
    if (subCut) waterfall.push({ label: 'Above the sub-limit', amount: -subCut });
    if (copayAmt) waterfall.push({ label: 'Co-payment', amount: -copayAmt });
    if (siCut) waterfall.push({ label: 'Above the sum insured', amount: -siCut });

    return { verdict: verdict, findings: F, waterfall: waterfall, billed: billed, payable: payable, atRisk: atRisk,
      nights: nights, nFix: nFix, nRisk: nRisk, patient: S.patient || B.patient || P.insured };
  }

  function fixListText(c, r) {
    var out = ['ClaimReady fix-list (prototype, synthetic data)', 'Patient: ' + c.patient, 'Procedure: ' + c.procedure,
      'Result: ' + r.verdict.toUpperCase(), 'Estimated payable: ' + inr(r.payable) + ' of ' + inr(r.billed) + ' billed' + (r.atRisk ? ' (at risk: waiting period)' : ''), ''];
    r.findings.forEach(function (f, i) {
      out.push((i + 1) + '. [' + f.severity.toUpperCase() + '] ' + f.title);
      out.push('   ' + f.detail);
      if (f.fix) out.push('   To do: ' + f.fix);
    });
    out.push('', 'An estimate from the documents provided. The insurer decides.');
    return out.join('\n');
  }

  function fieldCount(text) { return Object.keys(parseDoc(text).fields).length; }

  root.ClaimEngine = { check: check, parseDoc: parseDoc, fieldCount: fieldCount, inr: inr, fixListText: fixListText };
  if (typeof module !== 'undefined') module.exports = root.ClaimEngine;
})(typeof window !== 'undefined' ? window : globalThis);
