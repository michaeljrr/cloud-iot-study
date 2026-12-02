/* Extras labs: serverless cost, quantisation, LoRa airtime, Kalman filter */
(function () {
  const { $, fmt, fmtSI, plot, num, bind, color, mulberry32, seededGauss } = CIOT;

  // ---------- serverless cost ----------
  bind($('#lab-sls'), () => {
    const N = num('#sl-n'), d = num('#sl-d') / 1000, mem = num('#sl-m') / 1024, g = num('#sl-g'), r = num('#sl-r'), vm = num('#sl-v');
    const cost = n => n * d * mem * g + n / 1e6 * r;
    const vmMonth = vm * 730;
    const per = cost(1);
    const be = vmMonth / per;
    const xs = [], y1 = [], y2 = [];
    const top = Math.max(N * 2, be * 1.5);
    for (let i = 0; i <= 60; i++) { const n = top * i / 60; xs.push(n / 1e6); y1.push(cost(n)); y2.push(vmMonth); }
    plot($('#sl-plot'), { xlabel: 'Invocations per month (millions)', ylabel: 'US$ / month', height: 220,
      series: [{ x: xs, y: y1, label: 'Serverless' }, { x: xs, y: y2, label: 'Always-on VM', dash: '5 4' }], points: [{ x: N / 1e6, y: cost(N), label: 'you', color: color(1) }] });
    $('#sl-out').innerHTML = `Compute: ${fmt(N)} × ${fmt(d)} s × ${fmt(mem, 3)} GB = ${fmt(N * d * mem, 0)} GB-s × $${g} = $${fmt(N * d * mem * g, 2)}; requests: ${fmt(N / 1e6, 2)}M × $${r} = $${fmt(N / 1e6 * r, 2)}<br>
      Serverless ≈ <span class="v">$${fmt(cost(N), 2)}/month</span> vs VM ≈ <span class="v">$${fmt(vmMonth, 2)}/month</span> (730 h). Break-even ≈ <b>${fmt(be / 1e6, 1)} M invocations/month</b> (${fmt(be / 730 / 3600, 1)} req/s sustained).
      <div class="small muted">2.6 M/month = 1 reading/s from one device. Free tiers are ignored. Prices are illustrative (AWS Lambda x86 list price at the time of writing), so check current pricing.</div>`;
  });

  // ---------- quantisation ----------
  bind($('#lab-q'), () => {
    const P = num('#q-p') * 1000, b = +$('#q-b').value, flash = num('#q-f') * 1024;
    const rng = mulberry32(3);
    const w = Array.from({ length: 4000 }, () => 0.1 * seededGauss(rng));
    const qerr = bits => {
      if (bits >= 32) return 0;
      if (bits === 16) return 0.1 * 2 ** -11; // fp16 ≈ 11-bit mantissa (relative)
      const L = 2 ** (bits - 1) - 1, mx = Math.max(...w.map(Math.abs)), sc = mx / L;
      let e = 0; for (const x of w) { const q = Math.max(-L, Math.min(L, Math.round(x / sc))); e += (x - q * sc) ** 2; }
      return Math.sqrt(e / w.length);
    };
    const bitsList = [32, 16, 8, 4, 2];
    const sizes = bitsList.map(k => P * k / 8);
    const errs = bitsList.map(qerr);
    plot($('#q-plot'), { xlabel: 'Bits per weight', ylabel: 'RMS weight error (σ_w = 0.1)', height: 200, series: [{ x: bitsList, y: errs, mode: 'line', label: 'quantisation error' }, { x: bitsList, y: errs, mode: 'points' }], points: [{ x: b, y: qerr(b), label: `${b}-bit`, color: color(1) }] });
    const sz = P * b / 8;
    $('#q-out').innerHTML = `Model size = ${fmt(P, 0)} params × ${b} bits / 8 = <span class="v">${fmtSI(sz, 'B')}</span> (vs ${fmtSI(sizes[0], 'B')} at float32, ${fmt(32 / b, 1)}× smaller)<br>
      Flash budget ${fmtSI(flash, 'B')} → ${sz <= flash ? '<span class="good-text">fits</span>' : '<span class="bad-text">does not fit</span>'}${sz <= flash ? ` (${fmt(100 * sz / flash, 1)}% used)` : ''}<br>
      RMS error ${fmt(qerr(b), 5)} (${fmt(100 * qerr(b) / 0.1, 2)}% of the weight std). int8 is usually near-lossless for accuracy. 4-bit and below typically needs quantisation-aware training.`;
  });

  // ---------- LoRa ----------
  bind($('#lab-lora'), () => {
    const SF = +$('#lo-sf').value, BW = +$('#lo-bw').value * 1e3, PL = num('#lo-pl'), CR = +$('#lo-cr').value - 4, npre = num('#lo-pre'), dc = num('#lo-dc') / 100;
    const DE = (SF >= 11 && BW === 125e3) ? 1 : 0, IH = 0, CRC = 1;
    const Ts = 2 ** SF / BW, Tpre = (npre + 4.25) * Ts;
    const nPay = 8 + Math.max(Math.ceil((8 * PL - 4 * SF + 28 + 16 * CRC - 20 * IH) / (4 * (SF - 2 * DE))) * (CR + 4), 0);
    const toa = Tpre + nPay * Ts;
    const rb = SF * (4 / (4 + CR)) / Ts;
    const off = toa * (1 / dc - 1);
    $('#lo-out').innerHTML = `<ol class="steps">
      <li>Symbol time T_s = 2^SF / BW = 2^${SF} / ${fmt(BW / 1e3)} kHz = <span class="v">${fmtSI(Ts, 's')}</span></li>
      <li>Preamble = (${npre} + 4.25) × T_s = ${fmtSI(Tpre, 's')}</li>
      <li>Payload symbols = 8 + max(⌈(8·${PL} − 4·${SF} + 28 + 16 − 0) / (4·(${SF} − 2·${DE}))⌉ × ${CR + 4}, 0) = ${nPay}${DE ? ' (low-data-rate optimise on)' : ''}</li>
      <li>Time on air = ${fmtSI(Tpre, 's')} + ${nPay} × ${fmtSI(Ts, 's')} = <span class="v">${fmtSI(toa, 's')}</span></li>
      <li>Raw bit rate = SF × 4/(4+CR) / T_s = ${fmtSI(rb, 'b/s')}</li>
      <li>${fmt(dc * 100)}% duty cycle → wait ≥ ${fmtSI(off, 's')} before the next uplink → max ${fmt(86400 / (toa + off), 0)} messages/day</li></ol>
      <div class="small muted">Semtech AN1200.13 formula (explicit header, CRC on). Each SF step roughly doubles the airtime (and energy) but gains ~2.5 dB of link budget. SF7/125 kHz with 20 B ≈ 56.6 ms.</div>`;
  });

  // ---------- Kalman ----------
  bind($('#lab-kf'), () => {
    const sg = num('#kf-g'), bias = num('#kf-b'), sa = num('#kf-a'), al = num('#kf-al'), qs = num('#kf-q');
    const dt = 0.02, N = 500, rng = mulberry32(21);
    const Q = qs * (sg * dt) ** 2 + 1e-9, R = sa * sa;
    let xg = 0, xc = 0, xk = 0, P = 10;
    // 2-state [angle, bias]
    let a2 = 0, b2 = 0, P00 = 10, P01 = 0, P10 = 0, P11 = 1;
    const Qa = Q, Qb = 1e-4 * qs;
    const t = [], tr = [], acc = [], gy = [], cf = [], kf = [], k2 = [], Ks = [], bs = [];
    let e = { acc: 0, gy: 0, cf: 0, kf: 0, k2: 0 };
    for (let i = 0; i < N; i++) {
      const tt = i * dt, th = 30 * Math.sin(0.6 * tt) + 10 * Math.sin(2.1 * tt);
      const omega = 30 * 0.6 * Math.cos(0.6 * tt) + 10 * 2.1 * Math.cos(2.1 * tt);
      const g = omega + bias + sg * seededGauss(rng), z = th + sa * seededGauss(rng);
      xg += g * dt;
      xc = al * (xc + g * dt) + (1 - al) * z;
      const xm = xk + g * dt, Pm = P + Q, K = Pm / (Pm + R);
      xk = xm + K * (z - xm); P = (1 - K) * Pm;
      // 2-state predict: a += (g - b)dt, F = [[1, -dt], [0, 1]]
      a2 += (g - b2) * dt;
      const n00 = P00 - dt * (P10 + P01) + dt * dt * P11 + Qa, n01 = P01 - dt * P11, n10 = P10 - dt * P11, n11 = P11 + Qb;
      const S = n00 + R, K0 = n00 / S, K1 = n10 / S, y = z - a2;
      a2 += K0 * y; b2 += K1 * y;
      P00 = n00 - K0 * n00; P01 = n01 - K0 * n01; P10 = n10 - K1 * n00; P11 = n11 - K1 * n01;
      t.push(tt); tr.push(th); acc.push(z); gy.push(xg); cf.push(xc); kf.push(xk); k2.push(a2); Ks.push(K); bs.push(b2);
      if (i > 50) { e.acc += (z - th) ** 2; e.gy += (xg - th) ** 2; e.cf += (xc - th) ** 2; e.kf += (xk - th) ** 2; e.k2 += (a2 - th) ** 2; }
    }
    const rm = k => Math.sqrt(e[k] / (N - 51));
    plot($('#kf-plot'), { xlabel: 'Time (s)', ylabel: 'Angle (°)', height: 260, series: [
      { x: t, y: acc, mode: 'points', r: 1.5, label: 'Accel angle', color: color(5), opacity: 0.5 },
      { x: t, y: gy, label: 'Gyro integrated', color: color(3), dash: '4 3' },
      { x: t, y: tr, label: 'Truth', color: color(5), width: 3 },
      { x: t, y: cf, label: `Complementary α=${al}`, color: color(1) },
      { x: t, y: kf, label: 'Kalman (angle only)', color: color(0) },
      { x: t, y: k2, label: 'Kalman (angle + bias)', color: color(2) }] });
    plot($('#kf-k'), { xlabel: 'Time (s)', ylabel: 'Gyro bias (°/s)', height: 160, series: [{ x: t, y: bs, label: '2-state bias estimate', color: color(2) }, { x: [0, t[N - 1]], y: [bias, bias], label: 'true bias', color: color(5), dash: '4 3' }] });
    const Kinf = Ks[N - 1];
    $('#kf-out').innerHTML = `Q = ${fmt(Q, 6)}, R = ${fmt(R, 2)} → steady-state gain K∞ = <span class="v">${fmt(Kinf, 4)}</span> ⇒ equivalent complementary α = 1 − K∞ = <span class="v">${fmt(1 - Kinf, 4)}</span><br>
      RMS error (after 1 s): accel only ${fmt(rm('acc'), 2)}° · gyro only ${fmt(rm('gy'), 2)}° (bias drift) · complementary ${fmt(rm('cf'), 2)}° · Kalman 1-state ${fmt(rm('kf'), 2)}° · <b>Kalman 2-state ${fmt(rm('k2'), 2)}°</b> (bias estimate ${fmt(bs[N - 1], 2)} vs true ${bias} °/s)
      <div class="small muted">Set α to the printed equivalent and the two curves coincide. A bigger accel noise (R) gives a smaller K (trust the gyro more). A noisier gyro (Q) gives a bigger K. The 1-state filter (like the complementary filter) leaves a small bias-driven lag. The 2-state filter estimates the gyro bias and subtracts it.</div>`;
  });
})();
