/* ============================================================
   J.A.R.V.I.S — download center
   • Standalone build: a single self-contained J.A.R.V.I.S.html
     (also prebuilt at the repo root via tools/build.py)
   • Source bundle: a dependency-free ZIP of the whole project
     (store method, built with a tiny built-in zip writer)
   ============================================================ */
'use strict';

const Download = (() => {

  const FONTS_LINKS_FALLBACK = [
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    '<link href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;800&family=Rajdhani:wght@300;400;500;600;700&family=Share+Tech+Mono&display=swap" rel="stylesheet">'
  ].join('\n');

  const JS_FILES = ['visuals.js', 'speech.js', 'skills.js', 'engine.js', 'download.js', 'app.js'];
  const SOURCE_FILES = [
    'index.html', 'README.md', 'tools/build.py',
    'assets/css/style.css', 'assets/img/favicon.svg',
    ...JS_FILES.map(f => 'assets/js/' + f)
  ];

  // pristine body markup, captured before anything boots or logs
  const PRISTINE_BODY = (typeof document !== 'undefined' && document.body)
    ? document.body.innerHTML : '';

  /* remove script/link tags from the captured markup (they get re-inlined) */
  function stripTags(html) {
    return html
      .replace(/<script[\s\S]*?<\/(script)>/gi, '')
      .replace(/<link\b[^>]*>/gi, '');
  }

  async function fetchText(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  }

  function fontsLinks() {
    try {
      const links = [...document.head.querySelectorAll('link[rel="preconnect"], link[rel="stylesheet"]')]
        .filter(l => l.id !== 'jarvis-style')
        .map(l => l.outerHTML);
      if (links.length) return links.join('\n');
    } catch (e) {}
    return FONTS_LINKS_FALLBACK;
  }

  /* ---------------- standalone single-file build ---------------- */
  async function buildStandalone() {
    let css, js, faviconHref;
    if (window.__STANDALONE__) {
      // already standalone → self-replicate from the inlined resources
      css = document.getElementById('jarvis-style').textContent;
      js = document.getElementById('jarvis-js').textContent;
      faviconHref = document.getElementById('jarvis-favicon').getAttribute('href');
    } else {
      css = await fetchText('assets/css/style.css');
      js = (await Promise.all(JS_FILES.map(f => fetchText('assets/js/' + f)))).join('\n');
      const favicon = await fetchText('assets/img/favicon.svg');
      faviconHref = 'data:image/svg+xml;utf8,' + encodeURIComponent(favicon);
    }
    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="UTF-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
      '<title>J.A.R.V.I.S — Personal Assistant</title>',
      '<meta name="description" content="A free, browser-based personal AI assistant inspired by J.A.R.V.I.S from Iron Man. Voice-controlled, holographic UI, zero cost.">',
      fontsLinks(),
      '<link rel="icon" type="image/svg+xml" id="jarvis-favicon" href="' + faviconHref + '">',
      '<script>window.__STANDALONE__ = true;' + '</scr' + 'ipt>',
      '<style id="jarvis-style">' + css + '</style>',
      '</head>',
      '<body>',
      stripTags(PRISTINE_BODY),
      '<script id="jarvis-js">' + js + '</scr' + 'ipt>',
      '</body>',
      '</html>'
    ].join('\n');
  }

  /* ---------------- minimal ZIP writer (store, no deps) ---------------- */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function makeZip(files) {
    const enc = new TextEncoder();
    const parts = [];
    const cd = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const crc = crc32(f.data);

      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);            // version needed
      lh.setUint16(6, 0x0800, true);        // flags: UTF-8 names
      lh.setUint16(8, 0, true);             // method: store
      lh.setUint16(10, dosTime, true);
      lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, f.data.length, true);
      lh.setUint32(22, f.data.length, true);
      lh.setUint16(26, nameBytes.length, true);
      lh.setUint16(28, 0, true);            // extra len
      parts.push(new Uint8Array(lh.buffer), nameBytes, f.data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);            // version made by
      ch.setUint16(6, 20, true);            // version needed
      ch.setUint16(8, 0x0800, true);        // flags
      ch.setUint16(10, 0, true);            // method: store
      ch.setUint16(12, dosTime, true);
      ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, f.data.length, true);
      ch.setUint32(24, f.data.length, true);
      ch.setUint16(28, nameBytes.length, true);
      ch.setUint16(30, 0, true);            // extra len
      ch.setUint16(32, 0, true);            // comment len
      ch.setUint16(34, 0, true);            // disk number start
      ch.setUint16(36, 0, true);            // internal attrs
      ch.setUint32(38, 0, true);            // external attrs
      ch.setUint32(42, offset, true);       // local header offset
      cd.push(new Uint8Array(ch.buffer), nameBytes);

      offset += 30 + nameBytes.length + f.data.length;
    }

    const cdSize = cd.reduce((s, b) => s + b.length, 0);
    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(4, 0, true);
    eocd.setUint16(6, 0, true);
    eocd.setUint16(8, files.length, true);
    eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, cdSize, true);
    eocd.setUint32(16, offset, true);
    eocd.setUint16(20, 0, true);            // comment len
    parts.push(...cd, new Uint8Array(eocd.buffer));

    return new Blob(parts, { type: 'application/zip' });
  }

  /* ---------------- source bundle ---------------- */
  async function sourceZip() {
    const files = [];
    for (const p of SOURCE_FILES) {
      const text = await fetchText(p);
      files.push({ name: p, data: new TextEncoder().encode(text) });
    }
    files.push({ name: 'J.A.R.V.I.S.html', data: new TextEncoder().encode(await buildStandalone()) });
    return makeZip(files);
  }

  function saveBlob(blob, filename) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 5000);
  }

  /* ---------------- menu ---------------- */
  let menuOpen = false;

  function openMenu() {
    const m = document.getElementById('download-menu');
    if (!m) return;
    m.classList.remove('hidden');
    menuOpen = true;
  }
  function closeMenu() {
    const m = document.getElementById('download-menu');
    if (m) m.classList.add('hidden');
    menuOpen = false;
  }

  function init() {
    const btn = document.getElementById('btn-download');
    const menu = document.getElementById('download-menu');
    if (!btn || !menu) return;

    btn.addEventListener('click', e => {
      e.stopPropagation();
      menuOpen ? closeMenu() : openMenu();
    });
    document.addEventListener('click', e => {
      if (menuOpen && !menu.contains(e.target)) closeMenu();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

    const dlStandalone = document.getElementById('dl-standalone');
    dlStandalone.addEventListener('click', async () => {
      closeMenu();
      try {
        const html = await buildStandalone();
        saveBlob(new Blob([html], { type: 'text/html' }), 'J.A.R.V.I.S.html');
        Visuals.toast('Standalone build ready — check your downloads, sir.');
      } catch (e) {
        Visuals.toast('Could not build the file, sir: ' + e.message);
      }
    });

    const dlZip = document.getElementById('dl-zip');
    dlZip.addEventListener('click', async () => {
      closeMenu();
      if (window.__STANDALONE__) {
        Visuals.toast('The source bundle needs the online version, sir. Grab it from the GitHub repo instead.');
        return;
      }
      try {
        Visuals.toast('Assembling source package…');
        const blob = await sourceZip();
        saveBlob(blob, 'J.A.R.V.I.S-source.zip');
        Visuals.toast('Source package ready — check your downloads, sir.');
      } catch (e) {
        Visuals.toast('Could not assemble the package, sir: ' + e.message);
      }
    });

    // "open in new tab" only makes sense when the app is served
    const dlOpen = document.getElementById('dl-open');
    if (window.__STANDALONE__) dlOpen.classList.add('hidden');
  }

  return { init, buildStandalone, sourceZip, makeZip, crc32, openMenu, closeMenu };
})();
