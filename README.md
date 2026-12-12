# ClaimReady

A claim check that runs at the hospital billing desk, before the insurer sees the claim.

Built for the Startup Series pitching competition (E-Cell IIT Madras). **Status: working prototype on synthetic data. No pilots, no customers, not for real claims.**

## What it does

Open a discharge, run the check, and ClaimReady reads three documents (policy, hospital bill, discharge summary). It then:

- marks the lines the insurer would query, in the documents themselves
- gives a Go, Fix or Risk result with a numbered fix-list (what to do, and which rule triggered it)
- estimates the payable amount, step by step
- records every check, edit and sign-off in an audit log

A person always signs off. The tool never writes to the claim.

The interface is a dark console. Running a check sweeps a beam down the document and lights the
flagged lines as it passes, then builds the result. Every animation is switched off under
`prefers-reduced-motion`.

## How it decides

Rules first, model second.

1. Documents are plain text in a fixed format (`Key: value` lines and `Item | Qty | Rate | Amount` rows).
2. Free text, such as a messy discharge note, is converted to that format by Claude (the **Read with AI** button). The converted text is shown, so a person can check it.
3. `app/engine.js` then applies explicit rules. The model never decides the payable amount.

Rules in the engine: names and dates agree across documents, age against date of birth, room days against nights stayed, diagnosis / doctor registration number / signature present, pre-authorisation for planned admissions, bill total against its lines, non-payable items, room rent above the daily limit, sub-limits, co-payment, sum insured, and waiting periods (with the accident exception).

## Run it

No build step. Open `app/index.html` in a browser.

- Fonts load from Google Fonts (Sora, Manrope, JetBrains Mono). Without a network the app falls back to system fonts.
- **Read with AI** and **Download fix-list** only appear inside the Claude artifact runtime. Everywhere else they are hidden and the rest works.

Tests (Node, no dependencies):

```
node tests/engine.test.js
```

## Sample cases

All people, hospitals, policies and amounts are made up.

| Case | Result | What it shows |
|---|---|---|
| Meera Kapoor, gallbladder surgery | Fix | Blank diagnosis, room rent ₹2,000 a day over the limit, ₹8,400 of non-payable items. ₹1,02,000 payable of ₹1,18,400 billed |
| Arjun Rao, cataract surgery | Go | Within the sub-limit, 10% co-pay applied, ₹34,200 payable |
| Sunita Verma, knee replacement | Risk | Inside the 24-month waiting period, plus name mismatch, missing pre-authorisation, bill total off by ₹2,000 |
| Rohit Sharma, appendicectomy | Needs AI reading | Free-text discharge note, converted before the rules can run |

## Limits

- The rules follow the sample policy text, not any real insurer's rulebook.
- Proportionate deduction is not modelled. The app says so when a policy uses it.
- Estimates come from the documents provided. The insurer decides.
- Real patient data needs consent and data-protection work (India's DPDP Act) before any pilot.

## Repository layout

```
app/    the prototype (index.html, style.css, engine.js, cases.js, app.js)
tests/  engine tests
deck/   source of the Round 1 pitch deck (Claude Slides project files)
docs/   video script
```

The deck is a 10-slide pitch. Its figures and sources are in each slide's speaker notes.
