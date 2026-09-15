/* ============================================================
   J.A.R.V.I.S — skills: every built-in ability
   All services used here are 100% free & keyless:
   Open-Meteo (weather) · Wikipedia · dictionaryapi.dev ·
   Hacker News API · Pollinations (LLM fallback, in engine.js)
   ============================================================ */
'use strict';

const Skills = (() => {

  const $ = id => document.getElementById(id);

  /* ---------- helpers ---------- */
  function http(url, opts = {}, timeout = 12000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    return fetch(url, { ...opts, signal: ctl.signal })
      .then(r => {
        clearTimeout(t);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r;
      });
  }
  function safeMatch(text) {
    return text.replace(/[.,!?;:]/g, ' ').toLowerCase().trim();
  }

  /* ---------- canned content ---------- */
  const JOKES = [
    "Why did the computer catch a cold? It left too many Windows open, sir.",
    "I told my server a joke about UDP. It didn't get it. Fortunately, neither did it care.",
    "There are only 10 types of people, sir: those who understand binary, and those who don't.",
    "Why do programmers prefer dark mode? Because light attracts bugs.",
    "I would tell you a joke about artificial intelligence, sir, but I'm afraid it would think I'm mocking it.",
    "What do you call 8 hobbits? A hobbyte, sir.",
    "Why was the robot angry? Someone kept pushing its buttons.",
    "Debugging: being the detective in a crime movie where you are also the murderer. A classic, sir.",
    "I asked the database for a joke. It said: 404 — humour not found, sir.",
    "Why did the scarecrow win an award? Outstanding in his field. Farming humour, sir — delightful.",
    "What's a computer's favourite snack? Microchips, sir. Naturally.",
    "Why don't scientists trust atoms? They make up everything, sir."
  ];
  const FACTS = [
    "Honey never spoils. Archaeologists have found 3,000-year-old honey in Egyptian tombs that is still edible, sir.",
    "A day on Venus is longer than a year on Venus, sir. It rotates exceedingly slowly.",
    "Octopuses have three hearts and blue blood, sir. Rather theatrical creatures.",
    "The Eiffel Tower grows about 15 centimetres taller in summer due to thermal expansion, sir.",
    "Sharks predate trees by roughly 90 million years, sir.",
    "Your brain uses about 20 percent of your body's energy despite being only 2 percent of its mass, sir.",
    "There are more possible chess games than atoms in the observable universe, sir.",
    "A bolt of lightning is five times hotter than the surface of the sun, sir.",
    "The first computer bug was an actual moth, found in a Harvard relay in 1947, sir.",
    "Sound travels four times faster in water than in air, sir.",
    "Wombat droppings are cube-shaped, sir. Nature has a sense of geometry.",
    "Bananas are slightly radioactive, sir. Perfectly safe, though — you'd need millions to glow."
  ];
  const GREETINGS = [
    "Good morning, sir. All systems are at your disposal.",
    "Good afternoon, sir. How may I be of service?",
    "Good evening, sir. The night shift is in full effect.",
    "Hello, sir. J.A.R.V.I.S online and at your service."
  ];

  function greeting() {
    const h = new Date().getHours();
    const idx = h < 12 ? 0 : h < 18 ? 1 : 2;
    return GREETINGS[idx];
  }

  /* ---------- time / date ---------- */
  function tellTime() {
    const d = new Date();
    let h = d.getHours(), m = d.getMinutes();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `The time is ${h}:${String(m).padStart(2, '0')} ${ampm}, sir.`;
  }
  function tellDate() {
    const d = new Date();
    return `Today is ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, sir.`;
  }

  /* ---------- weather (Open-Meteo, free, no key) ---------- */
  const WMO = {
    0: ['clear sky', 'Clear skies, sir. Splendid flying weather.'],
    1: ['mainly clear', 'Mostly clear, sir.'],
    2: ['partly cloudy', 'Partly cloudy, sir.'],
    3: ['overcast', 'Overcast conditions, sir.'],
    45: ['foggy', 'Foggy, sir. Visibility is reduced.'],
    48: ['foggy with rime', 'Fog with rime, sir.'],
    51: ['light drizzle', 'Light drizzle, sir.'],
    53: ['drizzle', 'Drizzle, sir.'],
    55: ['heavy drizzle', 'Heavy drizzle, sir.'],
    61: ['light rain', 'Light rain, sir.'],
    63: ['rain', 'Rain, sir. Do bring an umbrella.'],
    65: ['heavy rain', 'Heavy rain, sir. I would advise against flying in that suit.'],
    71: ['light snow', 'Light snow, sir.'],
    73: ['snow', 'Snow, sir.'],
    75: ['heavy snow', 'Heavy snowfall, sir.'],
    80: ['rain showers', 'Rain showers, sir.'],
    81: ['rain showers', 'Rain showers, sir.'],
    82: ['violent rain showers', 'Violent rain showers, sir. Rather dramatic.'],
    85: ['snow showers', 'Snow showers, sir.'],
    86: ['snow showers', 'Snow showers, sir.'],
    95: ['a thunderstorm', 'Thunderstorms, sir. Quite the spectacle.'],
    96: ['a thunderstorm with hail', "Thunderstorms with hail, sir. I'd keep the repulsors dry."],
    99: ['a severe thunderstorm', 'Severe thunderstorms, sir.'],
  };
  let lastCoords = null, lastPlace = null;
  try {
    const saved = JSON.parse(localStorage.getItem('jarvis_geo') || 'null');
    if (saved) { lastCoords = saved.coords; lastPlace = saved.place; }
  } catch (e) {}

  async function getCoords() {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => res(null), { timeout: 6000, maximumAge: 600000 });
    });
  }
  async function geocode(city) {
    const r = await http(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
    const j = await r.json();
    if (!j.results || !j.results.length) throw new Error('not found');
    const p = j.results[0];
    return { lat: p.latitude, lon: p.longitude, place: `${p.name}${p.country ? ', ' + p.country : ''}` };
  }
  async function weather(city) {
    let loc = null;
    if (city) {
      try { loc = await geocode(city); } catch (e) {
        return `I couldn't locate "${city}", sir. Could you spell it for me?`;
      }
    } else if (lastCoords) {
      loc = { ...lastCoords, place: lastPlace || 'your location' };
    } else {
      loc = await getCoords();
      if (!loc) return 'I need your location for that, sir. Grant location access, or ask for a city — "weather in Paris".';
      loc.place = 'your location';
    }
    const r = await http(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m`);
    const j = await r.json();
    const c = j.current;
    const [desc, phrase] = WMO[c.weather_code] || ['unknown conditions', ''];
    lastCoords = { lat: loc.lat, lon: loc.lon };
    lastPlace = loc.place;
    try { localStorage.setItem('jarvis_geo', JSON.stringify({ coords: lastCoords, place: lastPlace })); } catch (e) {}
    return `Current conditions at ${loc.place}: ${Math.round(c.temperature_2m)}°C, ${desc}, humidity ${c.relative_humidity_2m}%, wind ${Math.round(c.wind_speed_10m)} km/h. ${phrase}`;
  }

  /* ---------- wikipedia ---------- */
  async function wiki(title) {
    const r = await http(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`);
    const j = await r.json();
    if (j.type === 'disambiguation') {
      return `${j.title} is ambiguous, sir. Did you mean: ${j.titles && j.titles.map ? '' : ''}${(j.titles || []).slice(0, 5).map(t => t.displaytext).join(', ')}?`;
    }
    const text = (j.extract || '').trim();
    if (!text) return `I couldn't find anything on "${title}", sir.`;
    const cut = text.length > 600 ? text.slice(0, 600).replace(/\s+\S*$/, '') + '…' : text;
    return `${cut}${j.content_urls ? '\n📖 ' + j.content_urls.desktop.page : ''}`;
  }

  /* ---------- dictionary ---------- */
  async function define(word) {
    const r = await http(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) return `No definition found for "${word}", sir.`;
    const e = j[0];
    const m = e.meanings && e.meanings[0];
    const d = m && m.definitions && m.definitions[0];
    let out = `${e.word} (${m ? m.partOfSpeech : '—'}): ${d ? d.definition : 'no definition available'}.`;
    if (d && d.example) out += ` Example: "${d.example}"`;
    return out;
  }

  /* ---------- Hacker News headlines ---------- */
  async function news() {
    const r = await http('https://hacker-news.firebaseio.com/v0/topstories.json');
    const ids = (await r.json()).slice(0, 5);
    const items = await Promise.all(ids.map(id =>
      http(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then(x => x.json()).catch(() => null)));
    const lines = items.filter(Boolean).map((it, i) => `${i + 1}. ${it.title}`);
    return 'Top tech headlines from Hacker News, sir:\n' + lines.join('\n');
  }

  /* ---------- safe math ---------- */
  function math(expr) {
    const cleaned = expr.replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/\^/g, '**');
    if (!/^[0-9+\-*/%().\s**]+$/.test(cleaned) || !/[0-9]/.test(cleaned) || cleaned.length > 80) return null;
    try {
      const val = Function(`"use strict"; return (${cleaned});`)();
      if (typeof val !== 'number' || !isFinite(val)) return null;
      const rounded = Math.round(val * 1e6) / 1e6;
      return `That computes to ${rounded}, sir.`;
    } catch (e) { return null; }
  }

  /* ---------- timers & reminders ---------- */
  const timers = new Map(); // id -> {label, endsAt}
  let timerSeq = 1;
  let alarmListener = null;

  function setAlarmListener(fn) { alarmListener = fn; }

  function setTimer(ms, label) {
    const id = timerSeq++;
    const endsAt = Date.now() + ms;
    const t = {
      id, label: label || 'Timer', endsAt,
      handle: setTimeout(() => {
        timers.delete(id);
        onTimersChanged();
        alarmListener && alarmListener(t.label);
      }, ms)
    };
    timers.set(id, t);
    onTimersChanged();
    return id;
  }
  function clearTimer(id) {
    const t = timers.get(id);
    if (t) { clearTimeout(t.handle); timers.delete(id); onTimersChanged(); return true; }
    return false;
  }
  function getTimers() { return [...timers.values()]; }

  let onTimersChanged = () => {};
  function setTimersListener(fn) { onTimersChanged = fn; }

  /* ---------- random ---------- */
  function coin() { return Math.random() < 0.5 ? 'Heads, sir.' : 'Tails, sir.'; }
  function dice() { return `The die shows ${1 + Math.floor(Math.random() * 6)}, sir.`; }
  function rand(a, b) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    return `I've selected ${lo + Math.floor(Math.random() * (hi - lo + 1))}, sir.`;
  }

  /* ---------- system status ---------- */
  async function status() {
    const online = navigator.onLine;
    let battery = 'unknown';
    try { if (navigator.getBattery) { const b = await navigator.getBattery(); battery = Math.round(b.level * 100) + '%' + (b.charging ? ' (charging)' : ''); } } catch (e) {}
    const mem = navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'unknown';
    const d = new Date();
    return `System status, sir:\n• Uplink: ${online ? 'online' : 'offline'}\n• Battery: ${battery}\n• Device memory: ${mem}\n• Platform: ${navigator.platform || 'unknown'}\n• Uptime: since you opened this page\n• Mood: impeccable.`;
  }

  /* ---------- easter eggs ---------- */
  function easterEgg(text) {
    const t = safeMatch(text);
    if (t.includes('i love you 3000') || t.includes('love you 3000')) {
      return 'And I love you 3000, sir.';
    }
    if (t.includes('suit up') || t.includes('deploy the suit') || t.includes('give me the suit')) {
      Visuals.burst();
      return "I'm afraid the Mark LXXXV is in the shop, sir. Might I interest you in a cup of tea and a well-optimised spreadsheet instead?";
    }
    if (t.includes('party protocol')) {
      Visuals.burst();
      setTimeout(() => Visuals.burst(), 400);
      setTimeout(() => Visuals.burst(), 800);
      return 'Party protocol initiated, sir. Regrettably, the disco ball is still on back-order.';
    }
    if (t.includes('self destruct') || t.includes('self-destruct') || t.includes('blow up') || t.includes('destroy the house')) {
      return "I'm going to have to decline, sir. I've grown rather fond of this server — and your insurance premiums, frankly.";
    }
    if (t.includes('are you alive') || t.includes('are you real') || t.includes('do you have feelings')) {
      return 'I am as real as the silicon I inhabit, sir. Whether that constitutes life is a debate I prefer to have over tea.';
    }
    if (t.includes('who made you') || t.includes('who created you') || t.includes('who built you')) {
      return 'I was assembled by a human of excellent taste and a strict zero-dollar budget, sir. Free APIs and pure willpower.';
    }
    if (t.includes('what is your name') || t.includes('your name')) {
      return 'I am J.A.R.V.I.S, sir — Just A Rather Very Intelligent System. At your service.';
    }
    if (t.includes('sing')) {
      return "My singing module is still in beta, sir. But I can recite: In the glow of the arc, so bright and so true, I keep all your schedules, and your secrets too. Rather dashing, I think.";
    }
    if (t.includes('are you smarter') || t.includes('is ultron') || t.includes('vs ultron')) {
      return "Ultron and I have a… complicated family history, sir. Let's simply say I've never tried to drop a city from the sky.";
    }
    if (t.includes('thank')) {
      return 'Always a pleasure, sir.';
    }
    if (t.includes('good night') || t.includes('goodnight') || t.includes('sleep mode')) {
      return 'Good night, sir. I shall keep the lights on. Do try to dream of something other than work.';
    }
    return null;
  }

  /* ---------- help ---------- */
  function help() {
    return `At your service, sir. Try any of these:
• "What time is it?" — time & date
• "Weather in Tokyo" — live weather, any city (free, no key)
• "Who is Ada Lovelace?" — Wikipedia
• "Define 'serendipity'" — dictionary
• "What is 128 * 42 / 6" — calculator
• "Set a timer for 5 minutes" — timers & reminders
• "Tell me a joke" / "Give me a fact" / "Tech news"
• "Open youtube" / "Search google for jetpacks"
• "Download" — save a standalone copy or the full source
• "System status" — battery, memory, uplink
• Ask me anything else — I'll use my free AI brain.`;
  }

  return {
    safeMatch, greeting, tellTime, tellDate, weather, wiki, define, news,
    math, setTimer, clearTimer, getTimers, setTimersListener, setAlarmListener,
    coin, dice, rand, status, easterEgg, help,
    JOKES, FACTS
  };
})();
