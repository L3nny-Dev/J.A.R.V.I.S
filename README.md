# 🤖 J.A.R.V.I.S — Just A Rather Very Intelligent System

A **100% free, voice-controlled personal AI assistant** for your browser, inspired by J.A.R.V.I.S from the Iron Man films. Holographic HUD, animated arc reactor, voice in / voice out — and **not a single penny spent**: no API keys, no accounts, no paid services.

> ⚖️ **A note on "the real film voice":** J.A.R.V.I.S's actual movie voice is actor **Paul Bettany's copyrighted performance**, so it cannot legally be included. Instead, J.A.R.V.I.S uses the closest **free British male voices** available — the classic **"Brian"** TTS voice (StreamElements, free & keyless) with **Google UK English Male** and other browser voices as fallback. The result is a refined, butler-like British AI that captures the character's feel.

---

## ✨ Features

| Category | What it does |
|---|---|
| 🎙️ **Voice control** | Speak naturally, wake word ("Jarvis"), live mic waveform, spoken replies |
| 🕐 **Time & date** | "What time is it?" |
| 🌤️ **Weather** | Live weather for any city or your location (Open-Meteo, free & keyless) |
| 📚 **Knowledge** | "Who is Nikola Tesla?" (Wikipedia), "Define 'serendipity'" (dictionary) |
| 🧮 **Calculator** | "What is 128 × 42 / 6" — safe math parser |
| ⏰ **Timers & reminders** | "Set a timer for 5 minutes", "Remind me to call mom in 20 minutes" |
| 🌐 **Web control** | "Open youtube", "Search google for jetpacks", "Play lo-fi on youtube" |
| 📰 **News** | Top tech headlines (Hacker News API) |
| 🎲 **Randomness** | Coin flips, dice, random numbers |
| 💻 **System status** | Battery, memory, uplink — "System status" |
| 😂 **Personality** | Jokes, facts, dry British wit, and a few Iron Man easter eggs ("I love you 3000", "Party protocol", "Suit up") |
| 🧠 **Free AI brain** | Open-ended questions answered by a free keyless LLM (Pollinations) with a J.A.R.V.I.S persona |
| ✨ **Cool visuals** | Animated arc reactor, starfield, HUD panels, boot sequence, typewriter console |

## ⬇️ Download

**Easiest:** open the app and click the **Download button** (top-right of the HUD) — or just say/type *"download"*:

- **💾 Standalone app** — a single `J.A.R.V.I.S.html` file. Save it anywhere, double-click it, and J.A.R.V.I.S runs. No server, no install. Works fully offline for time, timers, math, jokes & easter eggs (weather/AI need internet).
- **🗜️ Full source code** — the whole project in one `.zip`, ready to host or edit.

You can also grab the prebuilt standalone directly from this repo: [`J.A.R.V.I.S.html`](J.A.R.V.I.S.html) (open it → Download raw file).

**After editing the source**, regenerate the standalone file:
```bash
python3 tools/build.py
```
(The in-app Download button always assembles a fresh build on the fly, so the committed file is just a convenience copy.)

## 🚀 How to run

No install, no dependencies. Two options:

**Option A — any static server** (recommended):
```bash
cd J.A.R.V.I.S
python3 -m http.server 8000
# open http://localhost:8000
```

**Option B — double-click `index.html`** (most features work, but Chrome's speech recognition and some APIs prefer http(s)).

> 🖥️ **Browser:** use **Chrome or Edge** for full voice input (Web Speech API). Firefox/Safari still get text commands, spoken replies, and all visuals.

## 💰 How it stays free

Every service used is free and requires **no API key**:

- **Voice out** — StreamElements TTS (`voice=Brian`) → falls back to the browser's built-in SpeechSynthesis (Google UK English Male, Daniel, Arthur…)
- **Voice in** — your browser's built-in Web Speech API
- **Weather** — [Open-Meteo](https://open-meteo.com) (no key)
- **Knowledge** — [Wikipedia REST API](https://en.wikipedia.org/api/rest_v1/), [dictionaryapi.dev](https://dictionaryapi.dev)
- **News** — [Hacker News API](https://github.com/HackerNews/API)
- **Open-ended AI** — [Pollinations](https://pollinations.ai) free text API (no key)

If a service is unreachable, J.A.R.V.I.S degrades gracefully with an in-character apology and keeps all offline skills (time, timers, math, jokes, easter eggs) working.

## 🗣️ Talking to J.A.R.V.I.S

- **Click the mic** (or `Ctrl+Space`) and speak — e.g. *"What's the weather in Tokyo?"*
- **Type** in the input bar and press Enter — same brains
- **Wake word:** enable *"Jarvis"* in **Settings** and just say *"Jarvis, set a timer for 5 minutes"* hands-free (keeps the mic open — heavier on battery)
- Voice reply happens automatically; click the mic again or say *"Stop"* to interrupt

## ⚙️ Settings

Open the gear icon to change the voice (Brian vs. your system's British voices), speaking rate, wake word, interface sounds, and auto-opening of sites. Settings persist in your browser.

## 🔒 Privacy

- Speech recognition is processed by your browser (Chrome/Edge send audio to Google's speech service).
- Commands may be sent to the free public APIs listed above (weather, Wikipedia, dictionary, news, Pollinations LLM).
- **No accounts, no tracking, no analytics, no cost.** Nothing is stored except your settings, timers, and last weather location — all locally in your browser.

## 🗂️ Project layout

```
index.html            — the HUD shell
J.A.R.V.I.S.html      — standalone single-file build (generated)
assets/css/style.css  — holographic theme
assets/js/visuals.js  — starfield, arc reactor, waveform, sounds, boot sequence
assets/js/speech.js   — voice out (Brian/browser TTS) + voice in (Web Speech API)
assets/js/skills.js   — every built-in ability (weather, wiki, timers, …)
assets/js/engine.js   — intent routing + free LLM fallback
assets/js/download.js — download center (standalone build + source ZIP)
assets/js/app.js      — state machine, transcript, settings, wake word
tools/build.py        — builds J.A.R.V.I.S.html from the source
```

*J.A.R.V.I.S and Iron Man are trademarks of Marvel. This is a non-commercial fan project for personal use.*
