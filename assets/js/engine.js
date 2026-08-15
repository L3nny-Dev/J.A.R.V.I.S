/* ============================================================
   J.A.R.V.I.S — intent engine: routing + free LLM fallback
   ============================================================ */
'use strict';

const Engine = (() => {

  const SITES = {
    'youtube': 'https://www.youtube.com',
    'google': 'https://www.google.com',
    'github': 'https://github.com',
    'gmail': 'https://mail.google.com',
    'mail': 'https://mail.google.com',
    'maps': 'https://maps.google.com',
    'netflix': 'https://www.netflix.com',
    'spotify': 'https://open.spotify.com',
    'twitter': 'https://twitter.com',
    'x.com': 'https://x.com',
    'reddit': 'https://www.reddit.com',
    'wikipedia': 'https://www.wikipedia.org',
    'stackoverflow': 'https://stackoverflow.com',
    'stack overflow': 'https://stackoverflow.com',
    'amazon': 'https://www.amazon.com',
    'linkedin': 'https://www.linkedin.com',
    'instagram': 'https://www.instagram.com',
    'whatsapp': 'https://web.whatsapp.com',
    'discord': 'https://discord.com',
    'twitch': 'https://www.twitch.tv',
    'chatgpt': 'https://chat.openai.com',
    'translate': 'https://translate.google.com',
    'drive': 'https://drive.google.com',
    'docs': 'https://docs.google.com',
    'calendar': 'https://calendar.google.com',
    'hacker news': 'https://news.ycombinator.com',
    'facebook': 'https://www.facebook.com',
    'pinterest': 'https://www.pinterest.com',
    'bbc': 'https://www.bbc.com',
    'cnn': 'https://www.cnn.com'
  };

  /* ---------- free LLM fallback (Pollinations — no key, no cost) ---------- */
  const JARVIS_PERSONA =
    'You are J.A.R.V.I.S, the refined British AI assistant from the Iron Man films. ' +
    'Address the user as "sir". Be calm, courteous, witty and concise: two to three sentences ' +
    'unless more is requested. Use dry British humour. Never break character. ' +
    'Reply in plain text only — no markdown, no emojis.';

  async function llm(prompt) {
    const url = 'https://text.pollinations.ai/' + encodeURIComponent(prompt) +
      '?model=openai&system=' + encodeURIComponent(JARVIS_PERSONA) +
      '&private=true';
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = (await r.text()).trim();
      if (!text) throw new Error('empty');
      return text.replace(/\s+/g, ' ').slice(0, 900);
    } catch (e) {
      clearTimeout(timer);
      return null;
    }
  }

  const LLM_FALLBACKS = [
    "I'm afraid my connection to the wider network is unavailable at the moment, sir. I can still handle the essentials — time, timers, weather, calculations and such.",
    "My uplink appears to be having a moment, sir. Do try again in a few seconds, or ask me something local like a timer or a calculation.",
    "The neural network is temporarily unreachable, sir. Terribly sorry — perhaps a classic joke will tide us over?"
  ];
  let llmFallbackIdx = 0;

  /* ---------- main router ---------- */
  async function handle(rawText) {
    let text = (rawText || '').trim();
    if (!text) return { reply: 'I beg your pardon, sir?', speak: false };

    // strip leading wake word (with common mishearing variants)
    text = text.replace(/^(hey |ok |okay )?(jarvis|javis|jervis|java's|jarbis)[,.! ]*/i, '').trim();
    text = text.replace(/^(hey |ok |okay )?j a r v i s[,!. ]*/i, '').trim();
    if (!text) return { reply: 'Yes, sir? I\'m listening.', speak: true };

    const t = Skills.safeMatch(text);

    /* --- easter eggs --- */
    const egg = Skills.easterEgg(t);
    if (egg) return { reply: egg, speak: true };

    /* --- silence / stop --- */
    if (/^(stop|silence|be quiet|shut up|quiet|never ?mind|cancel that)$/.test(t)) {
      return { reply: null, speak: false, action: 'stop' };
    }

    /* --- greetings --- */
    if (/^(hi|hello|hey|good morning|good afternoon|good evening|greetings|yo)\b/.test(t)) {
      return { reply: Skills.greeting(), speak: true };
    }

    /* --- farewell --- */
    if (/(bye|goodbye|see you|good night|goodnight|sleep mode|go to sleep)/.test(t)) {
      return { reply: 'Goodbye, sir. I shall remain on standby.', speak: true };
    }

    /* --- help --- */
    if (/(what can you do|what are you|help|commands|list commands|your abilities)/.test(t)) {
      return { reply: Skills.help(), speak: true };
    }

    /* --- download --- */
    if (/^(download|how (do|can) i (download|save|install)|download (the|this) app|save (you|this)|backup)/.test(t)) {
      try { if (typeof Download !== 'undefined') Download.openMenu(); } catch (e) {}
      return { reply: 'The download menu is open, sir. You can take a standalone copy of me anywhere you like — or grab the full source code.', speak: true };
    }

    /* --- time / date --- */
    if (/(what( i?s|'s)? the time|what time is it|current time|tell me the time|time now)/.test(t)) {
      return { reply: Skills.tellTime(), speak: true };
    }
    if (/(what( i?s|'s)? the date|what day is it|today'?s date|current date|tell me the date)/.test(t)) {
      return { reply: Skills.tellDate(), speak: true };
    }

    /* --- weather --- */
    if (/\bweather\b/.test(t)) {
      const m = text.match(/(?:in|at|for)\s+([a-zA-Z][a-zA-Z\s'-]{1,40}?)\s*(?:\?|$)/i);
      const city = m ? m[1].trim() : null;
      return { reply: await Skills.weather(city), speak: true, action: 'weather' };
    }

    /* --- math --- */
    const mathM = text.match(/([\d+\-*/%().\s^×÷x]{3,})/);
    if (mathM && /[0-9]/.test(mathM[1]) && /[+\-*/^×÷x%]/.test(mathM[1])) {
      const ans = Skills.math(mathM[1]);
      if (ans !== null) return { reply: ans, speak: true };
    }

    /* --- random --- */
    if (/(flip a coin|coin flip|toss a coin|heads or tails)/.test(t)) return { reply: Skills.coin(), speak: true };
    if (/(roll (a |the )?(die|dice)|roll dice)/.test(t)) return { reply: Skills.dice(), speak: true };
    let rm = text.match(/random number (?:between )?(-?\d+)(?: and|-| to )(-?\d+)/i);
    if (rm) return { reply: Skills.rand(+rm[1], +rm[2]), speak: true };

    /* --- jokes / facts / news --- */
    if (/\b(joke|make me laugh|something funny)\b/.test(t)) {
      return { reply: Skills.JOKES[Math.floor(Math.random() * Skills.JOKES.length)], speak: true };
    }
    if (/\b(fact|interesting|did you know)\b/.test(t)) {
      return { reply: Skills.FACTS[Math.floor(Math.random() * Skills.FACTS.length)], speak: true };
    }
    if (/\b(news|headlines)\b/.test(t)) {
      try { return { reply: await Skills.news(), speak: true }; }
      catch (e) { return { reply: "I couldn't fetch the headlines right now, sir. Perhaps the internet is having one of those days.", speak: true }; }
    }

    /* --- timers & reminders --- */
    const timerM = text.match(/(?:set (?:a )?timer for|timer for|start a timer for|remind me in)\s+(\d+)\s*(second|minute|hour)s?/i);
    if (timerM) {
      const n = +timerM[1];
      const unit = timerM[2].toLowerCase()[0];
      const ms = n * (unit === 'h' ? 3600000 : unit === 'm' ? 60000 : 1000);
      if (n > 0 && ms <= 86400000) {
        Skills.setTimer(ms, `${n} ${timerM[2]}${n !== 1 ? 's' : ''}`);
        return { reply: `Timer set for ${n} ${timerM[2]}${n !== 1 ? 's' : ''}, sir. I shall alert you precisely on schedule.`, speak: true, action: 'timers' };
      }
    }
    const remM = text.match(/remind me to\s+(.+?)\s+in\s+(\d+)\s*(seconds?|minutes?|hours?)/i);
    if (remM) {
      const n = +remM[2];
      const unit = remM[3].toLowerCase()[0];
      const ms = n * (unit === 'h' ? 3600000 : unit === 'm' ? 60000 : 1000);
      const label = remM[1].replace(/[.,!?]+$/, '');
      Skills.setTimer(ms, `Reminder: ${label}`);
      return { reply: `Noted, sir. I'll remind you to ${label} in ${n} ${remM[3]}${n !== 1 ? 's' : ''}.`, speak: true, action: 'timers' };
    }
    if (/(cancel|stop|clear|remove) (the |all )?(timer|reminder|alarm)s?/.test(t)) {
      const all = Skills.getTimers();
      if (!all.length) return { reply: 'There are no active timers at the moment, sir.', speak: true };
      all.forEach(x => Skills.clearTimer(x.id));
      return { reply: `All ${all.length} timer${all.length > 1 ? 's' : ''} cancelled, sir.`, speak: true, action: 'timers' };
    }
    if (/^(timer|reminder|alarm)s?$/.test(t)) {
      const all = Skills.getTimers();
      if (!all.length) return { reply: 'No active timers, sir.', speak: true };
      return {
        reply: 'Active timers, sir:\n' + all.map(x => `• ${x.label} — ${msToWords(x.endsAt - Date.now())} remaining`).join('\n'),
        speak: true, action: 'timers'
      };
    }

    /* --- open sites --- */
    const openM = text.match(/^(?:open|launch|go to|take me to|navigate to)\s+(.+)$/i);
    if (openM) {
      const target = openM[1].trim().toLowerCase();
      const url = SITES[target] || SITES[target.replace(/\.(com|org|net)$/, '')] ||
        (/^[a-z0-9-]+\.(com|org|net|io|dev|app|ai)$/.test(target) ? 'https://' + target : null);
      if (url) return { reply: `Opening ${url.replace('https://', '')} for you, sir. 📡 ${url}`, speak: true, openUrl: url };
      const searchUrl = 'https://www.google.com/search?q=' + encodeURIComponent(target);
      return { reply: `I don't have that site on file, sir — running a search instead. 📡 ${searchUrl}`, speak: true, openUrl: searchUrl };
    }

    /* --- searches --- */
    const playM = text.match(/play\s+(.+?)\s+on\s+youtube/i);
    if (playM) {
      const u = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(playM[1]);
      return { reply: `Queuing up "${playM[1]}" on YouTube, sir. 📡 ${u}`, speak: true, openUrl: u };
    }
    const searchM = text.match(/(?:search|google|look up|lookup|find)\s+(?:google|youtube|wikipedia|maps|github)?\s*(?:for\s+|about\s+)?(.{2,120})/i);
    if (searchM && /^(search|google|look up|lookup|find)/i.test(text)) {
      const engine = /youtube/i.test(text) ? 'https://www.youtube.com/results?search_query='
        : /wikipedia/i.test(text) ? 'https://en.wikipedia.org/w/index.php?search='
        : /maps/i.test(text) ? 'https://www.google.com/maps/search/'
        : /github/i.test(text) ? 'https://github.com/search?q='
        : 'https://www.google.com/search?q=';
      const u = engine + encodeURIComponent(searchM[1]);
      return { reply: `Searching for "${searchM[1]}" — right away, sir. 📡 ${u}`, speak: true, openUrl: u };
    }

    /* --- dictionary --- */
    const defM = text.match(/^(?:define|meaning of|what does)\s+(.+?)(?:\s+mean)?$/i);
    if (defM && defM[1].split(/\s+/).length <= 3) {
      try { return { reply: await Skills.define(defM[1]), speak: true }; }
      catch (e) { /* fall through to LLM */ }
    }

    /* --- wikipedia ("who/what is X") --- */
    const whoM = text.match(/^(?:who is|who was|what is|what was|what are|tell me about|explain|describe)\s+(.{2,80})$/i);
    if (whoM) {
      const topic = whoM[1].replace(/[?!.]+$/, '').trim();
      try {
        return { reply: await Skills.wiki(topic), speak: true };
      } catch (e) { /* fall through to LLM */ }
    }

    /* --- system status --- */
    if (/(system status|status report|diagnostics|battery (level|status)|how much battery)/.test(t)) {
      return { reply: await Skills.status(), speak: true, action: 'status' };
    }

    /* --- thanks handled by easter egg above --- */

    /* --- free LLM fallback for open-ended questions --- */
    const reply = await llm(text);
    if (reply) return { reply, speak: true, action: 'llm' };
    return { reply: LLM_FALLBACKS[llmFallbackIdx++ % LLM_FALLBACKS.length], speak: true };
  }

  function msToWords(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ${s % 60}s`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }

  return { handle, msToWords };
})();
