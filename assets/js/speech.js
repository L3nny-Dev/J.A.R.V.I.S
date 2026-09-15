/* ============================================================
   J.A.R.V.I.S — speech: TTS voices + speech recognition
   ============================================================ */
'use strict';

const Speech = (() => {

  /* ================= TTS =================
     Note: the *actual* film voice (Paul Bettany's performance) is
     copyrighted material and cannot be reproduced. Instead we use
     free British male voices that evoke the JARVIS character:
       • "Brian" — StreamElements free TTS (no key needed)
       • "Google UK English Male" and other system voices via
         the browser's built-in SpeechSynthesis API.
     ====================================== */

  const PROVIDERS = {
    brian: {
      id: 'brian',
      label: 'Brian — British (JARVIS-style) ★ recommended',
      kind: 'remote'
    },
    system: {
      id: 'system',
      label: 'Browser voice: ',
      kind: 'system'
    }
  };

  let settings = {
    provider: 'brian',
    systemVoice: null,   // voice URI
    rate: 1,
    enabled: true
  };

  const state = {
    speaking: false,
    audio: null,          // current <audio> (brian)
    utterance: null       // current utterance (system)
  };

  /* ---------- voice catalogue ---------- */
  function listSystemVoices() {
    if (!('speechSynthesis' in window)) return [];
    return window.speechSynthesis.getVoices();
  }

  function pickDefaultSystemVoice() {
    const vs = listSystemVoices();
    if (!vs.length) return null;
    const rank = v => {
      const n = v.name.toLowerCase();
      let s = 0;
      if (n.includes('uk english male')) s += 10;
      else if (n.includes('daniel') || n.includes('arthur')) s += 8;     // macOS/iOS British males
      else if (n.includes('google') && n.includes('male')) s += 5;
      if (v.lang && v.lang.toLowerCase().startsWith('en-gb')) s += 4;
      if (/en(?!-)/i.test(v.lang)) s += 2;
      return s;
    };
    return vs.slice().sort((a, b) => rank(b) - rank(a))[0];
  }

  /* ---------- brian (StreamElements free TTS) ---------- */
  function speakBrian(text, onStart, onEnd) {
    const url = 'https://api.streamelements.com/kappa/v2/speech?voice=Brian&text=' +
      encodeURIComponent(text);
    const a = new Audio(url);
    a.preload = 'auto';
    state.audio = a;
    let started = false;
    a.addEventListener('playing', () => { if (!started) { started = true; onStart && onStart(); } });
    a.addEventListener('ended', () => finishBrian(onEnd));
    a.addEventListener('error', () => {
      // remote TTS unreachable → fall back to system voice
      if (!started) {
        state.audio = null;
        console.warn('[JARVIS] Brian TTS unavailable, falling back to browser voice.');
        speakSystem(text, onStart, onEnd);
      } else finishBrian(onEnd);
    });
    a.play().catch(() => {
      if (!started) { state.audio = null; speakSystem(text, onStart, onEnd); }
      else finishBrian(onEnd);
    });
    // hard timeout guard (very long replies)
    setTimeout(() => { if (state.audio === a && !a.ended && started) finishBrian(onEnd); }, 120000);
  }
  function finishBrian(onEnd) {
    if (state.audio) { try { state.audio.pause(); } catch (e) {} state.audio = null; }
    state.speaking = false;
    onEnd && onEnd();
  }

  /* ---------- system voice (browser SpeechSynthesis) ---------- */
  function speakSystem(text, onStart, onEnd) {
    if (!('speechSynthesis' in window)) { state.speaking = false; onEnd && onEnd(); return; }
    const u = new SpeechSynthesisUtterance(text);
    let voices = listSystemVoices();
    let v = null;
    if (settings.systemVoice) v = voices.find(x => x.voiceURI === settings.systemVoice);
    if (!v) v = pickDefaultSystemVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'en-GB';
    u.rate = settings.rate;
    u.pitch = 0.95;
    u.volume = 1;
    let started = false;
    let resumeIv = null;
    u.onstart = () => {
      started = true;
      onStart && onStart();
      // Chrome pauses synthesis on long utterances — keep it alive
      resumeIv = setInterval(() => { if (window.speechSynthesis.speaking) window.speechSynthesis.resume(); }, 8000);
    };
    const done = () => { clearInterval(resumeIv); finishSystem(onEnd); };
    u.onend = done;
    u.onerror = done;
    state.utterance = u;
    state.speaking = true;
    window.speechSynthesis.cancel();
    // Chrome drops an utterance issued immediately after cancel()
    setTimeout(() => {
      if (state.utterance !== u) return;
      window.speechSynthesis.speak(u);
      // autoplay block guard: if it never starts, release the state
      setTimeout(() => {
        if (state.utterance === u && !started && !window.speechSynthesis.speaking) done();
      }, 1500);
    }, 80);
  }
  function finishSystem(onEnd) {
    state.utterance = null;
    state.speaking = false;
    onEnd && onEnd();
  }

  /* ---------- public API ---------- */
  function speak(text, { onStart, onEnd } = {}) {
    if (!settings.enabled || !text) { onEnd && onEnd(); return; }
    cancel();
    if (settings.provider === 'brian') speakBrian(text, onStart, onEnd);
    else speakSystem(text, onStart, onEnd);
  }

  function cancel() {
    try {
      if (state.audio) { state.audio.pause(); state.audio = null; }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (e) {}
    state.speaking = false;
  }

  function isSpeaking() { return state.speaking; }
  function updateSettings(patch) {
    Object.assign(settings, patch);
    if (!settings.enabled) cancel();
  }
  function getSettings() { return { ...settings }; }

  /* ================= STT (speech recognition) ================= */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let mode = 'command';               // 'command' | 'wake'
  let sessionActive = false;
  let handlers = { final: null, interim: null, start: null, end: null };
  let restartTimer = null;

  function makeRec() {
    const r = new SR();
    r.lang = 'en-US';
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.continuous = mode === 'wake';
    return r;
  }

  function bind(r) {
    r.onresult = e => {
      let interim = '', final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) final += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim) handlers.interim && handlers.interim(interim.trim());
      if (final) handlers.final && handlers.final(final.trim());
    };
    r.onstart = () => { sessionActive = true; handlers.start && handlers.start(); };
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        handlers.end && handlers.end('denied');
        return;
      }
      if (e.error === 'no-speech' || e.error === 'aborted' || e.error === 'audio-capture') {
        // let onend handle restart
      }
    };
    r.onend = () => {
      sessionActive = false;
      if (mode === 'wake') {
        // keep the wake word listener alive (unless stopped deliberately)
        if (handlers.end && handlers.end('ended') === 'stop') return;
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => { if (!sessionActive) start(); }, 350);
      } else {
        handlers.end && handlers.end('ended');
      }
    };
  }

  function start(wakeMode = false) {
    if (!SR) { handlers.end && handlers.end('unsupported'); return; }
    mode = wakeMode ? 'wake' : 'command';
    try {
      if (rec) { rec.onend = null; try { rec.abort(); } catch (e) {} }
      rec = makeRec();
      bind(rec);
      rec.start();
    } catch (e) { /* already started — ignore */ }
  }

  function stop() {
    mode = 'command'; // don't auto-restart
    clearTimeout(restartTimer);
    if (rec) {
      try { rec.onend = null; rec.stop(); } catch (e) {}
      rec = null;
    }
    sessionActive = false;
  }

  function isListening() { return sessionActive; }
  function setHandlers(h) { handlers = h; }

  /* mic analyser for the waveform */
  let analyser = null;
  async function connectMicAnalyser() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = Visuals.ac();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      Visuals.setMicAnalyser(analyser);
      return true;
    } catch (e) { return false; }
  }

  function supported() { return !!SR; }

  return {
    speak, cancel, isSpeaking, supported,
    updateSettings, getSettings, listSystemVoices, pickDefaultSystemVoice,
    start, stop, isListening, setHandlers, connectMicAnalyser,
    PROVIDERS
  };
})();
