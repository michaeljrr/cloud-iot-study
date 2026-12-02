/* UWB labs: cross-correlation, bandwidth resolution, two-way ranging */
(function () {
  const { $, fmt, plot, num, bind, color, mulberry32, seededGauss } = CIOT;
  const C_M_PER_NS = 0.3;

  bind($('#lab-xc'), () => {
    const ref = ($('#x-ref').value.match(/[+-]?\d*\.?\d+/g) || ['1']).map(Number);
    const d = Math.round(num('#x-d')), rr = Math.round(num('#x-r')), a = num('#x-a'), sg = num('#x-n'), th = num('#x-th');
    const T = Math.max(d, rr) + ref.length + 8;
    const r = new Array(T + ref.length).fill(0);
    const rng = mulberry32(11);
    ref.forEach((p, n) => { if (d + n < r.length) r[d + n] += p; if (rr + n < r.length) r[rr + n] += a * p; });
    for (let i = 0; i < r.length; i++) r[i] += sg * seededGauss(rng);
    const ks = [], cs = [];
    for (let k = 0; k <= T; k++) { let c = 0; ref.forEach((p, n) => { c += p * (r[k + n] || 0); }); ks.push(k); cs.push(c); }
    let first = -1;
    for (let k = 0; k < cs.length; k++) { if (cs[k] >= th && (k === 0 || cs[k] >= cs[k - 1]) && (k === cs.length - 1 || cs[k] >= cs[k + 1])) { first = k; break; } }
    const maxK = cs.indexOf(Math.max(...cs));
    plot($('#x-plot'), { xlabel: 'Candidate arrival time (ns)', ylabel: 'Cross-correlation score', height: 250, series: [{ x: ks, y: cs, label: 'C[k]', mode: 'line' }, { x: ks, y: cs, mode: 'points', r: 3 }],
      hlines: [{ y: th, label: 'threshold', color: color(4) }], vlines: first >= 0 ? [{ x: first, label: 'first arrival', color: color(2) }] : [] });
    const show = k => `${k} ns: samples (${ref.map((_, n) => fmt(r[k + n] || 0, 2)).join(', ')}) × ref (${ref.join(', ')}) = ${fmt(cs[k], 3)}`;
    $('#x-out').innerHTML = `${show(Math.max(0, d - 1))}<br>${show(d)}<br>${rr < cs.length ? show(rr) : ''}<br>
      ${first >= 0 ? `First peak ≥ threshold at <span class="v">${first} ns</span> → range = 0.3 m/ns × ${first} = <span class="v">${fmt(first * C_M_PER_NS, 2)} m</span>` : '<span class="bad-text">No peak above the threshold (missed detection).</span>'}
      ${maxK !== first ? `<br><span class="bad-text">The strongest peak (${maxK} ns) is not the first arrival. Taking the max would overestimate the range by ${fmt((maxK - first) * C_M_PER_NS, 2)} m.</span>` : ''}`;
  });

  const sinc = x => Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
  bind($('#lab-bw'), () => {
    const B1 = num('#b-1') * 1e6, B2 = num('#b-2') * 1e6, d = num('#b-d'), r = num('#b-r'), a = num('#b-a');
    const ts = [], y1 = [], y2 = [];
    for (let t = d - 12; t <= r + 12; t += 0.05) { ts.push(t); y1.push(Math.abs(sinc(B1 * (t - d) * 1e-9) + a * sinc(B1 * (t - r) * 1e-9))); y2.push(Math.abs(sinc(B2 * (t - d) * 1e-9) + a * sinc(B2 * (t - r) * 1e-9))); }
    plot($('#b-plot'), { xlabel: 'Candidate arrival time (ns)', ylabel: 'Match magnitude', height: 250, series: [{ x: ts, y: y1, label: `${num('#b-1')} MHz receiver` }, { x: ts, y: y2, label: `${num('#b-2')} MHz receiver` }],
      vlines: [{ x: d, label: 'direct' }, { x: r, label: 'reflection' }] });
    const dt = Math.abs(r - d);
    const line = B => `B = ${fmt(B / 1e6)} MHz → 1/B = <b>${fmt(1e9 / B, 3)} ns</b> (≈ ${fmt(3e8 / B, 3)} m of path). Separation ${fmt(dt)} ns ${dt >= 1e9 / B ? '<span class="good-text">≥ 1/B: resolvable</span>' : '<span class="bad-text">&lt; 1/B: the peaks merge</span>'}`;
    $('#b-out').innerHTML = line(B1) + '<br>' + line(B2) + '<br><span class="small muted">Ideal flat-band model: the correlation peak is a sinc whose first zero is at 1/B from the centre.</span>';
  });

  bind($('#lab-twr'), () => {
    const dist = num('#w-d'), off = num('#w-off'), e = num('#w-e') / 100, Db = num('#w-db'), Da = num('#w-da');
    const tof = dist / C_M_PER_NS;
    const A = t => 1000 + off + (1 + e) * (t - 1000);
    const Ainv = a => 1000 + (a - 1000 - off) / (1 + e);
    const t0 = 1000, t1 = t0 + tof, a1 = A(t1), a2 = a1 + Db, t2 = Ainv(a2), t3 = t2 + tof, t4 = t3 + Da, t5 = t4 + tof, a5 = A(t5);
    const Ra = t3 - t0, Rb = a5 - a2;
    const naive = a1 - t0;
    const ss = (Ra - Db) / 2, ssK = (Ra - Db / (1 + e)) / 2;
    const ds = (Ra * Rb - Da * Db) / (Ra + Rb + Da + Db);
    const k = (Db + Rb) / (Ra + Da);
    const dsK = (Ra - Db / k) / 2, dsKsym = ((Ra - Db / k) + (Rb / k - Da)) / 4;
    const r = x => `${fmt(x, 2)} ns → ${fmt(x * C_M_PER_NS, 3)} m`;
    const err = x => { const v = (x - tof) * C_M_PER_NS; return Math.abs(v) < 0.005 ? '<span class="good-text">exact</span>' : `<span class="${Math.abs(v) > 0.1 ? 'bad-text' : ''}">${v > 0 ? '+' : ''}${fmt(v, 3)} m</span>`; };
    $('#w-out').innerHTML = `True ToF = ${fmt(dist)} m / 0.3 m/ns = <b>${fmt(tof, 3)} ns</b>
      <table><tr><th>Event</th><th>Device clock</th><th>Anchor clock</th><th>Actual time</th></tr>
      <tr><td>Device sends poll</td><td>${fmt(t0, 2)}</td><td>(${fmt(A(t0), 2)})</td><td>${fmt(t0, 2)}</td></tr>
      <tr><td>Anchor receives poll</td><td></td><td>${fmt(a1, 2)}</td><td>${fmt(t1, 2)}</td></tr>
      <tr><td>Anchor sends reply</td><td></td><td>${fmt(a2, 2)}</td><td>${fmt(t2, 2)}</td></tr>
      <tr><td>Device receives reply</td><td>${fmt(t3, 2)}</td><td></td><td>${fmt(t3, 2)}</td></tr>
      <tr><td>Device sends final</td><td>${fmt(t4, 2)}</td><td></td><td>${fmt(t4, 2)}</td></tr>
      <tr><td>Anchor receives final</td><td></td><td>${fmt(a5, 2)}</td><td>${fmt(t5, 2)}</td></tr></table>
      Intervals: R_A = ${fmt(Ra, 2)}, D_A = ${fmt(Da, 2)} (device clock); D_B = ${fmt(Db, 2)}, R_B = ${fmt(Rb, 2)} (anchor clock). Physical anchor wait = ${fmt(t2 - t1, 2)} ns.
      <table><tr><th>Method</th><th>Estimate</th><th>Error</th></tr>
      <tr><td>Naive one-way (anchor rx − device tx)</td><td>${r(naive)}</td><td>${err(naive)} (includes the clock offset)</td></tr>
      <tr><td>SS-TWR, uncorrected (R_A − D_B)/2</td><td>${r(ss)}</td><td>${err(ss)}</td></tr>
      <tr><td>SS-TWR with true rate ratio (R_A − D_B/(1+e))/2</td><td>${r(ssK)}</td><td>${err(ssK)}</td></tr>
      <tr><td>DS-TWR local readings (R_A·R_B − D_A·D_B)/(ΣR + ΣD)</td><td>${r(ds)}</td><td>${err(ds)}</td></tr>
      <tr><td>DS-TWR + rate compensation, k̂ = (D_B+R_B)/(R_A+D_A) = ${fmt(k, 4)}</td><td>${r(dsK)}</td><td>${err(dsK)}</td></tr>
      <tr><td>…symmetric average ((R_A − D_B/k̂) + (R_B/k̂ − D_A))/4</td><td>${r(dsKsym)}</td><td>${err(dsKsym)}</td></tr></table>
      <div class="small muted">The fixed offset (${off} ns) never matters for any TWR method, because each interval is measured on one clock. Only the <b>rate</b> error matters, and DS-TWR estimates it.</div>`;
  });
})();
