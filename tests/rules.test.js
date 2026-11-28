// Run with: node tests/rules.test.js
const R = require('../app/rules.js');
let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('ok   -', name); } else { fail++; console.log('FAIL -', name); }
}
function talk(lines) {
  const s = R.newSession();
  let out = null;
  for (const l of lines) out = R.step(s, l);
  return { s, out };
}

// 1. सामान्य बातचीत: बच्चे को बुखार
let r = talk(['मेरे बच्चे को दो दिन से बुखार और खांसी है', 'नहीं', 'हाँ']);
check('Child result uses paediatrician', r.out.kind === 'result' && r.out.result.specKey === 'paediatric');
check('Fever in a young child is urgent', r.out.result.urgency === 'soon');
check('Doctor summary includes English content', r.out.result.slip.en.length > 3);

// 2. Emergency
check('Chest pain = emergency', talk(['सीने में दर्द है']).out.kind === 'emergency');
check('Romanized chest pain', talk(['mummy ko chest pain hai']).out.kind === 'emergency');
check('Pregnant patient with bleeding = emergency', talk(['मेरी पत्नी गर्भवती है और खून आ रहा है']).out.emergency.id === 'pregnancy');
check('Self-harm thoughts call 14416', talk(['मुझे मरने का मन करता है']).out.emergency.calls[0].num === '14416');
check('Unconscious patient = emergency', talk(['दादी बेहोश हो गईं']).out.kind === 'emergency');

// 3. बुजुर्ग का बुखार, Roman में
r = talk(['mere dada ko 3 din se bukhar hai', 'nahi', 'haan']);
check('Elderly patient with 3-day fever is urgent', r.out.kind === 'result' && r.out.result.urgency === 'soon');

// 4. Bhojpuri शब्द
r = talk(['कपार दुखाता']);
check('Regional headache phrase is recognized', r.s.symptoms.indexOf('headache') !== -1);

// 5. गलत मिलान से बचना
r = talk(['मुझे दुकान जाना है']);
check('Ear word is not matched inside shop', r.s.symptoms.length === 0 && r.out.kind === 'retry');

// 6. उम्र महीनों में
r = talk(['6 महीने का बच्चा, उल्टी है']);
check('6 months is age, not duration', r.s.age === 0.5 && r.s.days === null);

// 7. Follow-up सवाल
r = talk(['पेट दर्द है']);
check('Asks for duration when omitted', r.out.kind === 'followup' && r.s.stage === 'duration');
r = talk(['पेट दर्द है', 'तीन']);
check('Bare number is interpreted as days', r.s.days === 3);

// 8. गलत सुनने पर "नहीं" बोलने से दोबारा शुरू
r = talk(['बच्चे को बुखार है', 'दो दिन', 'नहीं', 'नहीं']);
check('No at confirmation restarts', r.out.kind === 'ask' && r.s.symptoms.length === 0);

// 9. खतरे का संकेत
r = talk(['बच्चे को दो दिन से बुखार है', 'हाँ']);
check('Yes to warning signs = emergency', r.out.kind === 'emergency');

// 10. नुक्ता और चंद्रबिंदु
check('Devanagari normalization is consistent', R.norm('साँस ख़ून') === R.norm('सांस खून'));
check('Devanagari digits are parsed', R.parseDuration(R.norm('३ दिन से'), false) === 3);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
