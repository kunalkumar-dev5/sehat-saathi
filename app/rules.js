/*
 * rules.js — Sehat Saathi's rules engine
 * बिना किसी API key के चलता है: सब कुछ नियमों (rules) पर टिका है।
 * पक्की safety के लिए emergency नियम AI पर नहीं छोड़े गए हैं।
 * Browser में window.SehatRules और Node में module.exports के रूप में मिलता है।
 */
(function (root) {
  'use strict';

  // ---------- 1. Text को एक जैसा बनाना ----------
  // नुक्ता हटाना, चंद्रबिंदु -> बिंदु, हिंदी अंकों को 0-9 में बदलना, छोटे अक्षर, punctuation हटाना
  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/\u093C/g, '')
      .replace(/\u0901/g, '\u0902')
      .replace(/[\u0966-\u096F]/g, function (d) { return String(d.charCodeAt(0) - 0x0966); })
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function N(arr) { return arr.map(norm); }

  // छोटे शब्द (<=4 अक्षर) पूरे शब्द की तरह मिलाए जाते हैं, ताकि "दुकान" में "कान" न मिले
  function hasAny(text, words) {
    var tokens = text.split(' ');
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w) continue;
      if (w.indexOf(' ') === -1 && w.length <= 4) {
        if (tokens.indexOf(w) !== -1) return true;
      } else if (text.indexOf(w) !== -1) return true;
    }
    return false;
  }

  // ---------- 2. Emergency नियम (सबसे पहले जाँचे जाते हैं) ----------
  var EMERGENCIES = [
    { id: 'chest', hi: 'सीने या छाती में दर्द', en: 'chest pain', words: N(['सीने में दर्द', 'सीने मे दर्द', 'छाती में दर्द', 'छाती मे दर्द', 'सीना दर्द', 'छाती दुखाता', 'सीना दुखाता', 'chest pain', 'seene me dard', 'seene mein dard', 'chhati me dard', 'chhati mein dard']) },
    { id: 'breath', hi: 'साँस लेने में गंभीर दिक्कत', en: 'severe difficulty breathing', words: N(['सांस नहीं', 'सांस फूल', 'सांस लेने में दिक्कत', 'सांस लेने में तकलीफ', 'सांस रुक', 'दम घुट', 'दम फूल', 'breathless', 'cant breathe', 'cannot breathe', 'saans nahi', 'saans phool', 'saans lene', 'dam ghut']) },
    { id: 'bleeding', hi: 'तेज़ ख़ून बहना', en: 'heavy bleeding', words: N(['बहुत खून', 'खून बंद नहीं', 'खून बह', 'heavy bleeding', 'bahut khoon', 'khoon beh', 'khoon nahi ruk']) },
    { id: 'faint', hi: 'बेहोशी', en: 'fainting or unconsciousness', words: N(['बेहोश', 'होश नहीं', 'behosh', 'hosh nahi', 'unconscious', 'fainted']) },
    { id: 'seizure', hi: 'दौरा या झटके', en: 'seizure or convulsions', words: N(['दौरा', 'मिर्गी', 'झटके', 'daura', 'seizure', 'mirgi']) },
    { id: 'stroke', hi: 'लकवे या स्ट्रोक के लक्षण', en: 'possible stroke symptoms', words: N(['चेहरा टेढ़ा', 'मुंह टेढ़ा', 'लकवा', 'बोल नहीं पा', 'स्ट्रोक', 'face drooping', 'lakwa', 'paralysis', 'stroke']) },
    { id: 'poison', hi: 'साँप का काटना या ज़हर', en: 'snake bite or poisoning', words: N(['सांप ने काट', 'सांप काट', 'ज़हर', 'जहर', 'कीटनाशक पी', 'snake bite', 'saanp ne kat', 'poison', 'zahar', 'jahar']) },
    { id: 'mental', hi: 'ख़ुद को नुक़सान पहुँचाने के विचार', en: 'thoughts of self-harm', words: N(['जान देना', 'मरने का मन', 'आत्महत्या', 'suicide', 'marne ka man', 'khud ko khatam']) }
  ];
  var PREG_WORDS = N(['गर्भवती', 'गर्भ', 'प्रेग्नेंट', 'प्रेगनेंट', 'pregnant', 'pregnancy', 'garbhvati', 'garbh']);
  var PREG_DANGER = N(['खून', 'khoon', 'bleeding', 'पानी निकल', 'तेज दर्द', 'tez dard', 'बेहोश']);

  function detectEmergency(rawNormText) {
    for (var i = 0; i < EMERGENCIES.length; i++) {
      if (hasAny(rawNormText, EMERGENCIES[i].words)) return { id: EMERGENCIES[i].id, hi: EMERGENCIES[i].hi, en: EMERGENCIES[i].en };
    }
    if (hasAny(rawNormText, PREG_WORDS) && hasAny(rawNormText, PREG_DANGER)) {
      return { id: 'pregnancy', hi: 'गर्भावस्था में ख़ून या तेज़ दर्द', en: 'bleeding or severe pain during pregnancy' };
    }
    return null;
  }

  // ---------- 3. लक्षण और डॉक्टर ----------
  var SPECIALISTS = {
    physician: { hi: 'सामान्य डॉक्टर (फिजिशियन)', en: 'General physician' },
    paediatric: { hi: 'बच्चों के डॉक्टर', en: 'Paediatrician' },
    gynae: { hi: 'महिला रोग विशेषज्ञ', en: 'Gynaecologist' },
    derm: { hi: 'चर्म रोग विशेषज्ञ', en: 'Dermatologist' },
    eye: { hi: 'आँखों के डॉक्टर', en: 'Eye doctor' },
    ent: { hi: 'कान-नाक-गला (ENT) डॉक्टर', en: 'ENT doctor' },
    ortho: { hi: 'हड्डी के डॉक्टर', en: 'Orthopaedic doctor' },
    dentist: { hi: 'दाँत के डॉक्टर', en: 'Dentist' }
  };

  // Bhojpuri / Maithili के कुछ शब्द भी जोड़े हैं (बोखार, कपार, दुखाता, दरद ...)
  var SYMPTOMS = [
    { id: 'fever', hi: 'बुखार', en: 'fever', spec: 'physician', words: N(['बुखार', 'बोखार', 'bukhar', 'bokhar', 'fever', 'बदन गरम', 'badan garam', 'तेज ताप']) },
    { id: 'cough', hi: 'खाँसी-जुकाम', en: 'cough / cold', spec: 'physician', words: N(['खांसी', 'खासी', 'khansi', 'khasi', 'cough', 'सर्दी', 'जुकाम', 'zukam', 'sardi', 'cold', 'बलगम', 'balgam']) },
    { id: 'throat', hi: 'गले की तकलीफ़', en: 'throat problem', spec: 'ent', words: N(['गला', 'गले', 'gala', 'gale', 'throat']) },
    { id: 'stomach', hi: 'पेट की तकलीफ़', en: 'stomach problem', spec: 'physician', words: N(['पेट', 'पेट दर्द', 'पेट दुखाता', 'pet dard', 'pet me', 'pet mein', 'stomach', 'दस्त', 'loose motion', 'dast', 'उल्टी', 'उलटी', 'ulti', 'vomit', 'मरोड़']) },
    { id: 'headache', hi: 'सिर दर्द', en: 'headache', spec: 'physician', words: N(['सिर दर्द', 'सर दर्द', 'सिरदर्द', 'सिर में दर्द', 'सर में दर्द', 'कपार', 'माथा दुखाता', 'sir dard', 'sar dard', 'headache', 'माइग्रेन']) },
    { id: 'bodyache', hi: 'बदन दर्द / कमज़ोरी', en: 'body ache / weakness', spec: 'physician', words: N(['बदन दर्द', 'शरीर दर्द', 'देह दुखाता', 'badan dard', 'body ache', 'body pain', 'कमजोरी', 'kamzori', 'weakness', 'थकान', 'thakan']) },
    { id: 'joint', hi: 'जोड़ों या कमर का दर्द', en: 'joint / back pain', spec: 'ortho', words: N(['जोड़ों', 'घुटने', 'कमर दर्द', 'कमर में दर्द', 'पीठ दर्द', 'kamar dard', 'peeth dard', 'ghutne', 'back pain', 'joint']) },
    { id: 'injury', hi: 'चोट', en: 'injury', spec: 'ortho', words: N(['चोट', 'chot', 'injury', 'हड्डी', 'fracture', 'मोच', 'moch', 'गिर गया', 'gir gaya']) },
    { id: 'skin', hi: 'त्वचा की तकलीफ़', en: 'skin problem', spec: 'derm', words: N(['खुजली', 'चकत्ते', 'दाने', 'फोड़ा', 'फुंसी', 'दाद', 'एलर्जी', 'khujli', 'rash', 'allergy', 'skin']) },
    { id: 'eye', hi: 'आँख की तकलीफ़', en: 'eye problem', spec: 'eye', words: N(['आंख', 'आंखों', 'aankh', 'ankh', 'eye', 'धुंधला', 'dhundhla', 'दिखाई नहीं']) },
    { id: 'ear', hi: 'कान की तकलीफ़', en: 'ear problem', spec: 'ent', words: N(['कान', 'kaan', 'ear', 'सुनाई नहीं']) },
    { id: 'tooth', hi: 'दाँत का दर्द', en: 'tooth problem', spec: 'dentist', words: N(['दांत', 'दांतों', 'dant', 'tooth']) },
    { id: 'urine', hi: 'पेशाब की तकलीफ़', en: 'urinary problem', spec: 'physician', words: N(['पेशाब', 'peshab', 'urine']) },
    { id: 'bpsugar', hi: 'शुगर / बीपी / चक्कर', en: 'sugar / BP / dizziness', spec: 'physician', words: N(['शुगर', 'sugar', 'bp', 'ब्लड प्रेशर', 'blood pressure', 'चक्कर', 'chakkar', 'dizzy']) },
    { id: 'women', hi: 'महिलाओं की तकलीफ़', en: "women's health issue", spec: 'gynae', words: N(['माहवारी', 'मासिक', 'पीरियड', 'mahwari', 'period', 'सफेद पानी']) }
  ];
  var SYM_BY_ID = {};
  SYMPTOMS.forEach(function (s) { SYM_BY_ID[s.id] = s; });

  var CHILD_WORDS = N(['बच्चा', 'बच्ची', 'बच्चे', 'बेटा', 'बेटी', 'शिशु', 'नवजात', 'bachcha', 'bachchi', 'bachche', 'bacha', 'beta', 'beti', 'child', 'baby', 'newborn']);
  var ELDER_WORDS = N(['बुजुर्ग', 'बूढ़ी', 'बूढ़े', 'बूढ़ा', 'दादी', 'दादा', 'नानी', 'नाना', 'bujurg', 'budhi', 'budha', 'dadi', 'dada', 'nani', 'nana', 'elderly']);

  // ---------- 4. संख्या, दिन और उम्र पहचानना ----------
  var NUMW = {};
  [[1, ['एक', 'ek', 'one']], [2, ['दो', 'do', 'two']], [3, ['तीन', 'teen', 'three']], [4, ['चार', 'char', 'four']],
   [5, ['पांच', 'पाँच', 'panch', 'paanch', 'five']], [6, ['छह', 'छः', 'chhe', 'six']], [7, ['सात', 'saat', 'seven']],
   [8, ['आठ', 'aath', 'eight']], [9, ['नौ', 'nau', 'nine']], [10, ['दस', 'das', 'ten']], [15, ['पंद्रह', 'pandrah']], [20, ['बीस', 'bees']]
  ].forEach(function (p) { p[1].forEach(function (w) { NUMW[norm(w)] = p[0]; }); });
  function toNum(tok) {
    if (/^\d+$/.test(tok)) return parseInt(tok, 10);
    return Object.prototype.hasOwnProperty.call(NUMW, tok) ? NUMW[tok] : null;
  }
  var U_DAY = N(['दिन', 'दिनों', 'din', 'dino', 'day', 'days']);
  var U_WEEK = N(['हफ्ते', 'हफ्ता', 'हफ्तों', 'सप्ताह', 'hafte', 'hafta', 'week', 'weeks']);
  var U_MONTH = N(['महीने', 'महीना', 'महीनों', 'mahine', 'mahina', 'month', 'months']);
  var U_YEAR = N(['साल', 'वर्ष', 'बरस', 'saal', 'sal', 'varsh', 'baras', 'year', 'years', 'yr']);
  var U_HOUR = N(['घंटे', 'ghante', 'hour', 'hours']);
  var AGE_AFTER = N(['का', 'की', 'ka', 'ki', 'old']);
  var SE_WORDS = N(['से', 'se', 'pehle', 'पहले']);

  // कितने दिन से तकलीफ़ है (दिनों में)। bare=true हो तो सिर्फ़ "तीन" भी चलेगा।
  function parseDuration(t, bare) {
    var tk = t.split(' ');
    for (var i = 0; i < tk.length - 1; i++) {
      var n = toNum(tk[i]);
      if (n === null) continue;
      var u = tk[i + 1], after = tk[i + 2];
      if (U_DAY.indexOf(u) !== -1) return n;
      if (U_WEEK.indexOf(u) !== -1) return n * 7;
      if (U_HOUR.indexOf(u) !== -1) return 0;
      if (U_MONTH.indexOf(u) !== -1 && AGE_AFTER.indexOf(after) === -1) return n * 30;
      if (U_YEAR.indexOf(u) !== -1 && SE_WORDS.indexOf(after) !== -1) return n * 365;
    }
    if (hasAny(t, N(['हफ्ते भर', 'हफ्ता भर', 'hafte bhar', 'hafta bhar']))) return 7;
    if (hasAny(t, N(['परसों', 'parson']))) return 2;
    if (hasAny(t, N(['कल से', 'kal se']))) return 1;
    if (hasAny(t, N(['आज से', 'aaj se', 'आज सुबह', 'aaj subah']))) return 0;
    if (bare && tk.length <= 2 && toNum(tk[0]) !== null) return toNum(tk[0]);
    return null;
  }

  // उम्र (सालों में; महीनों वाले बच्चे के लिए दशमलव)
  function parseAge(t, bare) {
    var tk = t.split(' ');
    for (var i = 0; i < tk.length - 1; i++) {
      var n = toNum(tk[i]);
      if (n === null) continue;
      var u = tk[i + 1], after = tk[i + 2];
      if (U_YEAR.indexOf(u) !== -1 && SE_WORDS.indexOf(after) === -1 && n <= 110) return n;
      if (U_MONTH.indexOf(u) !== -1 && (bare || AGE_AFTER.indexOf(after) !== -1) && n <= 36) return n / 12;
    }
    if (bare && tk.length <= 2 && toNum(tk[0]) !== null && toNum(tk[0]) <= 110) return toNum(tk[0]);
    return null;
  }

  // ---------- 5. हाँ / नहीं ----------
  var NO_WORDS = N(['नहीं', 'नही', 'nahi', 'nahin', 'no', 'ना', 'galat', 'गलत', 'nope']);
  var YES_WORDS = N(['हां', 'हाँ', 'ha', 'haan', 'han', 'ji', 'जी', 'yes', 'yeah', 'सही', 'sahi', 'ठीक', 'theek', 'thik', 'बिल्कुल', 'bilkul']);
  function yesNo(t) {
    var tk = t.split(' ');
    for (var i = 0; i < tk.length; i++) if (NO_WORDS.indexOf(tk[i]) !== -1) return 'no';
    for (var j = 0; j < tk.length; j++) if (YES_WORDS.indexOf(tk[j]) !== -1) return 'yes';
    return null;
  }

  // ---------- 6. बोले जाने वाले संदेश ----------
  var MSG = {
    greeting: 'Hello, I am Sehat Saathi. Please tell me who has a concern and what it is. For example: My child has had a fever for two days.',
    silence: 'I did not hear anything. Please try again.',
    notUnderstood: 'I could not understand that clearly. Please describe it simply, for example: My grandmother has had a fever for three days.',
    giveUp: 'I am having trouble understanding. You can type below or speak with a community health worker or nearby health center.',
    askDuration: 'How many days have you had this problem?',
    askAge: 'What is the patient’s age?',
    askDanger: 'Are there any warning signs such as trouble breathing, fainting, severe pain, bleeding, or seizures? Please say yes or no.',
    again: 'Okay, please tell me again. Who has what problem?',
    emergency: 'This may be an emergency. Call 108 now and do not leave the patient alone.',
    mental: 'You are not alone. Go to someone you trust now and call 14416 or 112.',
    disclaimer: 'This is guidance only and is not a substitute for a doctor.'
  };

  function ageHi(a) { return a < 1 ? Math.max(1, Math.round(a * 12)) + ' महीने' : Math.round(a) + ' साल'; }
  function ageEn(a) { return a < 1 ? Math.max(1, Math.round(a * 12)) + ' months' : Math.round(a) + ' years'; }
  function durHi(d) {
    if (d === 0) return 'आज से';
    if (d < 30) return d + ' दिन से';
    if (d < 365) return Math.round(d / 30) + ' महीने से';
    return Math.round(d / 365) + ' साल से';
  }
  function durEn(d) {
    if (d === 0) return 'since today';
    if (d < 30) return d + ' day(s)';
    if (d < 365) return Math.round(d / 30) + ' month(s)';
    return Math.round(d / 365) + ' year(s)';
  }

  // ---------- 7. बातचीत की स्थिति (session) ----------
  function newSession() {
    return { stage: 'ask', raw: '', symptoms: [], days: null, age: null, child: false, elderly: false,
      pregnant: false, danger: null, tries: 0, askedDuration: false, askedAge: false, askedDanger: false, dangerRetry: false };
  }
  function resetFacts(s) {
    var fresh = newSession();
    Object.keys(fresh).forEach(function (k) { s[k] = fresh[k]; });
  }

  function absorb(s, t, mode) {
    SYMPTOMS.forEach(function (sym) {
      if (hasAny(t, sym.words) && s.symptoms.indexOf(sym.id) === -1) s.symptoms.push(sym.id);
    });
    if (hasAny(t, CHILD_WORDS)) s.child = true;
    if (hasAny(t, ELDER_WORDS)) s.elderly = true;
    if (hasAny(t, PREG_WORDS)) s.pregnant = true;
    if (s.days === null) { var d = parseDuration(t, mode === 'duration'); if (d !== null) s.days = d; }
    if (s.age === null) { var a = parseAge(t, mode === 'age'); if (a !== null) s.age = a; }
  }

  function isChild(s) { return s.child || (s.age !== null && s.age < 12); }
  function isElder(s) { return s.elderly || (s.age !== null && s.age >= 60); }

  function confirmText(s) {
    var who = isChild(s) ? 'Child' : isElder(s) ? 'Elderly person' : 'Patient';
    if (s.age !== null) who += ', ' + ageEn(s.age);
    var names = s.symptoms.map(function (id) { return SYM_BY_ID[id].en; });
    if (s.pregnant) names.push('pregnancy-related concern');
    var txt = 'I heard: ' + who + ', ' + names.join(' and ');
    if (s.days !== null) txt += ', ' + durEn(s.days);
    return txt + '. Is this correct? Say yes or no.';
  }

  function emergencyReply(em) {
    var mental = em.id === 'mental';
    return {
      kind: 'emergency',
      say: mental ? MSG.mental : MSG.emergency,
      emergency: {
        id: em.id, hi: em.hi,
        calls: mental
          ? [{ num: '14416', label: 'Tele-MANAS mental health support' }, { num: '112', label: 'Emergency 112' }]
          : [{ num: '108', label: 'Ambulance 108' }, { num: '112', label: 'Emergency 112' }]
      }
    };
  }

  // ---------- 8. नतीजा: कौन सा डॉक्टर, कितनी जल्दी, क्या ले जाएँ, पर्ची ----------
  function pickSpecialist(s) {
    if (s.pregnant) return 'gynae';
    var syms = s.symptoms.map(function (id) { return SYM_BY_ID[id]; });
    var spec = 'physician';
    if (s.symptoms.indexOf('fever') === -1) {
      var special = syms.filter(function (x) { return x.spec !== 'physician'; })[0];
      if (special) spec = special.spec;
    }
    if (spec === 'physician' && isChild(s)) spec = 'paediatric';
    return spec;
  }

  function pickUrgency(s) {
    var has = function (id) { return s.symptoms.indexOf(id) !== -1; };
    var young = (s.age !== null && s.age < 5) || (s.child && s.age === null);
    if (s.pregnant || has('injury')) return 'soon';
    if (s.days !== null && s.days >= 7) return 'soon';
    if (has('fever') && s.days !== null && s.days >= 3) return 'soon';
    if (young && (has('fever') || has('stomach'))) return 'soon';
    if (isElder(s) && (has('fever') || has('cough') || has('stomach') || has('bpsugar'))) return 'soon';
    return 'routine';
  }

  function buildResult(s) {
    var specKey = pickSpecialist(s);
    var urgency = pickUrgency(s);
    var carry = ['Aadhaar card', 'Ayushman or ration card', 'Previous prescriptions and reports', 'Current medicines'];
    if (isChild(s)) carry.push('Vaccination card');
    if (s.pregnant) carry.push('MCP card (mother-child protection card)');
    var facility = urgency === 'soon'
      ? 'Visit a government hospital or CHC today or tomorrow. Do not delay.'
      : 'First visit a nearby government primary health center (PHC), or consult a community health worker.';
    var names = s.symptoms.map(function (id) { return SYM_BY_ID[id]; });
    var patientEn = s.age !== null ? ageEn(s.age) : isChild(s) ? 'Child (age not given)' : isElder(s) ? 'Elderly (age not given)' : 'Age not given';
    var complaintsEn = names.map(function (x) { return x.en; });
    if (s.pregnant) complaintsEn.push('pregnancy-related');
    var slip = {
      en: ['Patient: ' + patientEn,
        'Complaints: ' + complaintsEn.join(', '),
        'Duration: ' + (s.days !== null ? durEn(s.days) : 'not told'),
        'Danger signs reported: ' + (s.danger === 'none' ? 'none' : 'not asked'),
        'Suggested: ' + SPECIALISTS[specKey].en + ' (' + (urgency === 'soon' ? 'see within a day or two' : 'routine visit') + ')',
        'Note: Spoken summary by a voice assistant. This is not a diagnosis.'],
      hi: []
    };
    var say = 'Okay. You should see a ' + SPECIALISTS[specKey].en + '. ' + facility +
      ' Take with you: ' + carry.slice(0, 3).join(', ') + '. I have created a summary for the doctor. ' + MSG.disclaimer;
    return { kind: 'result', say: say, result: { urgency: urgency, specKey: specKey, spec: SPECIALISTS[specKey], facility: facility, carry: carry, slip: slip } };
  }

  // ---------- 9. बातचीत आगे बढ़ाना ----------
  function advance(s) {
    var hasComplaint = s.symptoms.length > 0 || s.pregnant;
    if (!hasComplaint) {
      s.tries++;
      s.stage = 'ask';
      if (s.tries >= 2) { s.tries = 0; return { kind: 'retry', say: MSG.giveUp }; }
      return { kind: 'retry', say: MSG.notUnderstood };
    }
    if (s.days === null && !s.askedDuration) { s.askedDuration = true; s.stage = 'duration'; return { kind: 'followup', say: MSG.askDuration }; }
    if (s.age === null && !s.child && !s.elderly && !s.askedAge) { s.askedAge = true; s.stage = 'age'; return { kind: 'followup', say: MSG.askAge }; }
    if (!s.danger && !s.askedDanger) { s.askedDanger = true; s.stage = 'danger'; return { kind: 'followup', say: MSG.askDanger }; }
    s.stage = 'confirm';
    return { kind: 'confirm', say: confirmText(s) };
  }

  function step(s, text) {
    var t = norm(text);
    if (!t) return { kind: 'retry', say: MSG.silence };
    s.raw += ' ' + t;

    // सुरक्षा सबसे पहले: हर बार, पूरी बातचीत पर
    var em = detectEmergency(s.raw);
    if (em) { s.stage = 'done'; return emergencyReply(em); }
    if (s.stage === 'done') return { kind: 'done', say: MSG.again };

    if (s.stage === 'confirm') {
      var yn = yesNo(t);
      if (yn === 'yes') { s.stage = 'done'; return buildResult(s); }
      if (yn === 'no') { resetFacts(s); return { kind: 'ask', say: MSG.again }; }
      return { kind: 'confirm', say: 'I could not tell whether that was yes or no. ' + confirmText(s) };
    }

    if (s.stage === 'danger') {
      var d = yesNo(t);
      if (d === 'yes') { s.stage = 'done'; return emergencyReply({ id: 'danger', hi: 'ख़तरे का कोई संकेत', en: 'a reported warning sign' }); }
      if (d === null && !s.dangerRetry) { s.dangerRetry = true; return { kind: 'followup', say: MSG.askDanger }; }
      s.danger = 'none';
      absorb(s, t, 'free');
      return advance(s);
    }

    absorb(s, t, s.stage === 'duration' ? 'duration' : s.stage === 'age' ? 'age' : 'free');
    return advance(s);
  }

  var api = { norm: norm, newSession: newSession, step: step, detectEmergency: detectEmergency,
    parseDuration: parseDuration, parseAge: parseAge, yesNo: yesNo, MSG: MSG, SPECIALISTS: SPECIALISTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SehatRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
