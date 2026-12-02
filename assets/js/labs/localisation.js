/* Localisation labs: fingerprint entropy, RSSI, TDoA, AoA, triangulation, particle filter, LS/ML, likelihood */
(function () {
  const { $, h, fmt, plot, num, bind, color, cssVar, heatmap, mulberry32, seededGauss, C } = CIOT;
  const log2 = Math.log2;

  // ---------- fingerprint ----------
  bind($('#lab-fp'), () => {
    const db = $('#fp-db').value.split('\n').map(l => l.trim().split(/\s+/)).filter(p => p.length >= 3).map(([r, a, b]) => ({ r, a: +a, b: +b }));
    const m1 = num('#fp-1'), m2raw = $('#fp-2').value.trim(), tol = Math.abs(num('#fp-tol'));
    const use2 = m2raw !== '' && Number.isFinite(+m2raw);
    const M = db.length;
    const hit1 = db.filter(x => Math.abs(x.a - m1) <= tol);
    const hit = use2 ? hit1.filter(x => Math.abs(x.b - +m2raw) <= tol) : hit1;
    const H0 = M ? log2(M) : 0, H1 = hit1.length ? log2(hit1.length) : NaN, H = hit.length ? log2(hit.length) : NaN;
    const rows = db.map(x => `<tr><td>${x.r}</td><td>${x.a}</td><td>${x.b}</td><td>${hit.includes(x) ? fmt(1 / hit.length, 3) : 0}</td></tr>`).join('');
    $('#fp-out').innerHTML = `<table><tr><th>Room</th><th>AP1</th><th>AP2</th><th>P(room | meas.)</th></tr>${rows}</table>
      Before: ${M} equally likely rooms → H = log₂ ${M} = <b>${fmt(H0, 3)} bits</b><br>
      After AP1 = ${m1}: ${hit1.length} match(es) → H = ${hit1.length ? fmt(H1, 3) + ' bits, gain ' + fmt(H0 - H1, 3) + ' bits' : 'no match (outside the database)'}<br>
      ${use2 ? `After AP1 + AP2 = (${m1}, ${m2raw}): ${hit.length} match(es) → H = ${hit.length ? fmt(H, 3) + ' bits, total gain ' + fmt(H0 - H, 3) + ' bits' : 'no match'}` : 'Enter an AP2 value to see the second measurement reduce uncertainty further.'}`;
  });

  // ---------- RSSI ----------
  bind($('#lab-rssi'), () => {
    const p0 = num('#r-p0'), n = Math.max(0.1, num('#r-n')), rssi = num('#r-rssi'), err = Math.abs(num('#r-err'));
    const dist = r => Math.pow(10, (p0 - r) / (10 * n));
    const d = dist(rssi), dNear = dist(rssi + err), dFar = dist(rssi - err);
    const xs = [], ys = [];
    const dmax = Math.max(dFar * 1.3, 5);
    for (let i = 1; i <= 200; i++) { const x = dmax * i / 200; xs.push(x); ys.push(p0 - 10 * n * Math.log10(x)); }
    plot($('#r-plot'), { xlabel: 'Distance (m)', ylabel: 'RSSI (dBm)', height: 250, series: [{ x: xs, y: ys, label: `RSSI(d) = ${p0} − ${10 * n}·log₁₀(d)` }],
      points: [{ x: d, y: rssi, label: `${fmt(d, 2)} m`, color: color(1) }], vlines: [{ x: dNear, label: '' }, { x: dFar, label: '' }], hlines: [{ y: rssi, label: `${rssi} dBm` }] });
    $('#r-out').innerHTML = `d = 10^((${p0} − (${rssi}))/(10·${n})) = <span class="v">${fmt(d, 3)} m</span>. With ±${err} dB the distance lies in [${fmt(dNear, 2)}, ${fmt(dFar, 2)}] m,
      i.e. a factor of ×/÷ ${fmt(Math.pow(10, err / (10 * n)), 3)}. The <b>absolute</b> error (${fmt(dFar - dNear, 2)} m) grows with distance, which is con #1 of RSSI ranging.`;
  });

  // ---------- TDoA ----------
  bind($('#lab-tdoa'), () => {
    const L = Math.max(0.1, num('#td-L')), dt = num('#td-dt') * 1e-9, a = C * dt;
    const px = num('#td-x'), py = num('#td-y');
    const dA = Math.hypot(px + L, py), dB = Math.hypot(px - L, py);
    const series = [];
    let eq = '';
    if (Math.abs(a) >= 2 * L) { $('#td-out').innerHTML = `<span class="bad-text">|Δd| = ${fmt(Math.abs(a), 3)} m ≥ 2L = ${2 * L} m: impossible (the path difference can't exceed the baseline).</span>`; plot($('#td-plot'), { series: [{ x: [-L, L], y: [0, 0] }], height: 200 }); return; }
    if (Math.abs(a) < 1e-9) { series.push({ x: [0, 0], y: [-3 * L, 3 * L], label: 'Δd = 0 → perpendicular bisector' }); eq = 'x = 0'; }
    else {
      const A = Math.abs(a) / 2, B = Math.sqrt(L * L - A * A), sg = Math.sign(a);
      const xs = [], ys = [];
      for (let u = -2.5; u <= 2.5; u += 0.02) { xs.push(sg * A * Math.cosh(u)); ys.push(B * Math.sinh(u)); }
      series.push({ x: xs, y: ys, label: `d_A − d_B = ${fmt(a, 3)} m` });
      eq = `x²/${fmt(A * A, 4)} − y²/${fmt(B * B, 4)} = 1, branch x ${sg > 0 ? '> 0 (closer to B)' : '< 0 (closer to A)'}`;
    }
    plot($('#td-plot'), { xlabel: 'x (m)', ylabel: 'y (m)', height: 320, xlim: [-2.5 * L, 2.5 * L], ylim: [-2 * L, 2 * L], series,
      points: [{ x: -L, y: 0, label: 'A', color: color(3) }, { x: L, y: 0, label: 'B', color: color(3) }, { x: px, y: py, label: 'P', color: color(1) }] });
    $('#td-out').innerHTML = `Δd = c·Δt = 3×10⁸ × ${fmt(dt * 1e9)} ns = <span class="v">${fmt(a, 3)} m</span> (1 ns ≈ 0.3 m). Hyperbola: <span class="v">${eq}</span>.<br>
      Test point P(${px}, ${py}): d_A = ${fmt(dA, 3)}, d_B = ${fmt(dB, 3)}, d_A − d_B = ${fmt(dA - dB, 3)} m → ${Math.abs(dA - dB - a) < 0.05 ? '<span class="good-text">on the curve</span>' : 'not on the curve'}. Its TDoA would be ${fmt((dA - dB) / C * 1e9, 2)} ns.`;
  });

  // ---------- AoA ----------
  bind($('#lab-aoa'), () => {
    const N = Math.max(2, Math.min(16, Math.floor(num('#ao-n')))), dl = num('#ao-d'), th = num('#ao-t') * Math.PI / 180, sg = num('#ao-s');
    const rng = mulberry32(3);
    const psi = 2 * Math.PI * dl * Math.sin(th);
    const x = [];
    for (let m = 0; m < N; m++) x.push([Math.cos(-m * psi) + sg * seededGauss(rng), Math.sin(-m * psi) + sg * seededGauss(rng)]);
    const angs = [], pw = [];
    let best = -1, bestA = 0;
    for (let a = -90; a <= 90; a += 0.25) {
      const p = 2 * Math.PI * dl * Math.sin(a * Math.PI / 180);
      let re = 0, im = 0;
      for (let m = 0; m < N; m++) { const c = Math.cos(m * p), s = Math.sin(m * p); re += x[m][0] * c - x[m][1] * s; im += x[m][0] * s + x[m][1] * c; }
      const P = (re * re + im * im) / N;
      angs.push(a); pw.push(P);
      if (P > best) { best = P; bestA = a; }
    }
    plot($('#ao-plot'), { xlabel: 'Test angle θ (°)', ylabel: 'Combined power |a(θ)ᴴx|²/N', height: 250, series: [{ x: angs, y: pw }], vlines: [{ x: num('#ao-t'), label: 'true', color: color(1) }] });
    const tbl = [...Array(N).keys()].map(m => {
      const ph = -m * psi * 180 / Math.PI; const re = Math.cos(-m * psi), im = Math.sin(-m * psi);
      const nice = (Math.abs(re) < 1e-9 ? '' : fmt(re, 3)) + (Math.abs(im) < 1e-9 ? '' : (im >= 0 && Math.abs(re) >= 1e-9 ? ' + ' : im < 0 ? ' − ' : '') + fmt(Math.abs(im), 3) + 'j');
      return `<tr><td>${m}</td><td>${fmt(m * dl * Math.sin(th), 3)} λ</td><td>${fmt(ph, 1)}°</td><td>${nice || '0'}</td></tr>`;
    }).join('');
    $('#ao-out').innerHTML = `ψ = 2π·${dl}·sin(${num('#ao-t')}°) = ${fmt(psi * 180 / Math.PI, 2)}° phase step per antenna. Beamforming peak at <span class="v">${fmt(bestA, 2)}°</span>.
      ${dl > 0.5 ? '<br><span class="bad-text">d > λ/2: look for grating lobes (several equal peaks), meaning the angle is ambiguous.</span>' : ''}
      <table><tr><th>Antenna m</th><th>Extra path m·d·sinθ</th><th>Phase</th><th>Entry e^(−jmψ)</th></tr>${tbl}</table>
      <div class="small muted">More antennas → narrower peak (better resolution). The peak power ≈ N for unit-amplitude signals.</div>`;
  });

  // ---------- triangulation ----------
  bind($('#lab-tri'), () => {
    const ax = num('#tr-ax'), ay = num('#tr-ay'), aa = num('#tr-aa') * Math.PI / 180, bx = num('#tr-bx'), by = num('#tr-by'), ba = num('#tr-ba') * Math.PI / 180;
    const ux = Math.cos(aa), uy = Math.sin(aa), vx = Math.cos(ba), vy = Math.sin(ba);
    const det = ux * (-vy) - uy * (-vx);
    let px = NaN, py = NaN, t = NaN, s2 = NaN;
    if (Math.abs(det) > 1e-9) { const rx = bx - ax, ry = by - ay; t = (rx * (-vy) - ry * (-vx)) / det; s2 = (ux * ry - uy * rx) / det; px = ax + t * ux; py = ay + t * uy; }
    const span = Math.max(10, Math.abs(bx - ax) + Math.abs(by - ay), Number.isFinite(px) ? Math.hypot(px - ax, py - ay) * 1.2 : 0);
    const series = [{ x: [ax, ax + span * ux], y: [ay, ay + span * uy], label: 'bearing from A' }, { x: [bx, bx + span * vx], y: [by, by + span * vy], label: 'bearing from B' }];
    const pts = [{ x: ax, y: ay, label: 'A', color: color(3) }, { x: bx, y: by, label: 'B', color: color(3) }];
    if (Number.isFinite(px) && t > 0 && s2 > 0) pts.push({ x: px, y: py, label: 'P', color: color(1) });
    const xsAll = [ax, bx, px].filter(Number.isFinite), ysAll = [ay, by, py].filter(Number.isFinite);
    const pad = 3;
    plot($('#tr-plot'), { height: 280, xlabel: 'x', ylabel: 'y', xlim: [Math.min(...xsAll) - pad, Math.max(...xsAll) + pad], ylim: [Math.min(...ysAll) - pad, Math.max(...ysAll) + pad], series, points: pts });
    $('#tr-out').innerHTML = Number.isFinite(px) ? (t > 0 && s2 > 0 ? `Solve A + t·(cos α, sin α) = B + s·(cos β, sin β): t = ${fmt(t, 3)}, s = ${fmt(s2, 3)} → <span class="v">P = (${fmt(px, 3)}, ${fmt(py, 3)})</span>` : '<span class="bad-text">The lines cross behind an observer, so the rays don\'t meet (check the bearings).</span>') : '<span class="bad-text">Parallel bearings: no unique intersection.</span>';
  });

  // ---------- particle filter ----------
  const ANCH = [[0, 0], [10, 0], [5, 10]];
  let PF = null;
  function pfReset() {
    const n = Math.max(20, Math.min(3000, Math.floor(num('#pf-n'))));
    const parts = []; for (let i = 0; i < n; i++) parts.push([Math.random() * 10, Math.random() * 10]);
    PF = { parts, k: 0, truth: [8, 5], est: null, history: [] };
    pfDraw('Particles start uniformly over the room (we know nothing).');
  }
  function pfStep() {
    const sR = Math.max(0.05, num('#pf-s')), sM = Math.max(0, num('#pf-m'));
    const ang = 0.18 * (PF.k + 1), prev = PF.truth;
    const next = [5 + 3 * Math.cos(ang), 5 + 3 * Math.sin(ang)];
    const dx = next[0] - prev[0], dy = next[1] - prev[1];
    PF.truth = next; PF.k++;
    // predict: apply odometry with noise
    for (const p of PF.parts) { p[0] += dx + sM * CIOT.gauss(); p[1] += dy + sM * CIOT.gauss(); }
    // measure
    const z = ANCH.map(a => Math.hypot(next[0] - a[0], next[1] - a[1]) + sR * CIOT.gauss());
    const w = PF.parts.map(p => { let ll = 0; ANCH.forEach((a, i) => { const r = z[i] - Math.hypot(p[0] - a[0], p[1] - a[1]); ll += -r * r / (2 * sR * sR); }); return ll; });
    const mx = Math.max(...w); const ws = w.map(v => Math.exp(v - mx)); const S = ws.reduce((a, b) => a + b, 0);
    // estimate (weighted mean)
    let ex = 0, ey = 0; PF.parts.forEach((p, i) => { ex += p[0] * ws[i] / S; ey += p[1] * ws[i] / S; });
    PF.est = [ex, ey];
    // systematic resampling
    const n = PF.parts.length, out = []; let c = ws[0] / S, i = 0; const u0 = Math.random() / n;
    for (let j = 0; j < n; j++) { const u = u0 + j / n; while (u > c && i < n - 1) { i++; c += ws[i] / S; } out.push([PF.parts[i][0], PF.parts[i][1]]); }
    PF.parts = out;
    const ess = 1 / ws.reduce((a, v) => a + (v / S) ** 2, 0);
    PF.history.push(Math.hypot(ex - next[0], ey - next[1]));
    pfDraw(`Step ${PF.k}: moved by (${fmt(dx, 2)}, ${fmt(dy, 2)}); ranges z = [${z.map(v => fmt(v, 2)).join(', ')}]. Effective sample size before resampling ${fmt(ess, 0)}/${n}. Estimate error <b>${fmt(PF.history.at(-1), 2)} m</b>.`);
  }
  function pfDraw(msg) {
    const cv = $('#pf-canvas'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    const X = x => 20 + x / 10 * (W - 40), Y = y => H - 20 - y / 10 * (H - 40);
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = cssVar('--border'); ctx.strokeRect(X(0), Y(10), X(10) - X(0), Y(0) - Y(10));
    ctx.fillStyle = cssVar('--c1'); ctx.globalAlpha = 0.45;
    for (const p of PF.parts) ctx.fillRect(X(p[0]) - 1, Y(p[1]) - 1, 2.5, 2.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = cssVar('--c4'); ANCH.forEach(a => { ctx.beginPath(); ctx.arc(X(a[0]), Y(a[1]), 7, 0, 7); ctx.fill(); });
    ctx.fillStyle = cssVar('--c3'); ctx.beginPath(); ctx.arc(X(PF.truth[0]), Y(PF.truth[1]), 6, 0, 7); ctx.fill();
    if (PF.est) { ctx.strokeStyle = cssVar('--c2'); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(X(PF.est[0]) - 7, Y(PF.est[1]) - 7); ctx.lineTo(X(PF.est[0]) + 7, Y(PF.est[1]) + 7); ctx.moveTo(X(PF.est[0]) + 7, Y(PF.est[1]) - 7); ctx.lineTo(X(PF.est[0]) - 7, Y(PF.est[1]) + 7); ctx.stroke(); ctx.lineWidth = 1; }
    $('#pf-out').innerHTML = msg + '<br><span class="muted">Blue dots = particles · purple = anchors · green = true position · orange ✕ = estimate</span>';
  }
  $('#pf-step').addEventListener('click', pfStep);
  $('#pf-run').addEventListener('click', () => { let i = 0; const t = setInterval(() => { pfStep(); if (++i >= 20) clearInterval(t); }, 150); });
  $('#pf-reset').addEventListener('click', pfReset);
  pfReset();
  CIOT.remember($('#pf-canvas'), () => pfDraw($('#pf-out').innerHTML.split('<br>')[0]));

  // ---------- LS / WLS ----------
  function parsePt(s) { const [a, b] = s.split(',').map(Number); return [a || 0, b || 0]; }
  function lsRun() {
    const an = $('#ls-anchors').value.split('\n').map(l => l.trim().split(/\s+/)).filter(p => p.length >= 4).map(([n, x, y, z, s]) => ({ n, x: +x, y: +y, z: +z, s: +(s || 1) || 1 }));
    if (an.length < 2) { $('#ls-out').textContent = 'Need at least two anchors.'; return; }
    const weighted = $('#ls-obj').value === 'wls';
    const obj = (px, py) => an.reduce((acc, a) => { const r = a.z - Math.hypot(px - a.x, py - a.y); return acc + (weighted ? (r / a.s) ** 2 : r * r); }, 0);
    const name = weighted ? 'J' : 'E';
    // test points
    const tps = [parsePt($('#ls-t1').value), parsePt($('#ls-t2').value)];
    const tpHtml = tps.map(([px, py]) => {
      const cells = an.map(a => { const d = Math.hypot(px - a.x, py - a.y), r = a.z - d; return `${a.n}: h=${fmt(d, 3)}, r=${fmt(r, 3)}${weighted ? `, (r/σ)²=${fmt((r / a.s) ** 2, 4)}` : `, r²=${fmt(r * r, 4)}`}`; }).join('<br>');
      return `<tr><td>(${px}, ${py})</td><td class="small">${cells}</td><td class="v">${fmt(obj(px, py), 4)}</td></tr>`;
    }).join('');
    // Gauss-Newton
    let [px, py] = parsePt($('#ls-start').value);
    const gn = [[0, px, py, obj(px, py)]];
    for (let it = 1; it <= 6; it++) {
      let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
      for (const a of an) {
        const d = Math.hypot(px - a.x, py - a.y) || 1e-9, r = a.z - d, gx = (px - a.x) / d, gy = (py - a.y) / d, w = weighted ? 1 / (a.s * a.s) : 1;
        a11 += w * gx * gx; a12 += w * gx * gy; a22 += w * gy * gy; b1 += w * gx * r; b2 += w * gy * r;
      }
      const det = a11 * a22 - a12 * a12; if (Math.abs(det) < 1e-12) break;
      px += (a22 * b1 - a12 * b2) / det; py += (a11 * b2 - a12 * b1) / det;
      gn.push([it, px, py, obj(px, py)]);
    }
    // grid search over anchor bounding box
    const step = Math.max(0.01, num('#ls-step'));
    const xs = an.map(a => a.x), ys = an.map(a => a.y);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 1) { x0 -= 3; x1 += 3; } if (y1 - y0 < 1) { y0 -= 3; y1 += 3; }
    let best = [0, 0, Infinity], count = 0;
    const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const gx = x0 + i * step, gy = y0 + j * step, v = obj(gx, gy); count++; if (v < best[2]) best = [gx, gy, v]; }
    $('#ls-out').innerHTML = `<b>Test points</b> (${name}(p) = Σ ${weighted ? '((z − h)/σ)²' : '(z − h)²'})<table><tr><th>p</th><th>Per anchor</th><th>${name}(p)</th></tr>${tpHtml}</table>
      <b>Gauss–Newton</b>${weighted ? ' (weighted)' : ''}<table><tr><th>Iter</th><th>Position</th><th>${name}</th></tr>${gn.map(g => `<tr><td>${g[0]}</td><td>(${fmt(g[1], 3)}, ${fmt(g[2], 3)})</td><td>${fmt(g[3], 4)}</td></tr>`).join('')}</table>
      <b>Grid search</b>: [${fmt(x0)}, ${fmt(x1)}] × [${fmt(y0)}, ${fmt(y1)}] at ${step} m = <b>${count.toLocaleString()}</b> test positions → best (${fmt(best[0], 2)}, ${fmt(best[1], 2)}), ${name} = ${fmt(best[2], 4)}`;
    // heatmap
    const cv = $('#ls-canvas'); const W = cv.width, H = cv.height;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let sx = (x1 - x0) * 1.15, sy = (y1 - y0) * 1.15;
    if (sx / sy > W / H) sy = sx * H / W; else sx = sy * W / H;
    const xl = [cx - sx / 2, cx + sx / 2], yl = [cy - sy / 2, cy + sy / 2];
    const draw = () => {
      const m = heatmap(cv, { xlim: xl, ylim: yl, fn: obj, res: 140, log: true });
      const ctx = cv.getContext('2d');
      ctx.font = '12px system-ui';
      for (const a of an) {
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(m.X(a.x), m.Y(a.y), a.z / sx * W, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(m.X(a.x), m.Y(a.y), 5, 0, 7); ctx.fill(); ctx.fillText(a.n, m.X(a.x) + 7, m.Y(a.y) - 7);
      }
      ctx.fillStyle = '#ff5a36'; ctx.beginPath(); ctx.arc(m.X(best[0]), m.Y(best[1]), 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath();
      gn.forEach((g, i) => { if (i === 0) ctx.moveTo(m.X(g[1]), m.Y(g[2])); else ctx.lineTo(m.X(g[1]), m.Y(g[2])); }); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = '#fff'; ctx.fillText(`${name}(p), log colour: bright = low`, 8, 16); ctx.fillText('red = grid best, white path = Gauss–Newton', 8, H - 8);
    };
    draw(); CIOT.remember(cv, draw);
  }
  bind($('#lab-ls'), lsRun);

  // ---------- likelihood ----------
  bind($('#lab-lik'), () => {
    const z = num('#lk-z'), s = Math.max(1e-3, num('#lk-s'));
    const cands = $('#lk-c').value.split(',').map(Number).filter(Number.isFinite);
    const pdf = n => Math.exp(-n * n / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
    const xs = [], ys = []; for (let n = -4 * s - 1; n <= 4 * s + 1; n += s / 40) { xs.push(n); ys.push(pdf(n)); }
    plot($('#lk-plot'), { xlabel: 'Residual z − h(p) (m)', ylabel: 'Density (1/m)', height: 220, series: [{ x: xs, y: ys, label: `N(0, ${s}²)` }],
      points: cands.map((c, i) => ({ x: z - c, y: pdf(z - c), label: `h=${c}`, color: color(i + 1) })) });
    const L = cands.map(c => pdf(z - c));
    $('#lk-out').innerHTML = cands.map((c, i) => `Candidate with model range ${c} m: residual ${fmt(z - c, 3)} m → f = <span class="v">${fmt(L[i], 4)} m⁻¹</span>, NLL = −ln f = ${fmt(-Math.log(L[i]), 3)}`).join('<br>')
      + (cands.length > 1 ? `<br>Most likely: <b>${cands[L.indexOf(Math.max(...L))]} m</b> (likelihood ratio ${fmt(Math.max(...L) / Math.min(...L), 3)}). With several independent sensors, multiply the likelihoods (or add the NLLs).` : '');
  });
})();
