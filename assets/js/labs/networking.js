/* Networking labs: modulation, antenna, BLE hopping/AFH, ATT/L2CAP, battery, flooding, Dijkstra, route metrics */
(function () {
  const { $, h, s, fmt, fmtSI, plot, num, bind, color, matchGame, remember, C } = CIOT;
  const hexBytes = str => (str.match(/[0-9a-fA-F]{1,2}/g) || []).map(x => parseInt(x, 16));
  const hx = b => b.toString(16).toUpperCase().padStart(2, '0');
  const le16 = v => [v & 0xff, (v >> 8) & 0xff];

  // ---------- modulation ----------
  bind($('#lab-mod'), () => {
    const bits = ($('#md-bits').value.match(/[01]/g) || ['0']).map(Number), sch = $('#md-s').value, cyc = Math.max(1, num('#md-c'));
    const per = sch === 'qpsk' ? 2 : 1;
    const syms = [];
    for (let i = 0; i < bits.length; i += per) syms.push(bits.slice(i, i + per).concat(per === 2 && i + 1 >= bits.length ? [0] : []));
    const qp = { '00': 45, '01': 135, '11': 225, '10': 315 };
    const x = [], y = [], vl = [];
    let phase = 0;
    const SPS = 120;
    syms.forEach((sym, k) => {
      vl.push({ x: k, label: sym.join('') });
      for (let n = 0; n < SPS; n++) {
        const t = k + n / SPS;
        let v;
        if (sch === 'bpsk') v = Math.cos(2 * Math.PI * cyc * (n / SPS) + Math.PI * sym[0]);
        else if (sch === 'qpsk') v = Math.cos(2 * Math.PI * cyc * (n / SPS) + qp[sym.join('')] * Math.PI / 180);
        else { const f = sym[0] ? 2 * cyc : cyc; v = Math.cos(phase); phase += 2 * Math.PI * f / SPS; }
        x.push(t); y.push(v);
      }
    });
    plot($('#md-plot'), { xlabel: 'Time (symbols)', ylabel: 'Amplitude', height: 200, ylim: [-1.3, 1.3], series: [{ x, y, label: sch.toUpperCase() }], vlines: vl });
    const desc = {
      bpsk: 'BPSK: bit 0 → 0°, bit 1 → 180°. One bit per symbol, same frequency and amplitude.',
      qpsk: 'QPSK: each pair of bits selects one of four phases (shown with the common Gray mapping 00→45°, 01→135°, 11→225°, 10→315° <span class="badge-extra">Extra</span>). Two bits per symbol, so twice the bit rate of BPSK in the same symbol rate.',
      fsk: 'Binary FSK: 0 → lower frequency, 1 → higher frequency, same amplitude. BLE uses <b>Gaussian</b> FSK, which low-pass filters the transitions so the spectrum is narrower.',
    }[sch];
    $('#md-out').innerHTML = `${syms.length} symbols for ${bits.length} bits. ${desc}`;
  });

  // ---------- antenna / array ----------
  bind($('#lab-ant'), () => {
    const f = num('#an-f') * 1e6, dl = num('#an-d'), th = num('#an-t') * Math.PI / 180;
    const lam = C / f;
    const step = 2 * Math.PI * dl * Math.sin(th);
    const wrap = p => { let q = ((p + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return q; };
    const diff = Math.abs(wrap(step - (-step)));
    const same = diff < 1e-6 || Math.abs(diff - 2 * Math.PI) < 1e-6;
    $('#an-out').innerHTML = `λ = c/f = ${fmtSI(lam, 'm')} · λ/2 antenna = <span class="v">${fmtSI(lam / 2, 'm')}</span> · λ/4 = <span class="v">${fmtSI(lam / 4, 'm')}</span><br>
      Element spacing d = ${fmt(dl)}λ = ${fmtSI(dl * lam, 'm')}<br>
      Phase step at +${num('#an-t')}° = 2π·(d/λ)·sin θ = ${fmt(step, 3)} rad (${fmt(step * 180 / Math.PI, 1)}°), at −${num('#an-t')}° = ${fmt(-step, 3)} rad<br>
      Difference = ${fmt(2 * step, 3)} rad → ${same ? '<span class="bad-text">a multiple of 2π: same steering vector, the two directions are ambiguous</span>' : '<span class="good-text">not a multiple of 2π: distinguishable</span>'}${dl > 0.5 ? '<br><span class="muted">d > λ/2 allows phase steps beyond ±π, so some angle pairs alias. Use d ≤ λ/2.</span>' : ''}`;
  });

  // ---------- BLE hopping / AFH ----------
  const advFreq = { 37: 2402, 38: 2426, 39: 2480 };
  const chFreq = k => k <= 10 ? 2404 + 2 * k : k <= 36 ? 2428 + 2 * (k - 11) : advFreq[k];
  const order = [37, ...Array.from({ length: 11 }, (_, i) => i), 38, ...Array.from({ length: 26 }, (_, i) => i + 11), 39];
  bind($('#lab-hop'), () => {
    const start = Math.round(num('#hp-s')) % 37, hop = Math.round(num('#hp-h')), n = Math.min(80, Math.max(1, Math.round(num('#hp-n'))));
    const wifi = $('#hp-w').value.split(',').map(Number).filter(Boolean), afh = $('#hp-a').value === 'on';
    const busy = k => wifi.some(w => Math.abs(chFreq(k) - (2407 + 5 * w)) < 12);
    const used = Array.from({ length: 37 }, (_, i) => i).filter(k => !afh || !busy(k));
    const seq = [];
    let last = start;
    for (let e = 0; e < n; e++) {
      const unm = e === 0 ? start : (last + hop) % 37;
      last = unm;
      const ch = used.includes(unm) ? unm : used[unm % used.length];
      seq.push({ e, unm, ch, remap: ch !== unm, hit: busy(ch) });
    }
    const strip = $('#hp-strip'); strip.innerHTML = '';
    const cnt = {}; seq.forEach(q => cnt[q.ch] = (cnt[q.ch] || 0) + 1);
    order.forEach(k => {
      const cls = ['hop-cell', k >= 37 ? 'adv' : '', k < 37 && busy(k) ? 'busy' : '', cnt[k] ? 'used' : ''].join(' ');
      strip.append(h('div', { class: cls, title: `ch ${k} · ${chFreq(k)} MHz${cnt[k] ? ` · used ${cnt[k]}×` : ''}` }, h('b', null, String(k)), h('span', null, String(chFreq(k)))));
    });
    plot($('#hp-plot'), { xlabel: 'Connection event', ylabel: 'Centre frequency (MHz)', height: 220, ylim: [2398, 2484],
      series: [{ x: seq.map(q => q.e), y: seq.map(q => chFreq(q.ch)), mode: 'line', color: color(5), dash: '3 3' },
        { x: seq.filter(q => !q.hit).map(q => q.e), y: seq.filter(q => !q.hit).map(q => chFreq(q.ch)), mode: 'points', label: 'clear channel', color: color(2), r: 4 },
        { x: seq.filter(q => q.hit).map(q => q.e), y: seq.filter(q => q.hit).map(q => chFreq(q.ch)), mode: 'points', label: 'hits Wi-Fi interference', color: color(3), r: 5 }],
      hlines: wifi.map(w => ({ y: 2407 + 5 * w, label: `Wi-Fi ${w}`, color: color(3) })) });
    const hits = seq.filter(q => q.hit).length;
    $('#hp-out').innerHTML = `Sequence: ${seq.slice(0, 16).map(q => q.remap ? `<span title="unmapped ${q.unm}">${q.unm}→<b>${q.ch}</b></span>` : `<b>${q.ch}</b>`).join(', ')}${n > 16 ? ', …' : ''}<br>
      e.g. event 1: (${start} + ${hop}) mod 37 = ${(start + hop) % 37}${seq[1] && seq[1].remap ? `, which is excluded, so it's remapped to ${seq[1].ch}` : ''}.<br>
      Used channels: ${used.length}/37 · events on interfered channels: <b class="${hits ? 'bad-text' : 'good-text'}">${hits}/${n}</b>${!afh && wifi.length ? ' (turn AFH on to avoid them)' : ''}.
      <div class="small muted">Wi-Fi channel ≈ 22 MHz wide, so it covers several 2 MHz BLE channels. Advertising channels 37/38/39 (dark) avoid Wi-Fi 1/6/11. Remapping uses CSA#1, used[unmapped mod N] <span class="badge-extra">Extra</span>.</div>`;
  });

  // ---------- ATT / L2CAP ----------
  const OPS = { 0x0A: 'Read Request', 0x0B: 'Read Response', 0x12: 'Write Request', 0x13: 'Write Response', 0x1B: 'Handle Value Notification', 0x1D: 'Handle Value Indication', 0x1E: 'Handle Value Confirmation', 0x01: 'Error Response' };
  const ERR = { 0x01: 'Invalid Handle', 0x02: 'Read Not Permitted', 0x03: 'Write Not Permitted', 0x05: 'Insufficient Authentication', 0x0A: 'Attribute Not Found', 0x0F: 'Insufficient Encryption' };
  const DEF = { '0A': ['8005', ''], '0B': ['', '02'], '12': ['8003', '01 00'], '13': ['', ''], '1B': ['8002', '00 48'], '1D': ['8002', '00 48'], '01': ['8003', '12 05'] };
  $('#at-op').addEventListener('input', () => { const d = DEF[$('#at-op').value]; $('#at-h').value = d[0]; $('#at-v').value = d[1]; });
  function describeValue(handle, val) {
    if (handle === 0x8003 || (val.length === 2 && handle === undefined)) {
      const v = val[0] | (val[1] << 8);
      if (val.length === 2 && handle === 0x8003) return `CCCD value 0x${hx(val[1])}${hx(val[0])} → ${v === 1 ? 'notifications enabled' : v === 2 ? 'indications enabled' : v === 0 ? 'disabled' : '?'}`;
    }
    if (handle === 0x8002 && val.length >= 2) {
      const fl = val[0], wide = fl & 1, hr = wide ? val[1] | (val[2] << 8) : val[1];
      return `Heart Rate Measurement: flags 0x${hx(fl)} (${wide ? '16-bit' : '8-bit'} HR) → <span class="v">${hr} bpm</span>`;
    }
    return '';
  }
  function decodeATT(b) {
    const op = b[0], name = OPS[op] || 'unknown opcode';
    const parts = [`<b>${hx(op)}</b> opcode → ${name}`];
    let handle;
    if ([0x0A, 0x12, 0x1B, 0x1D].includes(op) && b.length >= 3) { handle = b[1] | (b[2] << 8); parts.push(`<b>${hx(b[1])} ${hx(b[2])}</b> handle (little-endian) → 0x${hx(b[2])}${hx(b[1])}`); }
    const val = op === 0x0B ? b.slice(1) : [0x12, 0x1B, 0x1D].includes(op) ? b.slice(3) : [];
    if (val.length) parts.push(`<b>${val.map(hx).join(' ')}</b> value ${describeValue(handle, val) || (op === 0x0B && val.length === 1 ? `(0x${hx(val[0])}${val[0] === 2 ? ' = wrist, if Body Sensor Location' : ''})` : '')}`);
    if (op === 0x01 && b.length >= 5) parts.push(`request opcode ${hx(b[1])} (${OPS[b[1]] || '?'}), handle 0x${hx(b[3])}${hx(b[2])}, error <b>0x${hx(b[4])}</b> ${ERR[b[4]] || ''} <span class="badge-extra">Extra</span>`);
    if (op === 0x13) parts.push('no parameters: the write succeeded');
    if (op === 0x1B) parts.push('<span class="muted">no ATT reply expected (notification)</span>');
    if (op === 0x1D) parts.push('<span class="muted">client must answer with Confirmation 0x1E</span>');
    return parts;
  }
  function attBuild() {
    const op = parseInt($('#at-op').value, 16), hd = parseInt($('#at-h').value || '0', 16) || 0, v = hexBytes($('#at-v').value);
    let b;
    if (op === 0x0A) b = [op, ...le16(hd)];
    else if (op === 0x0B) b = [op, ...v];
    else if (op === 0x13) b = [op];
    else if (op === 0x01) b = [op, v[0] ?? 0x12, ...le16(hd), v[1] ?? 0x05];
    else b = [op, ...le16(hd), ...v];
    const wrap = $('#at-l').value === '1';
    const full = wrap ? [...le16(b.length), 0x04, 0x00, ...b] : b;
    $('#at-out').innerHTML = `ATT PDU (${b.length} B): <span class="v">${b.map(hx).join(' ')}</span>${wrap ? `<br>L2CAP: length ${b.length} → <span class="v">${le16(b.length).map(hx).join(' ')}</span>, CID 0x0004 (ATT) → <span class="v">04 00</span><br>Frame: <span class="v">${full.map(hx).join(' ')}</span>` : ''}
      <ol class="steps">${decodeATT(b).map(p => `<li>${p}</li>`).join('')}</ol>`;
  }
  function attDecode() {
    const b = hexBytes($('#at-d').value);
    if (!b.length) { $('#at-dec').textContent = 'Enter hex bytes.'; return; }
    let out = '', att = b;
    const len = b.length >= 4 ? b[0] | (b[1] << 8) : -1;
    if (len === b.length - 4) {
      const cid = b[2] | (b[3] << 8);
      out += `<b>L2CAP header</b>: length ${hx(b[0])} ${hx(b[1])} → ${len} bytes; CID ${hx(b[2])} ${hx(b[3])} → 0x${cid.toString(16).padStart(4, '0')} = ${cid === 4 ? '<b>ATT</b>' : cid === 6 ? '<b>SMP</b>' : cid === 5 ? 'LE signalling <span class="badge-extra">Extra</span>' : 'other'}<br>`;
      att = b.slice(4);
      if (cid !== 4) { $('#at-dec').innerHTML = out + `Payload ${att.map(hx).join(' ')} goes to ${cid === 6 ? 'SMP (pairing)' : 'another protocol'}.`; return; }
    } else out += '<span class="muted">No valid L2CAP header (the length field does not match), so treating the bytes as a bare ATT PDU.</span><br>';
    out += `<ol class="steps">${decodeATT(att).map(p => `<li>${p}</li>`).join('')}</ol>`;
    $('#at-dec').innerHTML = out;
  }
  bind($('#lab-att'), () => { attBuild(); attDecode(); });

  // ---------- battery ----------
  bind($('#lab-batt'), () => {
    const Ia = num('#bt-ia'), ta = num('#bt-ta'), Is = num('#bt-is') / 1000, T = num('#bt-T'), cap = num('#bt-c'), V = num('#bt-v');
    const iavg = T2 => (Ia * ta + Is * Math.max(0, T2 - ta)) / T2;
    const I = iavg(T), hrs = cap / I;
    const valid = T >= 7.5 && T <= 4000 && Math.abs(T / 1.25 - Math.round(T / 1.25)) < 1e-9;
    const xs = [], ys = [];
    for (let t = 7.5; t <= 4000; t *= 1.08) { xs.push(t); ys.push(cap / iavg(t) / 24); }
    plot($('#bt-plot'), { xlabel: 'Connection interval (ms)', ylabel: 'Battery life (days)', height: 220, series: [{ x: xs, y: ys, label: 'life vs interval' }], points: [{ x: T, y: hrs / 24, label: `${fmt(T)} ms`, color: color(1) }] });
    $('#bt-out').innerHTML = `<ol class="steps">
      <li>Duty cycle = ${fmt(ta)} / ${fmt(T)} = <span class="v">${fmt(100 * ta / T, 4)}%</span></li>
      <li>Charge per event: active ${fmt(Ia)} mA × ${fmt(ta)} ms = ${fmt(Ia * ta)} µC; sleep ${fmt(Is * 1000)} µA × ${fmt(T - ta)} ms = ${fmt(Is * (T - ta))} µC</li>
      <li>I_avg = (${fmt(Ia * ta)} + ${fmt(Is * (T - ta))}) µC / ${fmt(T)} ms = <span class="v">${fmtSI(I / 1000, 'A')}</span></li>
      <li>Battery life = ${fmt(cap)} mAh / ${fmt(I, 5)} mA = ${fmt(hrs, 0)} h = <span class="v">${fmt(hrs / 24, 1)} days</span> (${fmt(hrs / 24 / 365, 2)} years, ignoring self-discharge)</li>
      <li>Average power = ${fmt(V)} V × I_avg = ${fmtSI(V * I / 1000, 'W')}; energy per event ≈ ${fmtSI(V * Ia * ta * 1e-6, 'J')}</li></ol>
      ${valid ? '' : `<span class="bad-text">${fmt(T)} ms isn't a legal BLE connection interval (7.5 ms – 4 s in 1.25 ms steps). The nearest legal value is ${fmt(Math.min(4000, Math.max(7.5, Math.round(T / 1.25) * 1.25)))} ms.</span>`}`;
  });

  // ---------- graph drawing ----------
  function drawGraph(container, nodes, edges, { pos, label, hl = new Set(), nodeCls = {}, W = 330, H = 210 }) {
    const P = {};
    nodes.forEach((n, i) => { P[n] = (pos && pos[n]) || [W / 2 + (W / 2 - 34) * Math.cos(2 * Math.PI * i / nodes.length - Math.PI / 2), H / 2 + (H / 2 - 24) * Math.sin(2 * Math.PI * i / nodes.length - Math.PI / 2)]; });
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'graph-svg', width: W, height: H });
    for (const e of edges) {
      const [a, b] = [P[e.u], P[e.v]], on = hl.has(e.u + '|' + e.v) || hl.has(e.v + '|' + e.u);
      svg.append(s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: on ? color(1) : 'var(--border)', 'stroke-width': on ? 4 : 2 }));
      if (label) { const t = label(e); if (t) svg.append(s('text', { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 - 5, 'text-anchor': 'middle', 'font-size': 10 }, t)); }
    }
    for (const n of nodes) {
      const st = nodeCls[n] || {};
      svg.append(s('circle', { cx: P[n][0], cy: P[n][1], r: 15, fill: st.fill || 'var(--surface)', stroke: st.stroke || color(0), 'stroke-width': 2, 'stroke-dasharray': st.dash || null }));
      svg.append(s('text', { x: P[n][0], y: P[n][1] + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600 }, n));
      if (st.sub) svg.append(s('text', { x: P[n][0], y: P[n][1] + 28, 'text-anchor': 'middle', 'font-size': 9 }, st.sub));
    }
    container.innerHTML = ''; container.append(svg);
  }
  const parseEdges = txt => txt.split('\n').map(l => l.trim().split(/\s+/)).filter(p => p.length >= 3 && p[0] && p[1]);

  // ---------- flooding ----------
  const FPOS = { SW: [30, 110], R1: [120, 50], R2: [120, 170], L1: [110, 110], R3: [230, 110], L2: [200, 190], L3: [240, 30], R4: [320, 150], L4: [330, 60], L5: [400, 190] };
  const FEDGES = [['SW', 'R1'], ['SW', 'R2'], ['SW', 'L1'], ['R1', 'L1'], ['R1', 'R3'], ['R2', 'R3'], ['R2', 'L2'], ['R3', 'L3'], ['R3', 'R4'], ['R3', 'L4'], ['R4', 'L5'], ['R4', 'L4']];
  bind($('#lab-flood'), () => {
    const T0 = Math.max(1, Math.round(num('#fl-t'))), r2 = $('#fl-r2').value === '1', step = Math.round(num('#fl-s'));
    const relays = new Set(['R1', 'R3', 'R4'].concat(r2 ? ['R2'] : []));
    const nb = n => FEDGES.filter(e => e.includes(n)).map(e => e[0] === n ? e[1] : e[0]);
    const first = { SW: { hop: 0, ttl: T0 } }, dup = {}, log = [];
    let frontier = [['SW', T0]];
    for (let k = 1; k <= 8 && frontier.length; k++) {
      const next = [], tx = [];
      for (const [n, ttl] of frontier) {
        tx.push(`${n} sends TTL=${ttl}`);
        for (const m of nb(n)) {
          if (m === 'SW') continue;
          if (first[m]) { dup[m] = (dup[m] || 0) + 1; continue; }
          first[m] = { hop: k, ttl };
          if (relays.has(m) && ttl >= 2) next.push([m, ttl - 1]);
        }
      }
      log.push(`Step ${k}: ${tx.join('; ')}`);
      // nodes newly reached in the same step: ignore copies from the same step after first
      frontier = next;
    }
    const W = 430, H = 215;
    const nodeCls = {};
    Object.keys(FPOS).forEach(n => {
      const f = first[n], seen = f && f.hop <= step;
      const isRelay = n.startsWith('R'), isLight = n.startsWith('L');
      nodeCls[n] = { fill: seen ? (isLight ? 'var(--good-soft)' : 'var(--accent-soft)') : 'var(--surface)', stroke: n.startsWith('R') && !relays.has(n) ? color(3) : isLight ? color(2) : isRelay ? color(0) : color(4), dash: n === 'R2' && !r2 ? '4 3' : null, sub: seen ? (n === 'SW' ? `TTL ${T0}` : `hop ${f.hop} · TTL ${f.ttl}${dup[n] ? ` · +${dup[n]} dup` : ''}`) : (isLight ? 'not reached' : '') };
    });
    const hl = new Set();
    drawGraph($('#fl-svg'), Object.keys(FPOS), FEDGES.map(([u, v]) => ({ u, v })), { pos: FPOS, hl, nodeCls, W, H });
    const lights = Object.keys(FPOS).filter(n => n.startsWith('L'));
    const missed = lights.filter(n => !first[n]);
    $('#fl-out').innerHTML = `${log.slice(0, Math.max(1, step)).join('<br>')}<br>
      Lights reached: <b>${lights.length - missed.length}/${lights.length}</b>${missed.length ? ` · <span class="bad-text">missed: ${missed.join(', ')}</span> (raise the TTL)` : ''}. Duplicates discarded: ${Object.values(dup).reduce((a, b) => a + b, 0)}.
      <div class="small muted">Rule used: a relay forwards its first copy only if the received TTL ≥ 2, sending TTL − 1, so the message travels at most ${T0} hops. Circles = relays (blue) and lights (green). Dashed = failed relay.</div>`;
  });

  // ---------- Dijkstra ----------
  const DPOS = { S: [30, 100], A: [150, 30], B: [100, 175], C: [220, 175], D: [300, 100] };
  bind($('#lab-dijk'), () => {
    const E = parseEdges($('#dj-e').value).map(p => ({ u: p[0], v: p[1], w: +p[2] })).filter(e => Number.isFinite(e.w));
    const nodes = [...new Set(E.flatMap(e => [e.u, e.v]))];
    const src = $('#dj-s').value.trim(), dst = $('#dj-d').value.trim();
    if (!nodes.includes(src)) { $('#dj-out').textContent = 'Source not in graph.'; return; }
    const dist = Object.fromEntries(nodes.map(n => [n, Infinity])), prev = {}, done = new Set();
    dist[src] = 0;
    const rows = [];
    while (done.size < nodes.length) {
      let u = null; for (const n of nodes) if (!done.has(n) && (u === null || dist[n] < dist[u])) u = n;
      if (dist[u] === Infinity) break;
      done.add(u);
      const upd = [];
      for (const e of E) {
        const v = e.u === u ? e.v : e.v === u ? e.u : null; if (v === null || done.has(v)) continue;
        if (dist[u] + e.w < dist[v]) { dist[v] = dist[u] + e.w; prev[v] = u; upd.push(`${v}: ${dist[v]} via ${u}`); }
      }
      rows.push({ u, snap: nodes.map(n => done.has(n) ? `<b>${dist[n]}</b>` : dist[n] === Infinity ? '∞' : dist[n]), upd });
    }
    const path = []; if (dist[dst] < Infinity) { let c = dst; while (c) { path.unshift(c); c = prev[c]; } }
    const hl = new Set(); for (let i = 1; i < path.length; i++) hl.add(path[i - 1] + '|' + path[i]);
    drawGraph($('#dj-svg'), nodes, E, { pos: nodes.every(n => DPOS[n]) ? DPOS : null, label: e => String(e.w), hl });
    $('#dj-out').innerHTML = `<div class="table-wrap"><table><tr><th>Step</th><th>Visit</th>${nodes.map(n => `<th>${n}</th>`).join('')}<th>Relaxed</th></tr>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${r.u}</b></td>${r.snap.map(x => `<td>${x}</td>`).join('')}<td class="small">${r.upd.join(', ') || '—'}</td></tr>`).join('')}</table></div>
      ${path.length ? `Shortest ${src}→${dst}: <span class="v">${path.join('–')}</span>, cost <span class="v">${dist[dst]}</span>` : `<span class="bad-text">${dst} unreachable</span>`}
      <div class="small muted">Bold = finalised. At each step Dijkstra visits the unvisited node with the smallest tentative distance, then relaxes its edges.</div>`;
  });

  // ---------- route metrics ----------
  const RPOS = { A: [30, 100], B: [160, 30], C: [300, 100], D: [160, 175] };
  bind($('#lab-route'), () => {
    const E = parseEdges($('#rt-e').value).map(p => ({ u: p[0], v: p[1], r: +p[2], df: +(p[3] ?? 1), dr: +(p[4] ?? 1) })).filter(e => e.r > 0 && e.df > 0);
    const nodes = [...new Set(E.flatMap(e => [e.u, e.v]))];
    const src = $('#rt-s').value.trim(), dst = $('#rt-d').value.trim(), bits = num('#rt-p') * 8;
    const paths = [];
    (function dfs(n, seen, acc) {
      if (paths.length > 200) return;
      if (n === dst) { paths.push(acc.slice()); return; }
      for (const e of E) { const m = e.u === n ? e.v : e.v === n ? e.u : null; if (m && !seen.has(m)) { seen.add(m); acc.push({ e, from: n, to: m }); dfs(m, seen, acc); acc.pop(); seen.delete(m); } }
    })(src, new Set([src]), []);
    if (!paths.length) { $('#rt-out').innerHTML = '<span class="bad-text">No path.</span>'; drawGraph($('#rt-svg'), nodes, E, { pos: null, label: e => `${e.r}Mb/s·${Math.round(e.df * 100)}%` }); return; }
    const res = paths.map(p => {
      const d = p.map(x => x.e.df * x.e.dr);
      const etx = p.map((x, i) => 1 / d[i]), air = p.map(x => bits / x.e.r), ett = p.map((x, i) => etx[i] * air[i]);
      return { p, name: [src, ...p.map(x => x.to)].join('–'), hops: p.length, bott: Math.min(...d), e2e: d.reduce((a, b) => a * b, 1), etx: etx.reduce((a, b) => a + b, 0), ett: ett.reduce((a, b) => a + b, 0), etxL: etx, airL: air, ettL: ett };
    });
    const best = (k, max) => { const v = res.map(r => r[k]); const b = max ? Math.max(...v) : Math.min(...v); return r => Math.abs(r[k] - b) < 1e-9; };
    const B = { hops: best('hops'), bott: best('bott', 1), e2e: best('e2e', 1), etx: best('etx'), ett: best('ett') };
    const cell = (r, k, txt) => `<td class="${B[k](r) ? 'win-cell' : ''}">${txt}</td>`;
    const ettBest = res.find(B.ett);
    const hl = new Set(ettBest.p.map(x => x.from + '|' + x.to));
    drawGraph($('#rt-svg'), nodes, E, { pos: nodes.every(n => RPOS[n]) ? RPOS : null, label: e => `${e.r} Mb/s · ${Math.round(e.df * 100)}%${e.dr !== 1 ? '/' + Math.round(e.dr * 100) + '%' : ''}`, hl });
    $('#rt-out').innerHTML = `<div class="table-wrap"><table><tr><th>Route</th><th>Hops</th><th>Bottleneck</th><th>End-to-end</th><th>ETX</th><th>Throughput 1/ETX</th><th>ETT (µs)</th></tr>
      ${res.map(r => `<tr><td><b>${r.name}</b></td>${cell(r, 'hops', r.hops)}${cell(r, 'bott', fmt(100 * r.bott, 2) + '%')}${cell(r, 'e2e', fmt(100 * r.e2e, 2) + '%')}${cell(r, 'etx', fmt(r.etx, 3))}<td>${fmt(1 / r.etx, 3)}</td>${cell(r, 'ett', fmt(r.ett, 1))}</tr>`).join('')}</table></div>
      <b>Working</b> (${bits}-bit packet, airtime per attempt = bits ÷ rate in Mb/s = µs):<br>
      ${res.slice(0, 6).map(r => `${r.name}: ETX = ${r.etxL.map(fmt).join(' + ')} = ${fmt(r.etx, 3)}; ETT = ${r.airL.map((a, i) => `${fmt(a, 1)}×${fmt(r.etxL[i], 3)}`).join(' + ')} = <span class="v">${fmt(r.ett, 1)} µs</span>`).join('<br>')}
      <div class="small muted">Highlighted cell = the route each metric picks (graph highlights the ETT choice). Delivery per link = d_f × d_r.</div>`;
  });

  // ---------- games ----------
  matchGame($('#roles-game'), {
    buckets: [{ id: 'd', label: 'Discovery' }, { id: 'c', label: 'Connection (GAP)' }, { id: 'g', label: 'GATT data exchange' }, { id: 'b', label: 'Broadcast only' }],
    items: [
      { text: 'Advertiser', bucket: 'd' }, { text: 'Scanner', bucket: 'd' }, { text: 'Initiator sends CONNECT_REQ', bucket: 'c' },
      { text: 'Central (phone)', bucket: 'c' }, { text: 'Peripheral (sensor)', bucket: 'c' }, { text: 'Master / slave (legacy labels)', bucket: 'c' },
      { text: 'Client reads and writes', bucket: 'g' }, { text: 'Server sends notifications', bucket: 'g' },
      { text: 'Broadcaster', bucket: 'b' }, { text: 'Observer', bucket: 'b' }, { text: 'Many receivers, no connection', bucket: 'b' },
    ] });
  matchGame($('#stack-game'), {
    buckets: [{ id: 'a', label: 'Application' }, { id: 'h', label: 'Host' }, { id: 'c', label: 'Controller' }],
    items: [
      { text: 'Heart-rate monitoring feature', bucket: 'a' }, { text: 'GAP', bucket: 'h' }, { text: 'GATT', bucket: 'h' }, { text: 'ATT', bucket: 'h' },
      { text: 'SMP pairing', bucket: 'h' }, { text: 'L2CAP adds CID', bucket: 'h' }, { text: 'Physical layer / GFSK', bucket: 'c' },
      { text: 'Link Layer', bucket: 'c' }, { text: 'Sends advertising packets over the air', bucket: 'c' }, { text: 'Maintains the connection timing', bucket: 'c' },
      { text: 'Sends HCI commands (e.g. start advertising)', bucket: 'h' }, { text: 'Returns HCI events', bucket: 'c' },
    ] });
})();
