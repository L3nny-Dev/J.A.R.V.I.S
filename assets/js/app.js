/* ============================================================
   J.A.R.V.I.S — main controller: state machine, UI, settings
   ============================================================ */
'use strict';

(() => {

  const $ = id => document.getElementById(id);

  /* ---------------- persistent settings ---------------- */
  const DEFAULT_SETTINGS = { provider: 'brian', systemVoice: null, rate: 1, wake: false, sound: true, links: true };
  let cfg = { ...DEFAULT_SETTINGS };
  try {
    cfg = { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem('jarvis_settings') || '{}')) };
  } catch (e) {}

  function saveCfg() { try { localStorage.setItem('jarvis_settings', JSON.stringify(cfg)); } catch (e) {} }
  const snd = name => { if (cfg.sound) Visuals.sfx[name] && Visuals.sfx[name](); };

  /* ---------------- state ---------------- */
  let state = 'idle';               // idle | listening | thinking | speaking
  let processing = false;
  let wakeEnabled = cfg.wake;
  let micAnalyserReady = false;
  let hasInteracted = false;
  let pendingGreeting = null;
  let speakCancelToken = 0;

  /* ---------------- state helpers ---------------- */
  function setState(s) {
    state = s;
    const led = $('status-led');
    led.className = 'led';
    if (s === 'listening') { led.classList.add('listening'); $('status-text').textContent = 'LISTENING…'; }
    else if (s === 'thinking') { led.classList.add('thinking'); $('status-text').textContent = 'PROCESSING…'; }
    else if (s === 'speaking') { led.classList.add('speaking'); $('status-text').textContent = 'SPEAKING…'; }
    else { $('status-text').textContent = wakeEnabled ? 'ONLINE — say “Jarvis” or press the mic' : 'SYSTEMS ONLINE — say “Jarvis” or press the mic'; }
    Visuals.setMood(s === 'listening' ? 'listening' : s === 'speaking' ? 'speaking' : s === 'thinking' ? 'thinking' : 'idle');
    Visuals.setWfMode(s === 'listening' ? 'listening' : s === 'speaking' ? 'speaking' : 'idle');
    $('btn-mic').classList.toggle('active', s === 'listening');
  }

  /* ---------------- transcript & typewriter ---------------- */
  const transcript = $('transcript');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

  function addMsg(role, text) {
    const div = document.createElement('div');
    div.className = 'msg ' + role;
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = role === 'jarvis' ? 'J.A.R.V.I.S ▸' : 'YOU ▸';
    div.appendChild(tag);
    div.appendChild(document.createTextNode(text));
    transcript.appendChild(div);
    transcript.scrollTop = transcript.scrollHeight;
    return div;
  }

  async function typewrite(div, text, done) {
    const chars = [...text];
    let i = 0;
    const step = Math.min(14, Math.max(4, 2400 / Math.max(1, chars.length)));
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    div.appendChild(cursor);
    await new Promise(res => {
      const iv = setInterval(() => {
        i += 2;
        if (i >= chars.length) { clearInterval(iv); res(); return; }
        cursor.before(document.createTextNode(chars.slice(Math.max(0, i - 2), i).join('')));
        transcript.scrollTop = transcript.scrollHeight;
      }, step);
    });
    cursor.remove();
    div.innerHTML = div.querySelector('.tag').outerHTML + linkify(text);
    transcript.scrollTop = transcript.scrollHeight;
    done && done();
  }

  /* ---------------- speaking ---------------- */
  function speak(text) {
    const token = ++speakCancelToken;
    const spoken = text
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[📡📖•]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 850);
    if (!spoken) return;
    setState('speaking');
    Speech.speak(spoken, {
      onStart: () => { if (token === speakCancelToken) setState('speaking'); },
      onEnd: () => {
        if (token === speakCancelToken) {
          // small pause so overlapping states feel natural
          setTimeout(() => { if (state === 'speaking') setState('idle'); }, 150);
        }
      }
    });
  }
  function silence() {
    speakCancelToken++;
    Speech.cancel();
    if (state === 'speaking') setState('idle');
  }

  /* ---------------- command pipeline ---------------- */
  async function processCommand(raw) {
    raw = (raw || '').trim();
    if (!raw || processing) return;
    processing = true;
    silence();
    addMsg('user', raw);
    setState('thinking');
    snd('chime');
    try {
      const res = await Engine.handle(raw);
      if (!res || res.reply === null && res.action === 'stop') {
        silence();
        setState('idle');
        return;
      }
      const div = addMsg('jarvis', res.reply || '');
      if (res.openUrl && cfg.links) {
        const w = window.open(res.openUrl, '_blank');
        if (!w) Visuals.toast('Popup blocked — click the link in my reply, sir.');
      }
      typewrite(div, res.reply || '', () => speak(res.reply || ''));
      if (res.action === 'timers') renderTimers();
      if (res.action === 'status') updateHudStats();
      if (res.action === 'weather') updateHudStats();
    } finally {
      processing = false;
      setState(state === 'speaking' ? 'speaking' : 'idle');
      // if wake-word mode is on, make sure the listener comes back,
      // regardless of which path handled the command
      setTimeout(maybeRestartWake, 400);
    }
  }

  /* ---------------- timers ---------------- */
  function renderTimers() {
    const el = $('timers-list');
    const all = Skills.getTimers();
    if (!all.length) { el.innerHTML = '<div class="dim">none</div>'; return; }
    el.innerHTML = all.map(t =>
      `<div class="t-item"><span>${esc(t.label)}</span><b>${Engine.msToWords(t.endsAt - Date.now())}</b></div>`
    ).join('');
  }
  Skills.setTimersListener(renderTimers);
  Skills.setAlarmListener(label => {
    snd('alarm');
    Visuals.burst();
    Visuals.toast(`⏰ ${label}`);
    addMsg('jarvis', `Sir — ${label.charAt(0).toUpperCase() + label.slice(1)}. Time's up.`);
    speak(`Sir, your ${label.replace(/^Reminder:\s*/i, 'reminder to ')}. Time is up.`);
  });
  setInterval(renderTimers, 5000);

  /* ---------------- HUD ---------------- */
  function updateClock() {
    const d = new Date();
    let h = d.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    $('hud-time').textContent = `${h}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    $('hud-ampm').textContent = ampm;
    $('hud-date').textContent = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  async function updateHudStats() {
    $('stat-power').style.width = '98%';
    $('stat-power-val').textContent = '98%';
    try {
      if (navigator.getBattery) {
        const b = await navigator.getBattery();
        $('stat-batt').style.width = Math.round(b.level * 100) + '%';
        $('stat-batt-val').textContent = Math.round(b.level * 100) + '%';
      }
    } catch (e) {}
    if (navigator.deviceMemory) {
      $('stat-mem').style.width = Math.min(100, navigator.deviceMemory * 12.5) + '%';
      $('stat-mem-val').textContent = navigator.deviceMemory + ' GB';
    }
    const on = navigator.onLine;
    $('stat-net').style.width = on ? '100%' : '20%';
    $('stat-net-val').textContent = on ? 'ONLINE' : 'OFFLINE';
    $('hud-net').textContent = on ? 'NET ●' : 'NET ○';
    $('hud-net').className = 'hud-net ' + (on ? 'on' : 'off');
  }

  /* ---------------- mic / recognition ---------------- */
  let activeSession = null; // 'command' | 'wake' | null

  // Restart the wake listener only when J.A.R.V.I.S is not speaking,
  // so the mic never hears its own voice and self-triggers.
  function maybeRestartWake() {
    if (!wakeEnabled || Speech.isListening() || activeSession !== null) return;
    if (processing || state === 'thinking') { setTimeout(maybeRestartWake, 1200); return; }
    if (state === 'speaking') { setTimeout(maybeRestartWake, 1500); return; }
    startWake();
  }

  function startListening() {
    if (!Speech.supported()) {
      Visuals.toast('Speech recognition needs Chrome or Edge, sir.');
      return;
    }
    // clicking the mic while a direct-command session is open = cancel
    if (Speech.isListening() && activeSession === 'command') {
      Speech.stop();
      activeSession = null;
      setState('idle');
      if (wakeEnabled) startWake();
      return;
    }
    Speech.stop(); // kill any active wake-word listener first
    activeSession = 'command';
    if (!micAnalyserReady) {
      Speech.connectMicAnalyser().then(ok => { micAnalyserReady = ok; });
    }
    setState('listening');
    Speech.setHandlers({
      final: transcript => {
        Speech.stop();
        activeSession = null;
        if (transcript) processCommand(transcript);
        else setState('idle');
      },
      interim: t => {
        // show live transcription in status line
        if (state === 'listening') $('status-text').textContent = 'LISTENING… “' + t.slice(0, 60) + '”';
      },
      start: () => { setState('listening'); },
      end: reason => {
        activeSession = null;
        if (reason === 'denied') {
          setState('idle');
          Visuals.toast('Microphone access denied, sir. Check the site permissions.');
        } else if (state === 'listening') {
          setState('idle');
        }
        maybeRestartWake();
      }
    });
    Speech.start(false);
  }

  function startWake() {
    if (!wakeEnabled || !Speech.supported() || processing || Speech.isListening()) return;
    if (state !== 'listening' && state !== 'thinking') setState('idle');
    activeSession = 'wake';
    let buffer = '';
    Speech.setHandlers({
      final: t => {
        buffer = (buffer + ' ' + t).slice(-160);
        const m = buffer.toLowerCase().match(/(?:^|\s)(jarvis|javis|jervis|java's|jarbis)\b/);
        if (m) {
          const after = buffer.slice(m.index + m[0].trim().length).trim();
          Speech.stop();
          activeSession = null;
          snd('wake');
          if (after && after.length > 1) {
            processCommand(after);
          } else {
            // short beep then take a command
            setState('listening');
            if (!micAnalyserReady) Speech.connectMicAnalyser().then(ok => { micAnalyserReady = ok; });
            Speech.setHandlers({
              final: t2 => { Speech.stop(); activeSession = null; processCommand(t2); },
              interim: () => {},
              start: () => setState('listening'),
              end: reason => {
                activeSession = null;
                if (reason === 'denied') { setState('idle'); return; }
                setState('idle');
                maybeRestartWake();
              }
            });
            Speech.start(false);
            activeSession = 'command';
          }
        }
      },
      interim: () => {},
      start: () => {},
      end: reason => {
        activeSession = null;
        if (reason === 'denied') {
          wakeEnabled = false;
          cfg.wake = false; saveCfg();
          $('set-wake').checked = false;
          setState('idle');
          Visuals.toast('Wake word disabled — microphone access denied, sir.');
        }
      }
    });
    Speech.start(true);
  }

  function toggleWake(on) {
    wakeEnabled = on;
    cfg.wake = on; saveCfg();
    if (!on) { Speech.stop(); activeSession = null; }
    else setTimeout(maybeRestartWake, 300);
    setState(state);
  }

  /* ---------------- settings modal ---------------- */
  function populateVoiceSelect() {
    const sel = $('set-voice');
    sel.innerHTML = '';
    const brian = document.createElement('option');
    brian.value = 'brian';
    brian.textContent = Speech.PROVIDERS.brian.label;
    sel.appendChild(brian);
    const voices = Speech.listSystemVoices();
    voices.forEach(v => {
      const o = document.createElement('option');
      o.value = 'sys:' + v.voiceURI;
      o.textContent = 'Browser voice: ' + v.name + ' (' + v.lang + ')';
      sel.appendChild(o);
    });
    const current = cfg.systemVoice ? 'sys:' + cfg.systemVoice : cfg.provider;
    sel.value = voices.length || !cfg.systemVoice ? current : 'brian';
    updateVoiceInfo();
  }
  function updateVoiceInfo() {
    const info = $('voice-info');
    if (cfg.provider === 'brian') {
      info.innerHTML = '<span style="color:#7dffb0">● BRIAN (British, JARVIS-style)</span><br>free TTS · no key required';
    } else if (cfg.systemVoice) {
      const v = Speech.listSystemVoices().find(x => x.voiceURI === cfg.systemVoice);
      info.innerHTML = '● Browser: ' + esc(v ? v.name : 'system voice');
    } else {
      info.innerHTML = '● Browser: auto (UK English)';
    }
  }
  function openSettings() {
    populateVoiceSelect();
    $('set-rate').value = cfg.rate;
    $('rate-val').textContent = Number(cfg.rate).toFixed(2) + '×';
    $('set-wake').checked = cfg.wake;
    $('set-sound').checked = cfg.sound;
    $('set-links').checked = cfg.links;
    $('settings-backdrop').classList.remove('hidden');
  }
  function saveSettings() {
    const v = $('set-voice').value;
    cfg.provider = v === 'brian' ? 'brian' : 'system';
    cfg.systemVoice = v.startsWith('sys:') ? v.slice(4) : null;
    cfg.rate = parseFloat($('set-rate').value);
    cfg.sound = $('set-sound').checked;
    cfg.links = $('set-links').checked;
    cfg.wake = $('set-wake').checked;
    saveCfg();
    Speech.updateSettings({ provider: cfg.provider, systemVoice: cfg.systemVoice, rate: cfg.rate });
    $('settings-backdrop').classList.add('hidden');
    updateVoiceInfo();
    toggleWake(cfg.wake);
    Visuals.toast('Settings saved, sir.');
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $('btn-mic').addEventListener('click', () => {
      hasInteracted = true;
      if (pendingGreeting) { const g = pendingGreeting; pendingGreeting = null; speak(g); }
      startListening();
    });
    $('btn-send').addEventListener('click', sendFromInput);
    $('cmd-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); sendFromInput(); }
    });
    $('btn-settings').addEventListener('click', openSettings);
    $('btn-settings-close').addEventListener('click', () => $('settings-backdrop').classList.add('hidden'));
    $('settings-backdrop').addEventListener('click', e => { if (e.target.id === 'settings-backdrop') $('settings-backdrop').classList.add('hidden'); });
    $('btn-settings-save').addEventListener('click', saveSettings);
    $('set-rate').addEventListener('input', e => { $('rate-val').textContent = Number(e.target.value).toFixed(2) + '×'; });
    $('btn-test-voice').addEventListener('click', () => {
      hasInteracted = true;
      const v = $('set-voice').value;
      Speech.updateSettings({ provider: v === 'brian' ? 'brian' : 'system', systemVoice: v.startsWith('sys:') ? v.slice(4) : null, rate: parseFloat($('set-rate').value) });
      silence();
      speak('Good evening, sir. This is J.A.R.V.I.S, at your service.');
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        hasInteracted = true;
        if (pendingGreeting) { const g = pendingGreeting; pendingGreeting = null; speak(g); }
        startListening();
      }
    });
    const unlock = () => {
      if (hasInteracted) return;
      hasInteracted = true;
      try { Visuals.ac(); } catch (e) {}
      if (pendingGreeting) { const g = pendingGreeting; pendingGreeting = null; setTimeout(() => speak(g), 300); }
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, unlock, { once: false, passive: true }));
    window.addEventListener('online', updateHudStats);
    window.addEventListener('offline', updateHudStats);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => { populateVoiceSelect(); };
    }
  }

  function sendFromInput() {
    const inp = $('cmd-input');
    const v = inp.value.trim();
    if (!v) return;
    inp.value = '';
    hasInteracted = true;
    if (pendingGreeting) { const g = pendingGreeting; pendingGreeting = null; speak(g); }
    processCommand(v);
  }

  /* ---------------- boot ---------------- */
  function boot() {
    Visuals.init();
    bindEvents();
    if (typeof Download !== 'undefined') Download.init();
    updateClock(); setInterval(updateClock, 1000);
    updateHudStats(); setInterval(updateHudStats, 30000);
    renderTimers();
    Speech.updateSettings({ provider: cfg.provider, systemVoice: cfg.systemVoice, rate: cfg.rate });
    if (!Speech.supported()) {
      $('btn-mic').classList.add('disabled');
      $('btn-mic').title = 'Speech recognition needs Chrome or Edge — text commands still work';
    }
    populateVoiceSelect();
    updateVoiceInfo();
    if (cfg.wake) setTimeout(startWake, 1500);

    Visuals.runBoot(() => {
      snd('boot');
      const g = Skills.greeting();
      const div = addMsg('jarvis', g);
      typewrite(div, g, () => {
        if (hasInteracted) speak(g);
        else pendingGreeting = g;
      });
    });
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();

  /* expose for debugging */
  window.JARVIS = { processCommand, silence, setState };
})();
