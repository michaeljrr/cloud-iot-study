/* Cloud IoT revision site — shared runtime: nav, theme, helpers, charts, waveforms, progress. */
(function () {
  'use strict';

  const PAGES = [
    { id: 'home', file: 'index.html', title: 'Home', short: 'Home' },
    { id: 'embedded', file: 'embedded.html', title: 'Embedded devices & I/O', short: 'Embedded', lectures: 'L2–L3' },
    { id: 'sensors', file: 'sensors.html', title: 'Sensors & IMU fusion', short: 'Sensors', lectures: 'L4' },
    { id: 'framework', file: 'framework.html', title: 'IoT overview, framework & API gateways', short: 'Framework', lectures: 'L1, L5' },
    { id: 'protocols', file: 'protocols.html', title: 'IoT protocols: MQTT & CoAP', short: 'MQTT/CoAP', lectures: 'L6' },
    { id: 'containers', file: 'containers.html', title: 'Containers & Docker', short: 'Docker', lectures: 'L7–L10' },
    { id: 'kubernetes', file: 'kubernetes.html', title: 'Kubernetes (Dell)', short: 'Kubernetes', lectures: 'Dell guide' },
    { id: 'localisation', file: 'localisation.html', title: 'Localisation', short: 'Localisation', lectures: 'L11–L12' },
    { id: 'uwb', file: 'uwb.html', title: 'UWB ranging', short: 'UWB', lectures: 'L13' },
    { id: 'radar', file: 'radar.html', title: 'Radar & ISAC', short: 'Radar/ISAC', lectures: 'L14–L15' },
    { id: 'networking', file: 'networking.html', title: 'BLE & mesh networking', short: 'BLE/Mesh', lectures: 'L16–L17' },
    { id: 'rfid', file: 'rfid.html', title: 'RFID & sensing applications', short: 'RFID', lectures: 'L18' },
    { id: 'ai', file: 'ai.html', title: 'Cloud & on-device AI', short: 'AI', lectures: 'L19–L20' },
    { id: 'extras', file: 'extras.html', title: 'Extra topics', short: 'Extras', lectures: 'Beyond slides' },
    { id: 'flashcards', file: 'flashcards.html', title: 'Flashcards', short: 'Flashcards' },
    { id: 'quiz', file: 'quiz.html', title: 'Question bank', short: 'Questions' },
    { id: 'cheatsheet', file: 'cheatsheet.html', title: 'Formula sheet', short: 'Formula sheet' },
  ];
  const TOPIC_IDS = PAGES.filter(p => p.lectures).map(p => p.id);

  // ---------- storage (safe) ----------
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem('ciot.' + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) { try { localStorage.setItem('ciot.' + key, JSON.stringify(value)); } catch (e) { /* ignore */ } },
  };

  // ---------- theme ----------
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
  }
  applyTheme(store.get('theme', 'auto'));

  // ---------- DOM helpers ----------
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...children) {
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
    for (const c of children.flat()) if (c !== null && c !== undefined) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }

  // ---------- number helpers ----------
  function fmt(x, d = 3) {
    if (x === null || x === undefined || Number.isNaN(x)) return '—';
    if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
    const ax = Math.abs(x);
    if (ax !== 0 && (ax < 1e-3 || ax >= 1e7)) return x.toExponential(Math.max(1, d - 1)).replace('e', '×10^');
    const r = Number(x.toFixed(d));
    return r.toLocaleString('en-US', { maximumFractionDigits: d });
  }
  // SI formatting with unit, e.g. fmtSI(0.00012,'s') => 120 µs
  function fmtSI(x, unit = '', d = 3) {
    if (!Number.isFinite(x)) return fmt(x) + ' ' + unit;
    if (x === 0) return '0 ' + unit;
    const prefixes = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
    const ax = Math.abs(x);
    for (const [f, p] of prefixes) if (ax >= f * 0.9999) return fmt(x / f, d) + ' ' + p + unit;
    return fmt(x / 1e-12, d) + ' p' + unit;
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  const randint = (a, b) => Math.floor(rand(a, b + 1));
  const choice = arr => arr[Math.floor(Math.random() * arr.length)];
  function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function gauss(mu = 0, sigma = 1) { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return mu + sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  // seeded RNG for reproducible demos
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function seededGauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); while (v === 0) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function linfit(xs, ys) {
    const n = xs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; }
    const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    return { slope, intercept: (sy - slope * sx) / n };
  }
  const toBin = (n, bits) => (n >>> 0).toString(2).padStart(bits, '0').slice(-bits);
  const hex2 = n => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
  const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const COLORS = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'];
  const color = i => cssVar(COLORS[i % COLORS.length]) || '#2f6fdf';

  function niceTicks(min, max, count = 6) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min;
    const step0 = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const norm = step0 / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const start = Math.ceil(min / step - 1e-9) * step;
    const ticks = [];
    for (let v = start; v <= max + step * 1e-6; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return ticks;
  }

  /**
   * Line/scatter plot as SVG.
   * opts: { width, height, xlabel, ylabel, xlim:[a,b], ylim:[a,b], series:[{x,y,label,color,dash,mode:'line'|'points'|'step', width}],
   *         vlines:[{x,label,color}], hlines:[{y,label,color}], points:[{x,y,label,color,r}] }
   */
  function plot(container, opts) {
    remember(container, () => plot(container, opts));
    const W = opts.width || 680, H = opts.height || 300;
    const m = { l: 58, r: 16, t: 14, b: 44 };
    let xs = [], ys = [];
    for (const se of opts.series || []) { xs = xs.concat(se.x); ys = ys.concat(se.y.filter(Number.isFinite)); }
    for (const p of opts.points || []) { xs.push(p.x); ys.push(p.y); }
    let [x0, x1] = opts.xlim || [Math.min(...xs), Math.max(...xs)];
    let [y0, y1] = opts.ylim || [Math.min(...ys), Math.max(...ys)];
    if (!opts.ylim) { const pad = (y1 - y0) * 0.08 || 1; y0 -= pad; y1 += pad; }
    if (x0 === x1) { x0 -= 1; x1 += 1; }
    const X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r);
    const Y = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' });
    const grid = cssVar('--border'), muted = cssVar('--muted');
    for (const t of niceTicks(x0, x1, opts.xticks || 7)) {
      if (t < x0 - 1e-9 || t > x1 + 1e-9) continue;
      svg.append(s('line', { x1: X(t), x2: X(t), y1: m.t, y2: H - m.b, stroke: grid, 'stroke-width': 1 }));
      svg.append(s('text', { x: X(t), y: H - m.b + 15, 'text-anchor': 'middle', 'font-size': 11, fill: muted }, fmt(t, 3)));
    }
    for (const t of niceTicks(y0, y1, opts.yticks || 6)) {
      if (t < y0 - 1e-9 || t > y1 + 1e-9) continue;
      svg.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), stroke: grid, 'stroke-width': 1 }));
      svg.append(s('text', { x: m.l - 6, y: Y(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: muted }, fmt(t, 3)));
    }
    svg.append(s('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'none', stroke: muted, 'stroke-width': 1 }));
    if (opts.xlabel) svg.append(s('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12 }, opts.xlabel));
    if (opts.ylabel) svg.append(s('text', { x: 14, y: (m.t + H - m.b) / 2, 'text-anchor': 'middle', 'font-size': 12, transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, opts.ylabel));
    const clipId = 'clip' + Math.random().toString(36).slice(2);
    svg.append(s('defs', null, s('clipPath', { id: clipId }, s('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b }))));
    const g = s('g', { 'clip-path': `url(#${clipId})` });
    svg.append(g);
    (opts.series || []).forEach((se, i) => {
      const c = se.color || color(i);
      if (se.mode === 'points') {
        se.x.forEach((xv, k) => { if (Number.isFinite(se.y[k])) g.append(s('circle', { cx: X(xv), cy: Y(se.y[k]), r: se.r || 2.5, fill: c, opacity: se.opacity || 0.85 })); });
      } else {
        let d = '';
        let pen = false;
        se.x.forEach((xv, k) => {
          const yv = se.y[k];
          if (!Number.isFinite(yv)) { pen = false; return; }
          if (se.mode === 'step' && pen) d += `H${X(xv).toFixed(1)}V${Y(yv).toFixed(1)}`;
          else d += (pen ? 'L' : 'M') + X(xv).toFixed(1) + ',' + Y(yv).toFixed(1);
          pen = true;
        });
        g.append(s('path', { d, fill: 'none', stroke: c, 'stroke-width': se.width || 2, 'stroke-dasharray': se.dash || null, 'stroke-linejoin': 'round' }));
      }
    });
    for (const v of opts.vlines || []) {
      g.append(s('line', { x1: X(v.x), x2: X(v.x), y1: m.t, y2: H - m.b, stroke: v.color || muted, 'stroke-dasharray': '4 3', 'stroke-width': 1.3 }));
      if (v.label) svg.append(s('text', { x: X(v.x) + 4, y: m.t + 12, 'font-size': 11, fill: v.color || muted }, v.label));
    }
    for (const v of opts.hlines || []) {
      g.append(s('line', { x1: m.l, x2: W - m.r, y1: Y(v.y), y2: Y(v.y), stroke: v.color || muted, 'stroke-dasharray': '4 3', 'stroke-width': 1.3 }));
      if (v.label) svg.append(s('text', { x: W - m.r - 4, y: Y(v.y) - 4, 'text-anchor': 'end', 'font-size': 11, fill: v.color || muted }, v.label));
    }
    for (const p of opts.points || []) {
      g.append(s('circle', { cx: X(p.x), cy: Y(p.y), r: p.r || 4, fill: p.color || color(0), stroke: cssVar('--surface'), 'stroke-width': 1.5 }));
      if (p.label) svg.append(s('text', { x: X(p.x) + 6, y: Y(p.y) - 6, 'font-size': 11 }, p.label));
    }
    container.innerHTML = '';
    const wrap = h('div', { class: 'chart' });
    wrap.append(svg);
    container.append(wrap);
    const labelled = (opts.series || []).filter(se => se.label);
    if (labelled.length) {
      const lg = h('div', { class: 'legend' });
      (opts.series || []).forEach((se, i) => { if (se.label) lg.append(h('span', null, h('i', { style: `background:${se.color || color(i)}` }), se.label)); });
      container.append(lg);
    }
    return { svg, X, Y };
  }

  /**
   * Digital timing diagram.
   * rows: [{ name, kind:'clock'|'bits', values:[0|1|'z'|'x'|null ...] (one per unit), labels:[text per unit], highlight:[bool] }]
   * opts: { unit: px per time unit, rowH, marks:[{t,label}] (vertical markers in units) , halfClock: clock rows have values per half unit }
   */
  function wave(container, rows, opts = {}) {
    remember(container, () => wave(container, rows, opts));
    const unit = opts.unit || 34, rowH = opts.rowH || 46, nameW = opts.nameW || 70;
    const n = Math.max(...rows.map(r => r.kind === 'clock' ? r.values.length / 2 : r.values.length));
    const W = nameW + n * unit + 12, H = rows.length * rowH + (opts.marks ? 18 : 6) + 4;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'wave-svg' });
    const fg = cssVar('--text'), muted = cssVar('--muted'), accent = cssVar('--accent'), hl = cssVar('--accent-soft');
    const top = opts.marks ? 18 : 4;
    for (let k = 0; k <= n; k++) svg.append(s('line', { x1: nameW + k * unit, x2: nameW + k * unit, y1: top, y2: H, stroke: cssVar('--border'), 'stroke-width': 0.7, 'stroke-dasharray': '2 3' }));
    (opts.marks || []).forEach(mk => {
      svg.append(s('line', { x1: nameW + mk.t * unit, x2: nameW + mk.t * unit, y1: 12, y2: H, stroke: mk.color || accent, 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }));
      svg.append(s('text', { x: nameW + mk.t * unit, y: 10, 'text-anchor': 'middle', 'font-size': 10, fill: mk.color || accent }, mk.label));
    });
    rows.forEach((r, ri) => {
      const y0 = top + ri * rowH + 8, yH = y0, yL = y0 + rowH - 22, yM = (yH + yL) / 2;
      svg.append(s('text', { x: 4, y: yM + 4, 'font-size': 12, 'font-weight': 600 }, r.name));
      const per = r.kind === 'clock' ? unit / 2 : unit;
      let d = '', prev = null;
      r.values.forEach((v, k) => {
        const xa = nameW + k * per, xb = xa + per;
        if (r.highlight && r.highlight[k]) svg.append(s('rect', { x: xa, y: yH - 3, width: per, height: yL - yH + 6, fill: hl }));
        if (v === 'z' || v === 'x' || v === null) {
          if (v === 'x') { svg.append(s('path', { d: `M${xa},${yH}L${xb},${yL}M${xa},${yL}L${xb},${yH}`, stroke: muted, 'stroke-width': 0.8, fill: 'none' })); }
          svg.append(s('line', { x1: xa, x2: xb, y1: yM, y2: yM, stroke: muted, 'stroke-width': 1.5, 'stroke-dasharray': v === 'z' ? '4 3' : null }));
          prev = null; return;
        }
        const y = v ? yH : yL;
        if (prev === null) d += `M${xa},${y}`;
        else if (prev !== v) d += `L${xa},${y}`;
        d += `L${xb},${y}`;
        prev = v;
        if (r.labels && r.labels[k] !== undefined && r.labels[k] !== '') svg.append(s('text', { x: (xa + xb) / 2, y: yL + 14, 'text-anchor': 'middle', 'font-size': 10, fill: muted }, r.labels[k]));
      });
      svg.append(s('path', { d, fill: 'none', stroke: r.color || fg, 'stroke-width': 2, 'stroke-linejoin': 'miter' }));
    });
    container.innerHTML = '';
    const wrap = h('div', { class: 'chart' }); wrap.append(svg); container.append(wrap);
    return svg;
  }

  // Heatmap on canvas: fn(x,y)->value, colormap viridis-like
  function heatmap(canvas, { xlim, ylim, fn, res = 160, vmax, log = false }) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const img = ctx.createImageData(res, res);
    const vals = new Float64Array(res * res);
    let mn = Infinity, mx = -Infinity;
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
      const x = xlim[0] + (i + 0.5) / res * (xlim[1] - xlim[0]);
      const y = ylim[1] - (j + 0.5) / res * (ylim[1] - ylim[0]);
      let v = fn(x, y); if (log) v = Math.log10(v + 1e-6);
      vals[j * res + i] = v; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    if (vmax !== undefined) mx = log ? Math.log10(vmax) : vmax;
    for (let k = 0; k < vals.length; k++) {
      const t = Math.min(1, Math.max(0, (vals[k] - mn) / (mx - mn || 1)));
      const [r, g, b] = viridis(1 - t);
      img.data[4 * k] = r; img.data[4 * k + 1] = g; img.data[4 * k + 2] = b; img.data[4 * k + 3] = 255;
    }
    const off = document.createElement('canvas'); off.width = res; off.height = res;
    off.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, W, H);
    return { X: x => (x - xlim[0]) / (xlim[1] - xlim[0]) * W, Y: y => (ylim[1] - y) / (ylim[1] - ylim[0]) * H, min: mn, max: mx };
  }
  function viridis(t) {
    const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
    const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
    return stops[i].map((c, k) => Math.round(c + f * (stops[i + 1][k] - c)));
  }

  // ---------- page chrome ----------
  function buildChrome() {
    const pageId = document.body.dataset.page || 'home';
    const header = h('header', { class: 'site-header' });
    const bar = h('div', { class: 'bar' });
    const nav = h('nav', { class: 'site-nav', 'aria-label': 'Topics' });
    for (const p of PAGES) nav.append(h('a', { href: p.file, class: p.id === pageId ? 'active' : null, title: p.lectures ? `${p.title} (${p.lectures})` : p.title }, p.short));
    const toggle = h('button', { class: 'icon-btn nav-toggle', 'aria-label': 'Menu', onclick: () => nav.classList.toggle('open') }, '☰');
    const theme = h('button', { class: 'icon-btn', title: 'Toggle theme', onclick: () => {
      const cur = store.get('theme', 'auto');
      const next = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto';
      store.set('theme', next); applyTheme(next); theme.textContent = themeLabel(next);
      document.dispatchEvent(new Event('themechange'));
    } }, themeLabel(store.get('theme', 'auto')));
    bar.append(h('a', { class: 'brand', href: 'index.html' }, '50.046 ', h('span', null, 'Cloud IoT'), ' revision'), toggle, h('div', { class: 'spacer' }), nav, theme);
    header.append(bar);
    document.body.prepend(header);
    document.body.append(h('footer', { class: 'site-footer' },
      'Built for revising 50.046 Cloud Computing & IoT. ',
      h('span', { class: 'badge-extra' }, 'Extra'), ' marks material that goes beyond the course slides.'));

    // auto TOC
    const toc = $('.toc');
    if (toc) {
      toc.append(h('h4', null, 'On this page'));
      $$('.content h2, .content h3.toc-item').forEach((hd, i) => {
        if (!hd.id) hd.id = (hd.textContent || 's').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sec' + i;
        toc.append(h('a', { href: '#' + hd.id, class: hd.tagName === 'H3' ? 'sub' : null }, hd.textContent.replace(/Extra$/i, '').trim()));
      });
    }
    // progress checkbox for topic pages
    const slot = $('[data-progress]');
    if (slot && TOPIC_IDS.includes(pageId)) {
      const prog = store.get('progress', {});
      const cb = h('input', { type: 'checkbox' });
      cb.checked = !!prog[pageId];
      cb.addEventListener('change', () => { const p = store.get('progress', {}); p[pageId] = cb.checked; store.set('progress', p); });
      slot.append(h('label', { class: 'progress-check' }, cb, 'Mark this topic as revised'));
    }
    // links to practise
    $$('[data-practice]').forEach(el => {
      const t = el.dataset.practice;
      el.append(h('a', { class: 'btn', href: `quiz.html?topic=${t}` }, 'Practise questions'), ' ',
        h('a', { class: 'btn secondary', href: `flashcards.html?deck=${t}` }, 'Flashcards'));
    });
  }
  function themeLabel(t) { return t === 'dark' ? '☾ Dark' : t === 'light' ? '☀ Light' : '◐ Auto'; }

  // re-render charts when the theme changes (plot/wave remember their latest arguments per container)
  const live = new Map();
  function remember(container, fn) { live.set(container, fn); }
  function rerenderAll() { for (const [el, fn] of live) { if (el.isConnected) fn(); else live.delete(el); } }
  function onRender(fn) { fn(); }
  document.addEventListener('themechange', rerenderAll);
  if (window.matchMedia) { const mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', rerenderAll); }

  // read numeric inputs inside a lab
  function num(el) { const v = parseFloat(typeof el === 'string' ? $(el).value : el.value); return Number.isFinite(v) ? v : 0; }
  // wire every input in a root to a callback
  function bind(root, fn) { $$('input, select, textarea', root).forEach(i => i.addEventListener('input', fn)); fn(); }

  /**
   * Click-to-sort matching game. cfg: { buckets:[{id,label}], items:[{text,bucket,why}] }
   * Click an item chip, then click a bucket. Correct items lock in; wrong ones flash and show why.
   */
  function matchGame(container, cfg) {
    container.innerHTML = '';
    let selected = null, correct = 0, tries = 0;
    const pool = h('div', { style: 'margin-bottom:8px' });
    const status = h('div', { class: 'small muted', style: 'margin:6px 0' });
    const feedback = h('div', { class: 'small', style: 'min-height:1.4em' });
    const grid = h('div', { class: 'match-grid' });
    const bucketEls = {};
    for (const b of cfg.buckets) {
      const el = h('div', { class: 'bucket' }, h('b', null, b.label));
      el.addEventListener('click', () => {
        if (!selected) return;
        tries++;
        const it = selected.item;
        if (it.bucket === b.id || (Array.isArray(it.bucket) && it.bucket.includes(b.id))) {
          selected.el.classList.remove('sel'); selected.el.classList.add('ok');
          el.append(selected.el); correct++;
          feedback.innerHTML = '<span class="good-text">Correct.</span> ' + (it.why || '');
        } else {
          selected.el.classList.add('no'); const e2 = selected.el; setTimeout(() => e2.classList.remove('no'), 700);
          const right = cfg.buckets.find(x => x.id === (Array.isArray(it.bucket) ? it.bucket[0] : it.bucket));
          feedback.innerHTML = `<span class="bad-text">Not quite.</span> “${it.text}” doesn't belong in ${b.label}. Try again.`;
          if (cfg.revealOnWrong) feedback.innerHTML += ` (Answer: ${right.label})`;
        }
        selected = null;
        status.textContent = `${correct}/${cfg.items.length} placed · ${tries} attempts`;
        if (correct === cfg.items.length) status.innerHTML = `<span class="good-text">All placed!</span> ${tries} attempts (${Math.round(100 * correct / tries)}% first-time accuracy).`;
      });
      bucketEls[b.id] = el; grid.append(el);
    }
    for (const it of shuffle(cfg.items)) {
      const chip = h('span', { class: 'chip' }, it.text);
      chip.addEventListener('click', () => {
        if (chip.classList.contains('ok')) return;
        if (selected) selected.el.classList.remove('sel');
        selected = { el: chip, item: it }; chip.classList.add('sel');
      });
      pool.append(chip);
    }
    status.textContent = `0/${cfg.items.length} placed. Click an item, then click the box it belongs in.`;
    container.append(pool, status, feedback, grid,
      h('button', { class: 'btn secondary', style: 'margin-top:8px', onclick: () => matchGame(container, cfg) }, 'Reset'));
  }

  window.CIOT = { PAGES, TOPIC_IDS, store, $, $$, h, s, fmt, fmtSI, rand, randint, choice, shuffle, gauss, mulberry32, seededGauss, linfit, toBin, hex2, cssVar, color, plot, wave, heatmap, onRender, remember, num, bind, matchGame, C: 3e8 };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildChrome);
  else buildChrome();
})();
