/* Radar & ISAC labs: phase-slope Doppler, range-velocity map, radar calculator, ISAC trade-off, beam search */
(function () {
  const { $, fmt, fmtSI, plot, num, bind, color, mulberry32, seededGauss, C } = CIOT;

  // ---------- phase slope ----------
  bind($('#lab-phase'), () => {
    const fc = num('#ph-f') * 1e9, fd = num('#ph-fd'), Tp = num('#ph-T') * 1e-3, N = Math.max(3, Math.floor(num('#ph-n'))), sg = num('#ph-s');
    const lam = C / fc, rng = mulberry32(5);
    const t = [], wrapped = [], unwrapped = [];
    const phi0 = 0.4;
    for (let k = 0; k < N; k++) {
      const tk = k * Tp, ph = phi0 + 2 * Math.PI * fd * tk + sg * seededGauss(rng);
      t.push(tk * 1e3);
      wrapped.push(((ph % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    }
    unwrapped.push(wrapped[0]);
    for (let k = 1; k < N; k++) {
      let d = wrapped[k] - wrapped[k - 1];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      unwrapped.push(unwrapped[k - 1] + d);
    }
    const fit = CIOT.linfit(t.map(x => x / 1e3), unwrapped);
    const fdEst = fit.slope / (2 * Math.PI), v = lam * fdEst / 2;
    plot($('#ph-plot'), { xlabel: 'Observation time (ms)', ylabel: 'Relative phase (rad)', height: 260,
      series: [
        { x: t, y: wrapped, mode: 'points', label: 'Measured (wrapped to [0, 2π))', color: color(5), r: 3 },
        { x: t, y: unwrapped, mode: 'points', label: 'Full turns counted (unwrapped)', color: color(0), r: 3.5 },
        { x: t, y: t.map(x => fit.intercept + fit.slope * x / 1e3), label: `LS fit: slope ${fmt(fit.slope, 1)} rad/s`, color: color(2) },
      ] });
    const stepPhase = 2 * Math.PI * fd * Tp;
    $('#ph-out').innerHTML = `λ = c/f = ${fmtSI(lam, 'm')}. Fitted slope = ${fmt(fit.slope, 2)} rad/s → f_D = slope/2π = <span class="v">${fmt(fdEst, 2)} Hz</span> (true ${fd}) → v = λ·f_D/2 = <span class="v">${fmt(v, 4)} m/s</span> (${fmt(v * 3.6, 3)} km/h).
      ${Math.abs(stepPhase) > Math.PI ? `<br><span class="bad-text">The phase advances ${fmt(stepPhase, 2)} rad per pulse (> π), so unwrapping is ambiguous (aliasing). Shorten the pulse interval.</span> <span class="badge-extra">Extra</span>` : ''}`;
  });

  // ---------- range-velocity map ----------
  function dft1(re, im, inv) {
    const n = re.length, oR = new Float64Array(n), oI = new Float64Array(n);
    for (let k = 0; k < n; k++) { let sr = 0, si = 0; for (let t = 0; t < n; t++) { const a = -2 * Math.PI * k * t / n; const c = Math.cos(a), s = Math.sin(a); sr += re[t] * c - im[t] * s; si += re[t] * s + im[t] * c; } oR[k] = sr; oI[k] = si; }
    return [oR, oI];
  }
  function rvMap() {
    const fc = 77e9, lam = C / fc, B = num('#rv-B') * 1e6, Tc = num('#rv-Tc') * 1e-6, noise = num('#rv-n');
    const N = 64, M = 32, dR = C / (2 * B), dV = lam / (2 * M * Tc), vMax = lam / (4 * Tc);
    const tg = $('#rv-t').value.split('\n').map(l => l.trim().split(/\s+/).map(Number)).filter(p => p.length >= 2 && p.every(Number.isFinite));
    const rng = mulberry32(9);
    const re = [], im = [];
    const hann = (i, L) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (L - 1));
    for (let m = 0; m < M; m++) {
      const rr = new Float64Array(N), ii = new Float64Array(N);
      for (let n = 0; n < N; n++) {
        let sr = noise * seededGauss(rng) * 0.7, si = noise * seededGauss(rng) * 0.7;
        for (const [R, v, A = 1] of tg) {
          const ph = 2 * Math.PI * (n * R / (dR * N) + m * 2 * v * Tc / lam);
          sr += A * Math.cos(ph); si += A * Math.sin(ph);
        }
        const w = hann(n, N) * hann(m, M);
        rr[n] = sr * w; ii[n] = si * w;
      }
      re.push(rr); im.push(ii);
    }
    const R1r = [], R1i = [];
    for (let m = 0; m < M; m++) { const [a, b] = dft1(re[m], im[m]); R1r.push(a); R1i.push(b); }
    const mag = []; // mag[k][l] k range bin, l velocity bin (shifted)
    for (let k = 0; k < N; k++) {
      const cr = new Float64Array(M), ci = new Float64Array(M);
      for (let m = 0; m < M; m++) { cr[m] = R1r[m][k]; ci[m] = R1i[m][k]; }
      const [a, b] = dft1(cr, ci);
      const row = new Float64Array(M);
      for (let l = 0; l < M; l++) { const ls = (l + M / 2) % M; row[l] = Math.hypot(a[ls], b[ls]); }
      mag.push(row);
    }
    let mx = 0; for (const r of mag) for (const v of r) mx = Math.max(mx, v);
    const dB = mag.map(r => Array.from(r, v => 20 * Math.log10(v / mx + 1e-12)));
    const draw = () => {
      const cv = $('#rv-canvas'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, ml = 46, mb = 34, mt = 8, mr = 8;
      ctx.clearRect(0, 0, W, H);
      const cw = (W - ml - mr) / N, ch = (H - mt - mb) / M;
      for (let k = 0; k < N; k++) for (let l = 0; l < M; l++) {
        const t = Math.max(0, Math.min(1, (dB[k][l] + 40) / 40));
        const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
        const x = t * 4, i = Math.min(3, Math.floor(x)), f = x - i;
        const c = stops[i].map((v, j) => Math.round(v + f * (stops[i + 1][j] - v)));
        ctx.fillStyle = `rgb(${c})`;
        ctx.fillRect(ml + k * cw, mt + (M - 1 - l) * ch, cw + 0.5, ch + 0.5);
      }
      ctx.fillStyle = getComputedStyle(document.body).color; ctx.font = '11px system-ui';
      ctx.fillText('Range (m)', W / 2 - 20, H - 4);
      for (let r = 0; r <= 4; r++) { const k = r * (N - 1) / 4; ctx.fillText(fmt(k * dR, 1), ml + k * cw - 6, H - 18); }
      ctx.save(); ctx.translate(11, H / 2 + 30); ctx.rotate(-Math.PI / 2); ctx.fillText('Velocity (m/s)', 0, 0); ctx.restore();
      for (let q = 0; q <= 4; q++) { const l = q * (M - 1) / 4; const v = (l - M / 2) * dV; ctx.fillText(fmt(v, 1), 16, mt + (M - 1 - l) * ch + ch / 2 + 4); }
    };
    draw(); CIOT.remember($('#rv-canvas'), draw);
    const peaks = [];
    for (let k = 1; k < N - 1; k++) for (let l = 1; l < M - 1; l++) {
      const v = dB[k][l]; if (v < -14) continue;
      let isMax = true; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && dB[k + a][l + b] > v) isMax = false;
      if (isMax) peaks.push([k * dR, (l - M / 2) * dV, v]);
    }
    peaks.sort((a, b) => b[2] - a[2]);
    $('#rv-out').innerHTML = `λ = ${fmtSI(lam, 'm')} · range resolution ΔR = c/2B = <b>${fmt(dR, 3)} m</b> · max range (64 bins) ≈ ${fmt(N * dR, 1)} m<br>
      Observation time M·T<sub>c</sub> = ${fmtSI(M * Tc, 's')} → velocity resolution Δv = λ/(2MT<sub>c</sub>) = <b>${fmt(dV, 3)} m/s</b> · unambiguous ±${fmt(vMax, 2)} m/s <span class="badge-extra">Extra</span><br>
      <b>Detected peaks</b> (local max above −14 dB):<br>${peaks.slice(0, 6).map(p => `R ≈ ${fmt(p[0], 2)} m, v ≈ ${fmt(p[1], 2)} m/s (${fmt(Math.abs(p[2]) < 0.05 ? 0 : p[2], 1)} dB)`).join('<br>') || 'none'}
      <div class="muted">Bright = strong echo. The stationary target sits on the v = 0 row. Targets at the same range separate by velocity. Try lowering the bandwidth until two ranges merge.</div>`;
  }
  bind($('#lab-rv'), rvMap);

  // ---------- radar calculator ----------
  bind($('#lab-radar'), () => {
    const f = num('#ra-f') * 1e9, B = num('#ra-B') * 1e6, T = num('#ra-T') * 1e-3, tau = num('#ra-tau') * 1e-9, v = num('#ra-v'), Tc = num('#ra-Tc') * 1e-6;
    const lam = C / f, R = C * tau / 2;
    const bi = $('#ra-geo').value === 'bi';
    const fd = bi ? (num('#ra-vt') + num('#ra-vr')) / lam : 2 * v / lam;
    const S = B / Tc, fb = S * tau - fd;
    $('#ra-out').innerHTML = `
      <ol class="steps">
        <li>λ = c/f = 3×10⁸ / ${fmt(f / 1e9)}×10⁹ = <span class="v">${fmtSI(lam, 'm')}</span></li>
        <li>Range R = c·τ/2 = 3×10⁸ × ${fmt(tau * 1e9)} ns / 2 = <span class="v">${fmt(R, 3)} m</span></li>
        <li>Doppler ${bi ? `(bistatic) f_D = (v_Tx + v_Rx)/λ = (${num('#ra-vt')} + ${num('#ra-vr')})/${fmtSI(lam, 'm')}` : `(monostatic) f_D = 2v/λ = 2×${v}/${fmtSI(lam, 'm')}`} = <span class="v">${fmtSI(fd, 'Hz')}</span>; phase slope 2πf_D = ${fmt(2 * Math.PI * fd, 1)} rad/s</li>
        <li>Delay resolution 1/B = ${fmtSI(1 / B, 's')} · <b>range resolution c/2B = <span class="v">${fmtSI(C / (2 * B), 'm')}</span></b></li>
        <li>Doppler resolution 1/T = ${fmtSI(1 / T, 'Hz')} · <b>velocity resolution λ/2T = <span class="v">${fmtSI(lam / (2 * T), 'm/s')}</span></b></li>
        <li>FMCW: slope S = B/T_chirp = ${fmtSI(S, 'Hz/s')} → beat f_b = S·τ − f_D = ${fmtSI(S * tau, 'Hz')} − ${fmtSI(fd, 'Hz')} = <span class="v">${fmtSI(fb, 'Hz')}</span> (a moving target biases the range unless Doppler is corrected: an apparent range error of ${fmt(fd / S * C / 2, 3)} m)</li>
      </ol>`;
  });

  // ---------- ISAC trade-off ----------
  bind($('#lab-isac'), () => {
    const rho = num('#is-r'), B = num('#is-B') * 1e6, snr = Math.pow(10, num('#is-snr') / 10), T = num('#is-T') * 1e-3, lam = C / (num('#is-f') * 1e9);
    const cap = B * Math.log2(1 + snr);
    const xs = [], ys = [];
    for (let r = 0.02; r <= 0.981; r += 0.01) { xs.push((1 - r) * cap / 1e6); ys.push(lam / (2 * r * T)); }
    plot($('#is-plot'), { xlabel: 'Data rate (Mbit/s)', ylabel: 'Velocity resolution (m/s), lower = better', height: 240, series: [{ x: xs, y: ys, label: 'Achievable trade-off (vary ρ)' }],
      points: [{ x: (1 - rho) * cap / 1e6, y: lam / (2 * rho * T), label: `ρ=${rho}`, color: color(1) }] });
    $('#is-out').innerHTML = `Time division: data gets (1−ρ) of the frame → rate = (1−ρ)·B·log₂(1+SNR) = <b>${fmt((1 - rho) * cap / 1e6, 1)} Mbit/s</b>. Sensing observes for ρT = ${fmtSI(rho * T, 's')} → Δv = λ/(2ρT) = <b>${fmt(lam / (2 * rho * T), 3)} m/s</b>. More sensing time = finer velocity but less data. That's the trade-off curve on the slide.`;
  });

  // ---------- beam search ----------
  bind($('#lab-beam'), () => {
    const n = num('#bs-n'), k = num('#bs-k'), t = num('#bs-t') * 1e-6, u = num('#bs-u');
    const full = n * t, short = k * t;
    $('#bs-out').innerHTML = `Exhaustive search: ${n} pilots × ${fmtSI(t, 's')} = <b>${fmtSI(full, 's')}</b> per update → ${fmt(100 * full * u, 2)}% of airtime at ${u} updates/s.<br>
      Sensing shortlist: ${k} pilots = <b>${fmtSI(short, 's')}</b> → ${fmt(100 * short * u, 2)}% airtime. Reduction = 1 − ${k}/${n} = <span class="v">${fmt(100 * (1 - k / n), 1)}%</span> fewer tests (the slides report 81–95% with GPS aid, and a 5/64 radar shortlist containing the best beam 93.5% of the time).`;
  });
})();
