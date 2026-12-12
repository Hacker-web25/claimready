/* Synthetic sample cases. Every name, number and hospital here is made up. */
(function (root) {
  'use strict';
  var j = function (a) { return a.join('\n'); };

  var policyBase = function (o) {
    return j([
      'HEALTH POLICY SCHEDULE (SYNTHETIC SAMPLE)',
      'Policy name: ' + o.name,
      'Policy number: ' + o.no,
      'Insured: ' + o.insured,
      'Date of birth: ' + o.dob,
      'Policy start date: ' + o.start,
      'Sum insured: Rs ' + o.si,
      'Room rent limit: Rs ' + o.room + ' per day',
      'Proportionate deduction: No',
      'Co-payment: ' + o.copay + '%',
      'Waiting period, pre-existing conditions: 36 months',
      'Waiting period, joint replacement: 24 months',
      'Waiting period, cataract: 24 months',
      'Waiting period exceptions: accidents',
      'Sub-limit, cataract: Rs 40,000 per eye',
      'Pre-authorisation: required for planned admissions',
      'Non-payable items: gloves, face masks, shoe covers, disposable caps, admission kit, registration charges'
    ]);
  };

  var cases = [
    {
      id: 'meera',
      patient: 'Meera Kapoor',
      procedure: 'Laparoscopic cholecystectomy',
      hospital: 'Lakshmi Memorial Hospital, Pune',
      blurb: 'Gallbladder surgery. Fixable problems.',
      texts: {
        policy: policyBase({ name: 'Shield Care Plus', no: 'SCP-2291-77', insured: 'Meera Kapoor', dob: '14-Mar-1968', start: '01-Apr-2021', si: '5,00,000', room: '4,000', copay: 0 }),
        bill: j([
          'FINAL BILL (SYNTHETIC SAMPLE)',
          'Hospital: Lakshmi Memorial Hospital, Pune',
          'Bill no: LMH/26/118203',
          'Patient: Meera Kapoor',
          'Date of admission: 03-Nov-2026',
          'Date of discharge: 07-Nov-2026',
          'Room category: Private',
          'Item | Qty | Rate | Amount',
          'Room rent (private) | 4 | 6,000 | 24,000',
          'Surgeon fee | 1 | 28,000 | 28,000',
          'Anaesthetist fee | 1 | 9,000 | 9,000',
          'Operation theatre charges | 1 | 16,000 | 16,000',
          'OT consumables (gloves, face masks, shoe covers) | 1 | 8,400 | 8,400',
          'Medicines and pharmacy | 1 | 12,500 | 12,500',
          'Investigations (blood tests, ultrasound) | 1 | 9,500 | 9,500',
          'Nursing and visiting doctor | 4 | 2,750 | 11,000',
          'Total billed: 1,18,400'
        ]),
        summary: j([
          'DISCHARGE SUMMARY (SYNTHETIC SAMPLE)',
          'Hospital: Lakshmi Memorial Hospital, Pune',
          'Patient: Meera Kapoor',
          'Age: 58',
          'Sex: F',
          'Date of admission: 03-Nov-2026',
          'Date of discharge: 07-Nov-2026',
          'Admission type: Planned',
          'Pre-authorisation reference: PA-44821',
          'Diagnosis:',
          'Procedure: Laparoscopic cholecystectomy',
          'Treating doctor: Dr R. Menon',
          'Doctor registration no: MH-77421',
          'Doctor signature: Yes',
          'Hospital course: Uneventful. Discharged in stable condition on oral medication.'
        ])
      }
    },
    {
      id: 'arjun',
      patient: 'Arjun Rao',
      procedure: 'Cataract surgery, left eye',
      hospital: 'Netra Eye Hospital, Hyderabad',
      blurb: 'Day-care cataract surgery. Clean claim.',
      texts: {
        policy: policyBase({ name: 'Senior Secure', no: 'SSE-5530-19', insured: 'Arjun Rao', dob: '02-Sep-1962', start: '10-Jun-2019', si: '3,00,000', room: '3,500', copay: 10 }),
        bill: j([
          'FINAL BILL (SYNTHETIC SAMPLE)',
          'Hospital: Netra Eye Hospital, Hyderabad',
          'Bill no: NEH/26/30418',
          'Patient: Arjun Rao',
          'Date of admission: 12-Oct-2026',
          'Date of discharge: 12-Oct-2026',
          'Room category: Day care',
          'Item | Qty | Rate | Amount',
          'Surgeon fee | 1 | 12,000 | 12,000',
          'Operation theatre charges | 1 | 6,000 | 6,000',
          'Intraocular lens (foldable) | 1 | 11,000 | 11,000',
          'Medicines and eye drops | 1 | 3,000 | 3,000',
          'Investigations | 1 | 2,500 | 2,500',
          'Hospital day-care charges | 1 | 3,500 | 3,500',
          'Total billed: 38,000'
        ]),
        summary: j([
          'DISCHARGE SUMMARY (SYNTHETIC SAMPLE)',
          'Hospital: Netra Eye Hospital, Hyderabad',
          'Patient: Arjun Rao',
          'Age: 64',
          'Sex: M',
          'Date of admission: 12-Oct-2026',
          'Date of discharge: 12-Oct-2026',
          'Admission type: Planned',
          'Pre-authorisation reference: PA-51907',
          'Diagnosis: Senile cataract, left eye',
          'Procedure: Phacoemulsification with foldable IOL, left eye',
          'Treating doctor: Dr S. Iyer',
          'Doctor registration no: TS-30876',
          'Doctor signature: Yes',
          'Hospital course: Day-care procedure. Discharged the same evening with eye drops.'
        ])
      }
    },
    {
      id: 'sunita',
      patient: 'Sunita Verma',
      procedure: 'Total knee replacement, right',
      hospital: 'Sunrise Orthopaedic Hospital, Jaipur',
      blurb: 'Knee replacement. Likely rejection.',
      texts: {
        policy: policyBase({ name: 'Family Health Shield', no: 'FHS-7710-02', insured: 'Sunita Verma', dob: '21-Feb-1965', start: '15-Jan-2025', si: '5,00,000', room: '5,000', copay: 0 }),
        bill: j([
          'FINAL BILL (SYNTHETIC SAMPLE)',
          'Hospital: Sunrise Orthopaedic Hospital, Jaipur',
          'Bill no: SOH/26/09977',
          'Patient: Sunita Varma',
          'Date of admission: 20-Nov-2026',
          'Date of discharge: 25-Nov-2026',
          'Room category: Semi-private',
          'Item | Qty | Rate | Amount',
          'Room rent (semi-private) | 5 | 3,500 | 17,500',
          'Surgeon fee | 1 | 65,000 | 65,000',
          'Anaesthetist fee | 1 | 15,000 | 15,000',
          'Operation theatre charges | 1 | 30,000 | 30,000',
          'Knee implant (cobalt-chrome), right | 1 | 1,45,000 | 1,45,000',
          'Medicines and pharmacy | 1 | 28,000 | 28,000',
          'Investigations | 1 | 14,000 | 14,000',
          'Physiotherapy | 5 | 2,400 | 12,000',
          'Nursing and visiting doctor | 5 | 3,000 | 15,000',
          'Total billed: 3,43,500'
        ]),
        summary: j([
          'DISCHARGE SUMMARY (SYNTHETIC SAMPLE)',
          'Hospital: Sunrise Orthopaedic Hospital, Jaipur',
          'Patient: Sunita Verma',
          'Age: 61',
          'Sex: F',
          'Date of admission: 20-Nov-2026',
          'Date of discharge: 25-Nov-2026',
          'Admission type: Planned',
          'Pre-authorisation reference:',
          'Diagnosis: Primary osteoarthritis, right knee',
          'Procedure: Total knee replacement, right',
          'Cause of admission: Degenerative osteoarthritis',
          'Treating doctor: Dr A. Khanna',
          'Doctor registration no: RJ-20418',
          'Doctor signature: Yes',
          'Hospital course: Uneventful. Mobilised with walker on day 2.'
        ])
      }
    },
    {
      id: 'rohit',
      patient: 'Rohit Sharma',
      procedure: 'Laparoscopic appendicectomy',
      hospital: 'Lakshmi Memorial Hospital, Pune',
      blurb: 'Free-text discharge note. Use Read with AI.',
      needsAI: true,
      texts: {
        policy: policyBase({ name: 'Shield Care Plus', no: 'SCP-8842-31', insured: 'Rohit Sharma', dob: '05-Jul-1991', start: '20-Aug-2022', si: '5,00,000', room: '3,000', copay: 0 }),
        bill: j([
          'FINAL BILL (SYNTHETIC SAMPLE)',
          'Hospital: Lakshmi Memorial Hospital, Pune',
          'Bill no: LMH/26/118377',
          'Patient: Rohit Sharma',
          'Date of admission: 09-Nov-2026',
          'Date of discharge: 11-Nov-2026',
          'Room category: Semi-private',
          'Item | Qty | Rate | Amount',
          'Room rent (semi-private) | 2 | 3,000 | 6,000',
          'Surgeon fee | 1 | 22,000 | 22,000',
          'Anaesthetist fee | 1 | 7,000 | 7,000',
          'Operation theatre charges | 1 | 12,000 | 12,000',
          'Medicines and pharmacy | 1 | 9,500 | 9,500',
          'Investigations | 1 | 6,500 | 6,500',
          'Nursing and visiting doctor | 2 | 1,750 | 3,500',
          'Total billed: 66,500'
        ]),
        summary: j([
          'Lakshmi Memorial Hospital Pune - discharge note',
          '',
          'Pt Rohit Sharma 35 yrs male admitted thru casualty on 9th Nov 2026 with pain RIF x 2 days.',
          'USG s/o acute appendicitis. Taken up for lap appendicectomy same day under GA.',
          'Post-op uneventful, tolerating orals. Discharged on 11/11/2026, stable.',
          'Advised oral antibiotics 5 days, review after 1 week.',
          'Dr Neha Kulkarni MS (Reg MH-66120), signed.'
        ])
      }
    }
  ];

  /* Reference conversion of the free-text note, used only by the Node test. */
  var rohitReference = j([
    'DISCHARGE SUMMARY',
    'Hospital: Lakshmi Memorial Hospital, Pune',
    'Patient: Rohit Sharma',
    'Age: 35',
    'Sex: M',
    'Date of admission: 09-Nov-2026',
    'Date of discharge: 11-Nov-2026',
    'Admission type: Emergency',
    'Pre-authorisation reference:',
    'Diagnosis: Acute appendicitis',
    'Procedure: Laparoscopic appendicectomy',
    'Cause of admission: Pain in right iliac fossa for 2 days',
    'Treating doctor: Dr Neha Kulkarni',
    'Doctor registration no: MH-66120',
    'Doctor signature: Yes'
  ]);

  root.ClaimCases = { cases: cases, rohitReference: rohitReference };
  if (typeof module !== 'undefined') module.exports = root.ClaimCases;
})(typeof window !== 'undefined' ? window : globalThis);
