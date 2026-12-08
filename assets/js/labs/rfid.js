/* RFID labs: load modulation, query tree, Gen2 slot efficiency, Caraoke CFO peak counting */
(function () {
  const { $, fmt, plot, num, bind, color, mulberry32, seededGauss } = CIOT;

  // ---------- load modulation ----------
  bind($('#lab-lm'), () => {
    const bits = ($('#lm-b').value.match(/[01]/g) || []).map(Number);
    const xs = [0, 2], ys = [0.3, 0.3];
    bits.forEach((b, i) => { xs.push(2 + i, 3 + i); ys.push(b ? 1 : 0.3, b ? 1 : 0.3); });
    xs.push(2 + bits.length, 4 + bits.length); ys.push(0.3, 0.3);
    plot($('#lm-plot'), { xlabel: 'Time (bit periods)', ylabel: 'Reader coil current', height: 190, ylim: [0, 1.2],
      series: [{ x: xs, y: ys, label: 'reader current' }],
      vlines: [{ x: 2, label: 'tag starts replying' }] });
    $('#lm-out').innerHTML = bits.length
      ? `The tag switches its load for each bit, so through mutual inductance the reader's coil current steps between two levels. Reader decodes <span class="v">${bits.join(' ')}</span> (high = 1, low = 0).
        <div class="small muted">Before the reply the tag is just harvesting energy, so the reader sees a steady baseline current.</div>`
      : '<span class="bad-text">Enter some 0/1 bits.</span>';
  });

  // ---------- query tree ----------
  bind($('#lab-qt'), () => {
    const ids = [...new Set(($('#qt-ids').value.match(/[01]+/g) || []))];
    if (!ids.length) { $('#qt-out').innerHTML = '<span class="bad-text">Enter binary tag IDs.</span>'; return; }
    const maxLen = Math.max(...ids.map(s => s.length));
    const queue = ['0', '1'], rows = [];
    let reads = 0, coll = 0, empty = 0, guard = 0;
    while (queue.length && guard++ < 400) {
      const p = queue.shift();
      const rep = ids.filter(id => id.startsWith(p));
      let res;
      if (rep.length === 0) { res = '<span class="muted">no reply</span>'; empty++; }
      else if (rep.length === 1) { res = `<span class="good-text">tag ${rep[0]} read</span>`; reads++; }
      else if (p.length >= maxLen) { res = `<span class="bad-text">collision (${rep.join(', ')}): IDs can't be split further</span>`; coll++; }
      else { res = `<span class="bad-text">collision</span> (${rep.join(', ')}) → split into ${p}0 and ${p}1`; coll++; queue.push(p + '0', p + '1'); }
      rows.push(`<tr><td>${rows.length + 1}</td><td><code>${p}</code></td><td>${res}</td></tr>`);
    }
    $('#qt-out').innerHTML = `<div class="table-wrap"><table><tr><th>#</th><th>Query prefix</th><th>Result</th></tr>${rows.join('')}</table></div>
      <span class="v">${rows.length} queries</span> to read ${reads} of ${ids.length} tag(s): ${reads} single replies, ${coll} collisions, ${empty} empty.
      Tags sharing a long prefix (try 0100, 0101) need extra queries.
      <div class="small muted">Starts from prefixes 0 and 1, like the slide's tree (b). Breadth-first order.</div>`;
  });

  // ---------- Gen2 slot efficiency ----------
  bind($('#lab-se'), () => {
    const N = Math.max(1, Math.round(num('#se-n'))), Q = Math.max(0, Math.min(10, Math.round(num('#se-q')))), K = 2 ** Q;
    const E = (n, k) => k === 1 ? (n === 1 ? 1 : 0) : n * (1 / k) * (1 - 1 / k) ** (n - 1);
    const qs = [...Array(11).keys()], es = qs.map(q => 100 * E(N, 2 ** q));
    const best = qs.reduce((b, q) => es[q] > es[b] ? q : b, 0);
    plot($('#se-plot'), { xlabel: 'Q (K = 2^Q slots)', ylabel: 'Slot efficiency E (%)', height: 210, ylim: [0, 100],
      series: [{ x: qs, y: es, label: `E for N = ${N} tags`, mode: 'line' }, { x: qs, y: es, mode: 'points' }],
      hlines: [{ y: 100 / Math.E, label: '1/e ≈ 36.8%' }], points: [{ x: Q, y: 100 * E(N, K), label: `Q = ${Q}`, color: color(1) }] });
    const rng = mulberry32(Math.round(num('#se-s')) * 7919 + N * 31 + Q);
    const slots = Array.from({ length: K }, () => []);
    const names = i => i < 26 ? String.fromCharCode(65 + i) : 'T' + (i + 1);
    for (let i = 0; i < N; i++) slots[Math.floor(rng() * K)].push(names(i));
    const ok = slots.filter(s => s.length === 1).length, col = slots.filter(s => s.length > 1).length, em = K - ok - col;
    const show = K <= 64 ? slots.map((s, i) => `<span class="chip" style="margin:2px;${s.length === 1 ? 'border-color:var(--good)' : s.length > 1 ? 'border-color:var(--bad)' : 'opacity:.55'}">${i + 1}: ${s.length ? s.join('+') : '—'}</span>`).join('') : '<span class="small muted">(too many slots to draw)</span>';
    $('#se-out').innerHTML = `<ol class="steps">
      <li>K = 2^${Q} = ${K} slots, p = 1/K = ${fmt(1 / K, 4)}</li>
      <li>E = N·p·(1 − p)^(N−1) = ${N} × ${fmt(1 / K, 4)} × ${fmt(1 - 1 / K, 4)}^${N - 1} = <span class="v">${fmt(100 * E(N, K), 2)}%</span> → expected ${fmt(K * E(N, K), 2)} successful slots</li>
      <li>Model optimum K = N = ${N}: E = (1 − 1/N)^(N−1) = <b>${fmt(100 * E(N, N), 2)}%</b>. Best power of two: Q = ${best} (K = ${2 ** best}, E = ${fmt(es[best], 2)}%)</li></ol>
      <div>Simulated round: ${show}</div>
      <div>This round: <span class="good-text">${ok} success</span>, <span class="bad-text">${col} collision</span>, ${em} empty → ${fmt(100 * ok / K, 1)}% of slots. ${N - ok} tag(s) retry in a later round. Change the seed: single rounds scatter around the model's average.</div>`;
  });

  // ---------- Caraoke CFO peaks ----------
  bind($('#lab-cfo'), () => {
    const n = Math.max(1, Math.min(20, Math.round(num('#cf-n')))), sp = Math.max(1, num('#cf-s')), res = Math.max(0.2, num('#cf-r'));
    const rng = mulberry32(Math.round(num('#cf-seed')) * 101 + 7);
    const tags = Array.from({ length: n }, () => ({ f: (rng() * 2 - 1) * sp, a: 0.6 + 0.4 * rng() }));
    const sinc = x => Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const lo = -sp * 1.25, hi = sp * 1.25, step = res / 8;
    const fs = [], mag = [];
    const nr = mulberry32(5);
    for (let f = lo; f <= hi; f += step) {
      let pw = 0;
      for (const t of tags) pw += t.a * t.a * sinc((f - t.f) / res) ** 2;
      fs.push(f); mag.push(pw + 0.01 * Math.abs(seededGauss(nr)));
    }
    const mx = Math.max(...mag), th = 0.2 * mx;
    const peaks = [];
    for (let i = 1; i < mag.length - 1; i++) if (mag[i] >= th && mag[i] >= mag[i - 1] && mag[i] > mag[i + 1]) peaks.push(fs[i]);
    plot($('#cf-plot'), { xlabel: 'Carrier frequency offset (kHz)', ylabel: 'Power spectrum', height: 230,
      series: [{ x: fs, y: mag, label: 'spectrum of the overlapping replies' }],
      hlines: [{ y: th, label: 'peak threshold' }], vlines: tags.map(t => ({ x: t.f, color: color(2) })) });
    $('#cf-out').innerHTML = `${n} tags replied at once. Their CFOs (green dashes): ${tags.map(t => fmt(t.f, 1)).sort((a, b) => a - b).join(', ')} kHz.<br>
      Peaks found: <span class="v">${peaks.length}</span> → estimated <b>${peaks.length}</b> vehicle(s)${peaks.length < n ? ` <span class="bad-text">(undercount by ${n - peaks.length}: tags with CFOs closer than about ${fmt(res, 1)} kHz merge into one peak)</span>` : peaks.length > n ? ' <span class="bad-text">(overcount: a spurious peak passed the threshold)</span>' : ' <span class="good-text">(correct)</span>'}.
      <div class="small muted">Each tag's carrier gives one main peak with width ≈ the FFT resolution (1 / observation time). Widen the CFO spread or sharpen the resolution to separate close tags. Illustrative numbers.</div>`;
  });
})();
