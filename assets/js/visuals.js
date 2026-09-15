/* ============================================================
   J.A.R.V.I.S — visuals: starfield, arc reactor, waveform, sounds
   ============================================================ */
'use strict';

const Visuals = (() => {

  /* ---------------- starfield ---------------- */
  const stars = [];
  const sfCanvas = document.getElementById('starfield');
  const sfCtx = sfCanvas.getContext('2d');

  function resizeSF() {
    sfCanvas.width = innerWidth;
    sfCanvas.height = innerHeight;
  }
  function seedStars() {
    stars.length = 0;
    const n = Math.min(220, Math.floor((innerWidth * innerHeight) / 9000));
    for (let i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * innerWidth,
        y: Math.random() * innerHeight,
        r: Math.random() * 1.3 + 0.2,
        a: Math.random() * Math.PI * 2,
        s: Math.random() * 0.6 + 0.3,          // twinkle speed
        vx: (Math.random() - 0.5) * 0.06,
        vy: (Math.random() - 0.5) * 0.06
      });
    }
  }
  function drawStars(t) {
    sfCtx.clearRect(0, 0, sfCanvas.width, sfCanvas.height);
    for (const st of stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * st.s + st.a);
      sfCtx.beginPath();
      sfCtx.fillStyle = `rgba(160,220,255,${(0.18 + 0.5 * tw).toFixed(3)})`;
      sfCtx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      sfCtx.fill();
      st.x += st.vx; st.y += st.vy;
      if (st.x < 0) st.x = innerWidth;
      if (st.x > innerWidth) st.x = 0;
      if (st.y < 0) st.y = innerHeight;
      if (st.y > innerHeight) st.y = 0;
    }
  }

  /* ---------------- arc reactor core ---------------- */
  const rcCanvas = document.getElementById('reactor-core');
  const rcCtx = rcCanvas.getContext('2d');
  const reactor = document.getElementById('reactor');
  const reactorLabel = document.getElementById('reactor-label');
  let reactorMood = 'idle'; // idle | listening | thinking | speaking
  let burstUntil = 0;

  function drawReactor(t, dt) {
    const w = rcCanvas.width, h = rcCanvas.height;
    rcCtx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = w * 0.42;

    const moodGlow = {
      idle:    { inner: 'rgba(120,220,255,0.9)',  mid: 'rgba(60,170,230,0.55)', outer: 'rgba(40,130,200,0.18)' },
      listening:{ inner: 'rgba(255,200,120,0.95)', mid: 'rgba(255,150,60,0.6)',  outer: 'rgba(255,120,40,0.2)' },
      thinking: { inner: 'rgba(160,240,255,1)',   mid: 'rgba(80,200,255,0.6)',   outer: 'rgba(60,160,255,0.22)' },
      speaking:{ inner: 'rgba(200,255,240,1)',    mid: 'rgba(90,255,190,0.6)',   outer: 'rgba(70,220,160,0.22)' }
    }[reactorMood] || {};

    const pulse = 1 + 0.06 * Math.sin(t * (reactorMood === 'speaking' ? 6 : 2.2));
    const burst = performance.now() < burstUntil ? 1.6 : 1;

    // outer glow
    const g1 = rcCtx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.5);
    g1.addColorStop(0, moodGlow.outer);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    rcCtx.fillStyle = g1;
    rcCtx.beginPath();
    rcCtx.arc(cx, cy, R * 1.5, 0, Math.PI * 2);
    rcCtx.fill();

    // hex-ish inner structure: 3 rotating tri-arcs
    for (let k = 0; k < 3; k++) {
      const rot = t * (0.5 + k * 0.28) * (k % 2 ? -1 : 1);
      rcCtx.save();
      rcCtx.translate(cx, cy);
      rcCtx.rotate(rot);
      rcCtx.strokeStyle = moodGlow.mid;
      rcCtx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        rcCtx.rotate(Math.PI * 2 / 3);
        rcCtx.beginPath();
        rcCtx.arc(0, 0, R * 0.62 * pulse * burst, -0.9, 0.9);
        rcCtx.stroke();
      }
      rcCtx.restore();
    }

    // core
    const g2 = rcCtx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
    g2.addColorStop(0, moodGlow.inner);
    g2.addColorStop(0.55, moodGlow.mid);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    rcCtx.fillStyle = g2;
    rcCtx.beginPath();
    rcCtx.arc(cx, cy, R * 0.7 * pulse * burst, 0, Math.PI * 2);
    rcCtx.fill();

    // orbiting spark
    const oa = t * 2.4;
    const ox = cx + Math.cos(oa) * R * 0.95, oy = cy + Math.sin(oa) * R * 0.95;
    rcCtx.fillStyle = '#ffffff';
    rcCtx.beginPath();
    rcCtx.arc(ox, oy, 2.2, 0, Math.PI * 2);
    rcCtx.fill();
  }

  function setMood(m) {
    reactorMood = m;
    reactor.classList.toggle('pulse', m === 'listening' || m === 'speaking');
    reactorLabel.textContent = { idle:'STANDBY', listening:'LISTENING', thinking:'PROCESSING', speaking:'SPEAKING' }[m] || 'STANDBY';
  }
  function burst() { burstUntil = performance.now() + 700; }

  /* ---------------- waveform ---------------- */
  const wfCanvas = document.getElementById('waveform');
  const wfCtx = wfCanvas.getContext('2d');
  let wfMode = 'idle';          // idle | listening | speaking
  let wfBars = [];
  let micAnalyser = null, micData = null;
  let speechLevel = 0;

  function resizeWF() {
    wfCanvas.width = wfCanvas.clientWidth * devicePixelRatio;
    wfCanvas.height = wfCanvas.clientHeight * devicePixelRatio;
    const N = Math.floor(wfCanvas.width / (6 * devicePixelRatio));
    wfBars = new Array(N).fill(0);
  }
  function setWfMode(m) { wfMode = m; }
  function setMicAnalyser(a) { micAnalyser = a; micData = a ? new Uint8Array(a.fftSize / 2) : null; }

  function drawWF(t) {
    const w = wfCanvas.width, h = wfCanvas.height;
    wfCtx.clearRect(0, 0, w, h);
    const N = wfBars.length;
    const bw = w / N;

    // target levels
    let target;
    if (wfMode === 'listening' && micAnalyser && micData) {
      micAnalyser.getByteFrequencyData(micData);
      const sum = micData.reduce((a, b) => a + b, 0) / micData.length / 255;
      for (let i = 0; i < N; i++) {
        const idx = Math.floor((i / N) * micData.length);
        target = Math.max(0.05, micData[idx] / 255 * 1.4);
        wfBars[i] += (target - wfBars[i]) * 0.35;
      }
    } else if (wfMode === 'speaking') {
      const env = 0.5 + 0.5 * Math.sin(t * 0.011);
      speechLevel += ((0.35 + 0.65 * env) - speechLevel) * 0.06;
      for (let i = 0; i < N; i++) {
        const wave = Math.sin(i * 0.35 + t * 0.012) * 0.25;
        target = Math.abs(Math.sin(i * 0.5 + t * 0.004)) * speechLevel + Math.abs(wave) * 0.3;
        wfBars[i] += (target - wfBars[i]) * 0.25;
      }
    } else {
      for (let i = 0; i < N; i++) {
        target = 0.06 + 0.05 * Math.sin(i * 0.3 + t * 0.0016);
        wfBars[i] += (target - wfBars[i]) * 0.08;
      }
    }

    const grad = wfCtx.createLinearGradient(0, 0, w, 0);
    if (wfMode === 'listening') {
      grad.addColorStop(0, 'rgba(255,179,71,0.9)'); grad.addColorStop(1, 'rgba(255,179,71,0.9)');
    } else if (wfMode === 'speaking') {
      grad.addColorStop(0, 'rgba(125,255,176,0.9)'); grad.addColorStop(1, 'rgba(125,255,176,0.9)');
    } else {
      grad.addColorStop(0, 'rgba(79,216,255,0.55)'); grad.addColorStop(1, 'rgba(79,216,255,0.55)');
    }

    for (let i = 0; i < N; i++) {
      const bh = wfBars[i] * h * 0.92;
      const x = i * bw + bw * 0.25;
      wfCtx.fillStyle = grad;
      wfCtx.globalAlpha = 0.35 + 0.65 * (bh / h);
      wfCtx.fillRect(x, (h - bh) / 2, bw * 0.5, Math.max(bh, 2));
    }
    wfCtx.globalAlpha = 1;
  }

  /* ---------------- sounds (WebAudio synth — zero assets) ---------------- */
  let audioCtx = null;
  function ac() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function tone(freq, dur, type = 'sine', gain = 0.12, when = 0) {
    const ctx = ac();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const sfx = {
    chime()  { tone(880, 0.5, 'sine', 0.09); tone(1318.5, 0.7, 'sine', 0.07, 0.12); },
    wake()   { tone(523.25, 0.35, 'sine', 0.09); tone(784, 0.5, 'sine', 0.09, 0.14); },
    error()  { tone(220, 0.3, 'sawtooth', 0.05); tone(180, 0.4, 'sawtooth', 0.05, 0.12); },
    alarm()  { for (let i = 0; i < 6; i++) { tone(988, 0.18, 'square', 0.06, i * 0.3); tone(740, 0.18, 'square', 0.05, i * 0.3 + 0.15); } },
    boot()   { [392, 523.25, 659.25, 1046.5].forEach((f, i) => tone(f, 0.7, 'sine', 0.08, i * 0.22)); }
  };

  /* ---------------- boot sequence ---------------- */
  const bootEl = document.getElementById('boot');
  const bootLog = document.getElementById('boot-log');
  const bootFill = document.getElementById('boot-fill');
  const BOOT_LINES = [
    { t: '> Initializing J.A.R.V.I.S. core systems…' },
    { t: '> Loading neural interface…', c: 'ok' },
    { t: '> Calibrating voice modules…', c: 'ok' },
    { t: '> Establishing uplink…', c: 'ok' },
    { t: '> Arc reactor at 98.2% output', c: 'warn' },
    { t: '> Tactical systems… offline (tea is ready, though)', c: 'warn' },
    { t: '> All systems operational.', c: 'ok' },
    { t: '> Welcome back, sir.' }
  ];

  function runBoot(onDone) {
    bootEl.classList.remove('done');
    bootLog.innerHTML = '';
    let i = 0, progress = 0;
    const iv = setInterval(() => {
      if (i < BOOT_LINES.length) {
        const l = document.createElement('div');
        l.textContent = BOOT_LINES[i].t;
        if (BOOT_LINES[i].c) l.classList.add(BOOT_LINES[i].c);
        bootLog.appendChild(l);
        bootLog.scrollTop = bootLog.scrollHeight;
        i++;
      }
      progress = Math.min(100, progress + 100 / (BOOT_LINES.length + 6));
      bootFill.style.width = progress + '%';
      if (i >= BOOT_LINES.length) {
        clearInterval(iv);
        setTimeout(() => { bootEl.classList.add('done'); onDone && onDone(); }, 700);
      }
    }, 330);
  }

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  /* ---------------- master loop ---------------- */
  let last = performance.now();
  function loop(t) {
    const dt = Math.min(50, t - last); last = t;
    const ts = t / 1000;
    drawStars(ts);
    drawReactor(ts, dt);
    drawWF(ts);
    requestAnimationFrame(loop);
  }

  /* ---------------- init ---------------- */
  function init() {
    resizeSF(); seedStars();
    resizeWF();
    addEventListener('resize', () => { resizeSF(); seedStars(); resizeWF(); });
    requestAnimationFrame(loop);
  }

  return { init, runBoot, setMood, burst, setWfMode, setMicAnalyser, sfx, toast, ac };
})();
