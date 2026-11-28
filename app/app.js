/*
 * app.js — microphone, voice responses, and screen output.
 * Uses the browser's built-in speech recognition and text-to-speech features.
 * Chrome provides the best experience and speech recognition requires internet access.
 * The typing box remains available if the microphone does not work.
 */
(function () {
  'use strict';

  var R = window.SehatRules;
  var D = window.SehatData;
  var $ = function (id) { return document.getElementById(id); };

  var el = {
    assistant: $('assistant'), heard: $('heard'), mic: $('mic'), status: $('status'),
    typed: $('typed'), typedInput: $('typedInput'), lang: $('lang'),
    emergency: $('emergency'), emergencyWhy: $('emergencyWhy'), emergencyCalls: $('emergencyCalls'),
    result: $('result'), urgency: $('urgency'), specialist: $('specialist'), facility: $('facility'),
    carry: $('carry'), places: $('places'), placesNote: $('placesNote'),
    slipHi: $('slipHi'), slipEn: $('slipEn')
  };

  var T = {
    listening: 'Listening... Please speak',
    tapMic: 'Press the large button to speak',
    noSR: 'Speech recognition is unavailable in this browser. Use Chrome or type your concern below.',
    denied: 'Microphone permission was not granted. Allow it or type your concern below.',
    network: 'Internet access is required for speech recognition. You can also type below.',
    silenceStop: 'Nothing was heard. Press the button and try again.'
  };

  var session = R.newSession();
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var canSpeak = 'speechSynthesis' in window;
  var recog = null, listening = false, silenceCount = 0, lastError = '';
  var lastSlipText = '';

  // ---------- Text-to-speech ----------
  function pickVoice() {
    var voices = canSpeak ? window.speechSynthesis.getVoices() : [];
    var language = el.lang.value.toLowerCase().split('-')[0];
    for (var i = 0; i < voices.length; i++) if (voices[i].lang && voices[i].lang.toLowerCase().indexOf(language) === 0) return voices[i];
    return null;
  }
  function speak(text, done) {
    if (!canSpeak) { if (done) done(); return; }
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = el.lang.value;
    u.rate = 0.9;
    var v = pickVoice();
    if (v) u.voice = v;
    var finished = false;
    function finish() { if (!finished) { finished = true; if (done) done(); } }
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
  }

  // ---------- Speech recognition ----------
  function setListeningUI(on) {
    listening = on;
    el.mic.setAttribute('aria-pressed', on ? 'true' : 'false');
    el.mic.setAttribute('aria-label', on ? 'Stop listening' : 'Press to speak');
    if (on) el.status.textContent = T.listening;
  }

  function startListening() {
    if (!SR) { el.status.textContent = T.noSR; return; }
    if (listening) return;
    if (canSpeak) window.speechSynthesis.cancel();
    var finalText = '';
    lastError = '';
    recog = new SR();
    recog.lang = el.lang.value;
    recog.interimResults = true;
    recog.continuous = false;
    recog.maxAlternatives = 1;
    recog.onstart = function () { setListeningUI(true); };
    recog.onresult = function (e) {
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      el.heard.textContent = (finalText + interim).trim();
    };
    recog.onerror = function (e) { lastError = e.error || ''; };
    recog.onend = function () {
      setListeningUI(false);
      if (finalText.trim()) { silenceCount = 0; respond(finalText.trim()); }
      else handleSilence();
    };
    try { recog.start(); } catch (err) { setListeningUI(false); }
  }

  function handleSilence() {
    if (lastError === 'not-allowed' || lastError === 'service-not-allowed') { el.status.textContent = T.denied; return; }
    if (lastError === 'network') { el.status.textContent = T.network; return; }
    if (lastError === 'aborted') { el.status.textContent = T.tapMic; return; }
    if (silenceCount < 1) {
      silenceCount++;
      say(R.MSG.silence, true);
    } else {
      silenceCount = 0;
      el.status.textContent = T.silenceStop;
    }
  }

  // ---------- Display and speak responses ----------
  function say(text, listenAfter) {
    el.assistant.textContent = text;
    speak(text, function () { if (listenAfter) startListening(); });
  }

  function hidePanels() { el.emergency.hidden = true; el.result.hidden = true; }

  function respond(text) {
    el.heard.textContent = text;
    var out = R.step(session, text);
    hidePanels();
    if (out.kind === 'emergency') { showEmergency(out.emergency); say(out.say, false); return; }
    if (out.kind === 'result') { showResult(out.result); say(out.say, false); return; }
    el.status.textContent = T.tapMic;
    say(out.say, true); // Start listening again after a question
  }

  function showEmergency(em) {
    el.emergencyWhy.textContent = 'This warning sign was detected: ' + em.en + '.';
    el.emergencyCalls.textContent = '';
    em.calls.forEach(function (c) {
      var a = document.createElement('a');
      a.href = 'tel:' + c.num;
      a.textContent = 'Call: ' + c.label;
      el.emergencyCalls.appendChild(a);
    });
    el.emergency.hidden = false;
    el.emergency.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function fillList(ul, items, fmt) {
    ul.textContent = '';
    items.forEach(function (it) {
      var li = document.createElement('li');
      li.textContent = fmt ? fmt(it) : it;
      ul.appendChild(li);
    });
  }

  function fillSlip(box, lines) {
    box.textContent = '';
    lines.forEach(function (l) {
      var p = document.createElement('p');
      p.textContent = l;
      box.appendChild(p);
    });
  }

  function showResult(res) {
    el.urgency.textContent = res.urgency === 'soon' ? 'See a doctor soon (today or tomorrow)' : 'Routine: first visit a nearby health center';
    el.urgency.className = 'badge ' + res.urgency;
    el.specialist.textContent = 'See a ' + res.spec.en;
    el.facility.textContent = res.facility;
    fillList(el.carry, res.carry);
    fillList(el.places, res.urgency === 'soon' ? D.soon : D.routine, function (p) { return p.name + ' (' + p.type + ')'; });
    el.placesNote.textContent = D.note;
    el.slipHi.textContent = '';
    fillSlip(el.slipEn, res.slip.en);
    lastSlipText = res.slip.en.join('\n');
    el.result.hidden = false;
    el.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function restart() {
    if (canSpeak) window.speechSynthesis.cancel();
    if (recog && listening) { try { recog.abort(); } catch (e) { /* ignore */ } }
    session = R.newSession();
    hidePanels();
    el.heard.textContent = '';
    el.assistant.textContent = R.MSG.greeting;
    el.status.textContent = T.tapMic;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Buttons and text box ----------
  el.mic.addEventListener('click', function () {
    if (listening) { try { recog.stop(); } catch (e) { /* ignore */ } return; }
    startListening();
  });
  el.typed.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = el.typedInput.value.trim();
    if (!v) return;
    el.typedInput.value = '';
    respond(v);
  });
  $('restart').addEventListener('click', restart);
  $('restartEm').addEventListener('click', restart);
  $('readSlip').addEventListener('click', function () { speak(lastSlipText.replace(/\n/g, '. ')); });
  $('printSlip').addEventListener('click', function () { window.print(); });
  $('copySlip').addEventListener('click', function () {
    var btn = $('copySlip');
    function ok() { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy'; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastSlipText).then(ok);
    else ok();
  });

  if (canSpeak) window.speechSynthesis.onvoiceschanged = function () { /* Voices loaded */ };

  // Start
  el.assistant.textContent = R.MSG.greeting;
  if (!SR) el.status.textContent = T.noSR;
})();
