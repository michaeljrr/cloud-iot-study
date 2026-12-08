/* Cloud & on-device AI labs: power budget, int8 quantization, pruning, threshold, FedAvg, FD teacher, FL vs SL traffic, sort game */
(function () {
  const { $, fmt, fmtSI, plot, num, bind, color, mulberry32, seededGauss, matchGame } = CIOT;
  const parseNums = s => (String(s).match(/[+-]?\d*\.?\d+(?:e[+-]?\d+)?/gi) || []).map(Number);

  // ---------- power budget ----------
  bind($('#lab-pow'), () => {
    const V = num('#pw-v'), mAh = num('#pw-c'), A = num('#pw-a'), d = num('#pw-d') / 100, S = num('#pw-s');
    const Wh = V * mAh / 1000;
    const avg = p => p * A + (1 - p) * S; // mW
    const days = p => Wh / (avg(p) / 1000) / 24;
    const top = Math.max(10, d * 300);
    const xs = [], ys = [];
    for (let i = 0; i <= 80; i++) { const p = top * i / 80; xs.push(p); ys.push(days(p / 100)); }
    plot($('#pw-plot'), { xlabel: 'Active time (% of time)', ylabel: 'Days per charge', height: 220,
      series: [{ x: xs, y: ys, label: 'Battery life' }], points: [{ x: d * 100, y: days(d), label: `${fmt(days(d), 1)} days`, color: color(1) }] });
    const P = avg(d);
    $('#pw-out').innerHTML = `<ol class="steps">
      <li>Battery energy = ${fmt(V)} V × ${fmt(mAh)} mAh = <span class="v">${fmt(Wh, 3)} Wh</span></li>
      <li>Average power = ${fmt(d, 4)} × ${fmt(A)} mW + ${fmt(1 - d, 4)} × ${fmt(S)} mW = <span class="v">${fmt(P, 3)} mW</span></li>
      <li>Operating time = ${fmt(Wh, 3)} Wh ÷ ${fmt(P, 3)} mW (= ${fmt(P, 3)} × 10⁻³ W) = ${fmt(Wh / (P / 1000), 1)} h = <span class="v">${fmt(days(d), 1)} days</span></li></ol>
      ${P <= 1 ? '<span class="good-text">Within the ~1 mW TinyML target for always-on sensing.</span>' : `<span class="bad-text">Above the ~1 mW TinyML target.</span> At 1 mW this battery would last ${fmt(Wh / 0.001 / 24, 1)} days.`}
      <div class="small muted">Defaults ≈ PineTime battery (3.8 V, 170–180 mAh). Active/idle powers are illustrative: short bursts of tens of mW, as the slide says.</div>`;
  });

  // ---------- int8 quantization ----------
  bind($('#lab-int8'), () => {
    const a = Math.abs(num('#q8-a')) || 1, w = num('#q8-w'), b = +$('#q8-b').value, n = num('#q8-n');
    const L = 2 ** (b - 1) - 1, sc = a / L;
    const raw = w / sc, code = Math.max(-L, Math.min(L, Math.round(raw))), wh = code * sc;
    const xs = [], ys = [];
    for (let i = 0; i <= 400; i++) { const x = -1.2 * a + 2.4 * a * i / 400; xs.push(x); ys.push(Math.max(-L, Math.min(L, Math.round(x / sc))) * sc); }
    plot($('#q8-plot'), { xlabel: 'Real weight w', ylabel: 'Represented value ŵ', height: 220,
      series: [{ x: xs, y: ys, label: `${b}-bit codes`, mode: 'step' }, { x: [-1.2 * a, 1.2 * a], y: [-1.2 * a, 1.2 * a], label: 'ideal ŵ = w', dash: '4 3' }],
      points: [{ x: w, y: wh, label: `code ${code}`, color: color(1) }] });
    const clipped = Math.abs(raw) > L + 0.5;
    $('#q8-out').innerHTML = `<ol class="steps">
      <li>Scale = a / ${L} = ${fmt(a, 4)} / ${L} = <span class="v">${fmt(sc, 5)}</span> (zero point 0)</li>
      <li>w / scale = ${fmt(w, 4)} / ${fmt(sc, 5)} = ${fmt(raw, 3)} → round${clipped ? ' and clip' : ''} → code <span class="v">${code}</span></li>
      <li>ŵ = ${code} × ${fmt(sc, 5)} = <span class="v">${fmt(wh, 5)}</span>, absolute error ${fmt(Math.abs(w - wh), 5)} (max ±${fmt(sc / 2, 5)} unless clipped)</li>
      <li>${fmt(n)} weights: FP32 ${fmtSI(n * 4, 'B')} → ${b}-bit ${fmtSI(n * b / 8, 'B')} (${fmt(32 / b, 2)}× smaller, before scale and metadata)</li></ol>
      ${clipped ? '<span class="bad-text">|w| exceeds a, so the code saturates at the end of the range.</span>' : ''}
      <div class="small muted">Slide case: set a = 1.27 so that scale = 0.01, w = 0.063 → code 6 → 0.060.</div>`;
  });

  // ---------- pruning ----------
  bind($('#lab-prune'), () => {
    const w = parseNums($('#pr-w').value), t = num('#pr-t');
    const after = w.map(x => Math.abs(x) < t ? 0 : x);
    const z = after.filter(x => x === 0).length, nz = w.length - z;
    const cell = (x, was) => `<td style="text-align:center${x === 0 && was !== 0 ? ';color:var(--muted)' : ''}">${fmt(x, 3)}</td>`;
    $('#pr-out').innerHTML = `<div class="table-wrap"><table>
      <tr><th>Before</th>${w.map(x => cell(x)).join('')}</tr>
      <tr><th>After</th>${after.map((x, i) => cell(x, w[i])).join('')}</tr></table></div>
      <span class="v">${z} of ${w.length}</span> weights become zero (${fmt(100 * z / Math.max(1, w.length), 1)}%). The dense array still holds <b>${w.length}</b> positions.
      Sparse storage keeps ${nz} values <b>plus ${nz} positions</b>, so it only saves memory (and time) if the runtime supports the sparse format.`;
  });

  // ---------- threshold trade-off ----------
  bind($('#lab-thr'), () => {
    const t = num('#th-t'), sp = num('#th-s');
    $('#th-t').title = t;
    const rng = mulberry32(19);
    const clip = x => Math.max(0, Math.min(1, x));
    const pos = Array.from({ length: 300 }, () => clip(1 - Math.abs(0.6 * sp * seededGauss(rng)) - 0.02));
    const neg = Array.from({ length: 1200 }, () => clip(0.3 + 2.5 * sp * seededGauss(rng)));
    const miss = th => pos.filter(s => s < th).length / pos.length;
    const fa = th => neg.filter(s => s >= th).length / neg.length;
    const xs = [], ym = [], yf = [];
    for (let i = 0; i <= 100; i++) { const th = 0.3 + 0.69 * i / 100; xs.push(th); ym.push(100 * miss(th)); yf.push(100 * fa(th)); }
    plot($('#th-plot'), { xlabel: 'Double-tap score threshold', ylabel: '% of windows', height: 220, ylim: [0, 100],
      series: [{ x: xs, y: ym, label: 'Missed taps (% of real double taps)' }, { x: xs, y: yf, label: 'False alerts (% of other windows)' }],
      vlines: [{ x: t, label: `threshold ${fmt(t, 2)}` }] });
    $('#th-out').innerHTML = `At threshold <b>${fmt(t, 2)}</b>: missed taps <span class="v">${fmt(100 * miss(t), 1)}%</span> (${pos.filter(s => s < t).length} of ${pos.length}),
      false alerts <span class="v">${fmt(100 * fa(t), 2)}%</span> (${neg.filter(s => s >= t).length} of ${neg.length}).
      Raising the threshold trades false alerts for missed taps. Wider score spread (a weaker model) makes both worse at every threshold.
      <div class="small muted">Synthetic scores: real double taps cluster just below 1 (spread 0.6 × s), other windows ~ N(0.3, 2.5 × s), clipped to [0, 1].</div>`;
  });

  // ---------- FedAvg ----------
  bind($('#lab-fedavg'), () => {
    const cl = ['a', 'b', 'c'].map(k => ({ k: k.toUpperCase(), n: Math.max(0, num('#fa-n' + k)), w: num('#fa-w' + k) })).filter(c => c.n > 0);
    const N = cl.reduce((s, c) => s + c.n, 0);
    if (!N) { $('#fa-out').innerHTML = '<span class="bad-text">Give at least one client some windows.</span>'; return; }
    const avg = cl.reduce((s, c) => s + c.n / N * c.w, 0);
    const plain = cl.reduce((s, c) => s + c.w, 0) / cl.length;
    $('#fa-out').innerHTML = `<ol class="steps">
      <li>Total windows n = ${cl.map(c => c.n).join(' + ')} = ${N}</li>
      <li>Contributions: ${cl.map(c => `${c.k} ${fmt(c.n)}/${N} = <b>${fmt(100 * c.n / N, 1)}%</b>`).join(', ')}</li>
      <li>w_shared = ${cl.map(c => `${fmt(c.n / N, 3)} × ${fmt(c.w, 3)}`).join(' + ')} = <span class="v">${fmt(avg, 4)}</span></li></ol>
      An unweighted mean would give ${fmt(plain, 4)}. FedAvg pulls the shared weight towards the client with more data, whatever its activity mix.`;
  });

  // ---------- federated distillation ----------
  bind($('#lab-fd'), () => {
    const rows = id => $(id).value.split('\n').map(parseNums).filter(r => r.length === 3);
    const mean = rs => [0, 1, 2].map(j => rs.reduce((s, r) => s + r[j], 0) / rs.length);
    const A = rows('#fd-a'), B = rows('#fd-b');
    if (!A.length || !B.length) { $('#fd-out').innerHTML = '<span class="bad-text">Each watch needs at least one line of three numbers.</span>'; return; }
    const sa = mean(A), sb = mean(B), te = [0, 1, 2].map(j => (sa[j] + sb[j]) / 2);
    const show = v => v.map(x => fmt(x, 2) + '%').join(', ');
    $('#fd-out').innerHTML = `<ol class="steps">
      <li>Watch A Walking summary = mean of ${A.length} example(s) = <b>${show(sa)}</b></li>
      <li>Watch B Walking summary = mean of ${B.length} example(s) = <b>${show(sb)}</b></li>
      <li>Server: teacher for Walking = (A + B) / 2 = <span class="v">${show(te)}</span></li>
      <li>Watch C trains on its own Walking examples with this soft target (Still, Walking, Running).</li></ol>
      Each watch sends just 3 numbers per activity, not its model weights. That's why FD traffic is so small.`;
  });

  // ---------- FL vs SL traffic ----------
  bind($('#lab-comm'), () => {
    const P = num('#cm-p'), K = Math.max(1, num('#cm-k')), N = num('#cm-n'), B = Math.max(1, num('#cm-b')), a = num('#cm-a'), q = num('#cm-q');
    const steps = Math.ceil(N / B), rounds = Math.ceil(steps / K);
    const fl = rounds * 2 * P * q, sl = steps * 2 * B * a * q;
    $('#cm-out').innerHTML = `One pass over ${fmt(N)} samples in batches of ${fmt(B)} = <b>${steps} training steps</b>.<br>
      <b>FL</b>: exchange every ${K} steps → ${rounds} rounds × (upload + download) ${fmtSI(P * q, 'B')} = <span class="v">${fmtSI(fl, 'B')}</span><br>
      <b>SL</b>: every step sends activations ${fmt(B)} × ${fmt(a)} × ${q} B = ${fmtSI(B * a * q, 'B')} and gets the same size of gradients back → ${steps} × ${fmtSI(2 * B * a * q, 'B')} = <span class="v">${fmtSI(sl, 'B')}</span><br>
      ${fl < sl ? 'FL sends less here.' : 'SL sends less here.'} FL traffic grows with the <b>parameter count</b> and shrinks with more local steps. SL traffic grows with the <b>cut activation size</b> and the amount of data, and it also needs <b>${steps} exchanges</b> instead of ${rounds}. Larger batches cut the number of exchanges but not the bytes.
      <div class="small muted">Simple model: one device, FL sends the full model each way per round, SL ignores the device-side weights moving between devices in sequential SL.</div>`;
  });

  // ---------- sort game ----------
  matchGame($('#sort-game'), {
    buckets: [{ id: 'fl', label: 'Federated learning' }, { id: 'fd', label: 'Federated distillation' }, { id: 'sl', label: 'Split learning' }],
    items: [
      { text: 'Uploads model weights', bucket: 'fl', why: 'FL clients upload their updated weights for FedAvg.' },
      { text: 'Server computes a weighted average of weights', bucket: 'fl', why: 'That is FedAvg.' },
      { text: 'Several local steps per exchange', bucket: 'fl', why: 'FL trades local work for fewer rounds.' },
      { text: 'Per-activity score summaries', bucket: 'fd', why: 'FD devices average output scores per true label.' },
      { text: 'Peer predictions used as teacher targets', bucket: 'fd', why: 'FD = distillation from combined peer scores.' },
      { text: 'Fewest bits, lower accuracy in the experiment', bucket: 'fd', why: 'The lecture\'s experiment: FD sent fewer bits and had lower test accuracy.' },
      { text: 'Cut layer', bucket: 'sl', why: 'SL splits one model at the cut layer.' },
      { text: 'Server needs the activity labels', bucket: 'sl', why: 'In SL the server computes the loss on the later layers.' },
      { text: 'Exchange every minibatch', bucket: 'sl', why: 'Activations and gradients move at every training step.' },
      { text: 'Device cannot train the full model', bucket: 'sl', why: 'SL keeps only the early layers on the device.' },
      { text: 'Stragglers handled by average pooling', bucket: 'sl', why: 'Parallel SL can average aligned same-label features from ready devices.' },
    ],
  });
})();
