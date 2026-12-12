const E = require('../app/engine.js');
const C = require('../app/cases.js');
let bad = 0;
function ok(cond, msg) { if (!cond) { bad++; console.log('FAIL', msg); } else console.log('ok  ', msg); }
const by = {};
C.cases.forEach(c => { by[c.id] = c; });
const ids = r => r.findings.map(f => f.severity + ':' + f.id).join(', ');

let r = E.check(by.meera.texts);
console.log('meera', r.verdict, r.billed, r.payable, ids(r));
ok(r.verdict === 'fix' && r.billed === 118400 && r.payable === 102000, 'meera fix, 1,18,400 billed, 1,02,000 payable');
ok(r.findings.length === 3, 'meera exactly three findings');

r = E.check(by.arjun.texts);
console.log('arjun', r.verdict, r.billed, r.payable, ids(r));
ok(r.verdict === 'go' && r.payable === 34200, 'arjun go, 34,200 payable after 10% co-pay');

r = E.check(by.sunita.texts);
console.log('sunita', r.verdict, r.billed, r.payable, r.atRisk, ids(r));
ok(r.verdict === 'risk' && r.billed === 341500 && r.atRisk === 341500, 'sunita risk, 3,41,500 at risk');
ok(['waiting', 'preauth', 'total', 'names'].every(id => r.findings.some(f => f.id === id)), 'sunita has waiting, preauth, total, names');
ok(r.findings.length === 4, 'sunita exactly four findings');

r = E.check({ policy: by.rohit.texts.policy, bill: by.rohit.texts.bill, summary: C.rohitReference });
console.log('rohit(ref)', r.verdict, r.billed, r.payable, ids(r));
ok(r.verdict === 'go' && r.payable === 66500, 'rohit reference text is go, 66,500');

r = E.check(by.rohit.texts);
console.log('rohit(raw)', r.verdict, ids(r));
ok(r.findings.some(f => f.id === 'diagnosis'), 'raw free text is not silently accepted');

// fix-and-recheck: add a diagnosis to meera
const fixed = Object.assign({}, by.meera.texts, { summary: by.meera.texts.summary.replace('Diagnosis:', 'Diagnosis: Symptomatic cholelithiasis') });
r = E.check(fixed);
console.log('meera fixed', r.verdict, ids(r));
ok(r.findings.filter(f => f.severity === 'fix').length === 2, 'meera after adding diagnosis has two fix findings');
console.log(E.inr(118400), E.inr(8000), E.inr(341500), E.inr(999));
console.log(E.fixListText(by.meera, E.check(by.meera.texts)));
process.exit(bad ? 1 : 0);
