/* Sensors labs: gyro integration, averaging, complementary filter */
(function () {
  const { $, fmt, plot, num, bind, mulberry32, seededGauss, linfit, color } = CIOT;

  let seed = 7;
  function gyro() {
    const w = num('#g-w'), b = num('#g-b'), sg = num('#g-s'), dt = Math.max(1e-3, num('#g-dt')), T = Math.max(dt, num('#g-T'));
    const rng = mulberry32(seed);
    const n = Math.round(T / dt);
    const t = [0], ideal = [0], est = [0], biasOnly = [0];
    for (let k = 1; k <= n; k++) {
      const noise = sg * seededGauss(rng);
      t.push(k * dt);
      ideal.push(ideal[k - 1] + w * dt);
      est.push(est[k - 1] + (w + b + noise) * dt);
      biasOnly.push(biasOnly[k - 1] + (w + b) * dt);
    }
    const fitE = linfit(t, est), fitI = linfit(t, ideal);
    plot($('#g-plot'), {
      xlabel: 'Time (s)', ylabel: 'Angle (°)',
      series: [
        { x: t, y: ideal, label: `No bias, no noise (slope ${fmt(fitI.slope, 2)} °/s)`, color: color(0) },
        { x: t, y: est, label: `With bias + noise (fitted slope ${fmt(fitE.slope, 2)} °/s)`, color: color(1) },
        { x: t, y: biasOnly, label: 'Bias only (expected)', color: color(5), dash: '5 4', width: 1.4 },
      ],
    });
    $('#g-out').innerHTML = `Ideal slope = ω = <span class="v">${fmt(w)} °/s</span>, so at t = ${fmt(T)} s the angle is ${fmt(w * T)}°.
      Expected biased slope = ω + b = <span class="v">${fmt(w + b)} °/s</span>, so ${fmt((w + b) * T)}° (this noisy run: ${fmt(est[n], 1)}°, fitted slope ${fmt(fitE.slope, 2)} °/s).
      Drift error at the end = b·T = ${fmt(b * T)}°. The noise adds a random walk with std ≈ σ·Δt·√k = ${fmt(sg * dt * Math.sqrt(n), 2)}° at the end.`;
  }
  $('#g-new').addEventListener('click', () => { seed = Math.floor(Math.random() * 1e9); gyro(); });
  bind($('#lab-gyro'), gyro);

  bind($('#lab-avg'), () => {
    const s = num('#a-s'), n = Math.max(1, num('#a-n')), t = num('#a-t');
    const need = Math.ceil((s / t) ** 2);
    $('#a-out').innerHTML = `σ of the mean of ${fmt(n)} samples = ${s}/√${fmt(n)} = <span class="v">${fmt(s / Math.sqrt(n), 4)}</span>. To reach σ = ${t} you need N ≥ (σ/target)² = <span class="v">${need}</span> samples. Averaging trades latency (it is a low-pass filter) for precision, and it does <b>not</b> remove bias.`;
  });

  function cf() {
    const a = num('#cf-a'), b = num('#cf-b'), gs = num('#cf-gs'), as = num('#cf-as'), dt = Math.max(0.001, num('#cf-dt'));
    const rng = mulberry32(42);
    const T = 20, n = Math.round(T / dt);
    const t = [], tru = [], g = [], acc = [], fu = [];
    let tg = 0, tf = 0;
    let eg = 0, ea = 0, ef = 0;
    for (let k = 0; k <= n; k++) {
      const tk = k * dt;
      const th = 30 * Math.sin(2 * Math.PI * 0.15 * tk) + 15 * Math.sin(2 * Math.PI * 0.4 * tk);
      const om = 30 * 2 * Math.PI * 0.15 * Math.cos(2 * Math.PI * 0.15 * tk) + 15 * 2 * Math.PI * 0.4 * Math.cos(2 * Math.PI * 0.4 * tk);
      const wm = om + b + gs * seededGauss(rng);
      const am = th + as * seededGauss(rng);
      if (k === 0) { tg = th; tf = am; }
      else { tg = tg + wm * dt; tf = a * (tf + wm * dt) + (1 - a) * am; }
      t.push(tk); tru.push(th); g.push(tg); acc.push(am); fu.push(tf);
      eg += (tg - th) ** 2; ea += (am - th) ** 2; ef += (tf - th) ** 2;
    }
    const r = x => Math.sqrt(x / (n + 1));
    plot($('#cf-plot'), {
      xlabel: 'Time (s)', ylabel: 'Angle (°)', height: 320,
      series: [
        { x: t, y: acc, label: 'Accelerometer angle (noisy)', color: color(5), mode: 'points', r: 1.3, opacity: 0.5 },
        { x: t, y: g, label: 'Gyro integration (drifts)', color: color(1) },
        { x: t, y: fu, label: `Complementary filter α=${a}`, color: color(2), width: 2.4 },
        { x: t, y: tru, label: 'True angle', color: color(0), dash: '5 3', width: 1.6 },
      ],
    });
    const tau = a < 1 ? a * dt / (1 - a) : Infinity;
    $('#cf-out').innerHTML = `RMS error: gyro-only <span class="v">${fmt(r(eg), 2)}°</span>, accelerometer-only <span class="v">${fmt(r(ea), 2)}°</span>, fused <span class="v">${fmt(r(ef), 2)}°</span>.
      Filter time constant τ = αΔt/(1−α) ≈ ${fmt(tau, 3)} s <span class="badge-extra">Extra</span>: below τ you trust the gyro, above it the accelerometer.
      Try α = 1 (pure gyro, drifts) and α = 0 (pure accelerometer, noisy).`;
  }
  bind($('#lab-cf'), cf);
})();
