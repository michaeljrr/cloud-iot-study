/* Labs for the embedded page: bandwidth, UART, I2C, SPI, daisy chain, CAN, PWM */
(function () {
  const { $, h, fmt, fmtSI, toBin, wave, onRender, num, bind } = CIOT;

  // ---------- memory bandwidth ----------
  bind($('#lab-bw'), () => {
    const w = num('#bw-w'), f = num('#bw-f') * 1e6;
    const bits = w * f;
    $('#bw-out').innerHTML = `${w} bit × ${fmt(f / 1e6)} MHz = <span class="v">${fmt(bits / 1e6)} Mbit/s</span> = <span class="v">${fmt(bits / 8 / 1e6)} MB/s</span>`;
  });

  // ---------- UART ----------
  function parseValue(str) {
    const t = str.trim();
    if (t.length === 1) return { v: t.charCodeAt(0), desc: `'${t}' → ASCII ${t.charCodeAt(0)}` };
    if (/^0x[0-9a-f]+$/i.test(t)) return { v: parseInt(t, 16), desc: `${t} = ${parseInt(t, 16)}` };
    if (/^0b[01]+$/i.test(t)) return { v: parseInt(t.slice(2), 2), desc: `${t} = ${parseInt(t.slice(2), 2)}` };
    if (/^\d+$/.test(t)) return { v: parseInt(t, 10), desc: `${t}` };
    return { v: 0, desc: 'unrecognised input, using 0' };
  }
  const uartLab = $('#lab-uart');
  function uart() {
    const { v, desc } = parseValue($('#u-char').value || 'a');
    const n = +$('#u-bits').value, parity = $('#u-par').value, lsb = $('#u-order').value === 'lsb';
    const stops = +$('#u-stop').value, baud = num('#u-baud');
    const overflow = v >= (1 << n);
    const msbStr = toBin(v, n);
    const sent = lsb ? msbStr.split('').reverse() : msbStr.split('');
    const sentIdx = lsb ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
    const ones = sent.filter(b => b === '1').length;
    let p = null;
    if (parity === 'even') p = ones % 2;
    if (parity === 'odd') p = 1 - (ones % 2);
    const vals = [1, 1, 0, ...sent.map(Number)], labels = ['idle', '', 'start', ...sentIdx.map(i => 'd' + i)];
    if (p !== null) { vals.push(p); labels.push('P'); }
    for (let k = 0; k < stops; k++) { vals.push(1); labels.push('stop'); }
    vals.push(1, 1); labels.push('', 'idle');
    const hl = vals.map((_, i) => i >= 3 && i < 3 + n);
    onRender(() => wave($('#u-wave'), [{ name: 'TX', values: vals, labels, highlight: hl }], { unit: 36 }));
    const frameBits = 1 + n + (p !== null ? 1 : 0) + stops;
    const tFrame = frameBits / baud;
    $('#u-out').innerHTML = `
      <ol class="steps">
        <li>${desc}${overflow ? ` <span class="bad-text">(doesn't fit in ${n} bits; only the low ${n} bits are sent)</span>` : ''}</li>
        <li>${n}-bit binary (MSB…LSB): <span class="v">${msbStr}</span></li>
        <li>Transmission order (${lsb ? 'LSB first, so reversed' : 'MSB first'}): <span class="v">${sent.join('')}</span></li>
        <li>Number of 1s in data = ${ones}${p === null ? ' (no parity bit)' : `. ${parity} parity → P = <span class="v">${p}</span> so the total number of 1s (data + P) = ${ones + p} is ${parity}`}</li>
        <li>Frame: <span class="v">0 | ${sent.join('')}${p !== null ? ' | ' + p : ''} | ${'1'.repeat(stops)}</span> (start | data | ${p !== null ? 'parity | ' : ''}stop), idle high before and after</li>
        <li>Bits per frame = 1 start + ${n} data${p !== null ? ' + 1 parity' : ''} + ${stops} stop = <b>${frameBits}</b>; bit time = 1/${fmt(baud)} = ${fmtSI(1 / baud, 's')}; frame time = <span class="v">${fmtSI(tFrame, 's')}</span></li>
        <li>Max character rate = ${fmt(baud / frameBits, 1)} char/s; efficiency = ${n}/${frameBits} = ${fmt(100 * n / frameBits, 1)}%</li>
      </ol>`;
  }
  bind(uartLab, uart);

  // ---------- I2C ----------
  function i2c() {
    const mode = +$('#i-mode').value, rw = +$('#i-rw').value, n = Math.max(0, Math.floor(num('#i-n')));
    const f = num('#i-f'), ss = $('#i-ss').checked;
    let addr = parseInt($('#i-addr').value, 16) || 0;
    addr &= mode === 7 ? 0x7f : 0x3ff;
    const data = parseInt($('#i-data').value, 16) & 0xff || 0;
    // build address phase bits
    const segs = []; // {bits:[...], label, kind}
    if (mode === 7) {
      segs.push({ bits: toBin(addr, 7).split('').map(Number), lab: toBin(addr, 7).split('').map((_, i) => 'A' + (6 - i)) });
      segs.push({ bits: [rw], lab: ['R/W'] }); segs.push({ bits: [0], lab: ['ACK'] });
    } else {
      const b1 = [1, 1, 1, 1, 0, ...toBin(addr >> 8, 2).split('').map(Number)];
      segs.push({ bits: b1, lab: ['1', '1', '1', '1', '0', 'A9', 'A8'] });
      segs.push({ bits: [rw], lab: ['R/W'] }); segs.push({ bits: [0], lab: ['ACK'] });
      segs.push({ bits: toBin(addr & 0xff, 8).split('').map(Number), lab: [...Array(8).keys()].map(i => 'A' + (7 - i)) });
      segs.push({ bits: [0], lab: ['ACK'] });
    }
    const addrCycles = mode === 7 ? 9 : 18;
    if (n > 0) { segs.push({ bits: toBin(data, 8).split('').map(Number), lab: [...Array(8).keys()].map(i => 'D' + (7 - i)) }); segs.push({ bits: [0], lab: ['ACK'] }); }
    // half-unit resolution rows
    const scl = [1, 1, 1, 1], sda = [1, 1, 1, 0], sclL = ['', '', '', ''], sdaL = ['', 'idle', '', 'S'];
    for (const sg of segs) sg.bits.forEach((b, i) => { scl.push(0, 1); sda.push(b, b); sclL.push('', ''); sdaL.push('', sg.lab[i]); });
    if (n > 1) { scl.push(0, 0); sda.push('x', 'x'); sdaL.push('', '…'); sclL.push('', ''); }
    scl.push(0, 1, 1, 1); sda.push(0, 1, 1, 1); sdaL.push('', 'P', '', 'idle'); sclL.push('', '', '', '');
    onRender(() => wave($('#i-wave'), [
      { name: 'SCL', kind: 'clock', values: scl },
      { name: 'SDA', kind: 'clock', values: sda, labels: sdaL },
    ], { unit: 30 }));
    const cycles = addrCycles + 9 * n + (ss ? 2 : 0);
    $('#i-out').innerHTML = `
      <ol class="steps">
        <li>Address phase (sent once): ${mode === 7 ? '7 address + 1 R/W + 1 ACK = <b>9</b> cycles' : '(11110 A9 A8 + R/W + ACK) + (A7–A0 + ACK) = <b>18</b> cycles'}</li>
        <li>Each data byte: 8 data + 1 ACK = <b>9</b> cycles → ${n} × 9 = ${9 * n}</li>
        ${ss ? '<li>START + STOP: +2 cycles (assumed 1 each)</li>' : ''}
        <li>Total = <span class="v">${cycles} clock cycles</span>; at ${fmt(f)} Hz → <span class="v">${fmtSI(cycles / f, 's')}</span></li>
        <li>Effective payload rate = ${n * 8} bits / ${fmtSI(cycles / f, 's')} = <span class="v">${fmtSI(n ? n * 8 / (cycles / f) : 0, 'bit/s')}</span> (vs raw ${fmtSI(f, 'bit/s')})</li>
        <li>Address byte on the wire: <span class="v">${mode === 7 ? toBin(addr, 7) + ' ' + rw : '11110' + toBin(addr >> 8, 2) + ' ' + rw + ' / ' + toBin(addr & 0xff, 8)}</span> → first byte = 0x${((mode === 7 ? (addr << 1) : (0xF0 | ((addr >> 8) << 1))) | rw).toString(16).toUpperCase().padStart(2, '0')}</li>
      </ol>
      <div class="small muted">ACK = slave pulls SDA low (0). SDA must be stable while SCL is high. A change while SCL is high means START (falling) or STOP (rising).</div>`;
  }
  bind($('#lab-i2c'), i2c);

  // ---------- SPI single ----------
  function spi() {
    const mosi = parseInt($('#s-mosi').value, 16) & 0xff, miso = parseInt($('#s-miso').value, 16) & 0xff;
    const mode = +$('#s-mode').value, cpol = mode >> 1, cpha = mode & 1, msb = $('#s-order').value === 'msb';
    const bitsOf = v => { const b = toBin(v, 8).split('').map(Number); return msb ? b : b.reverse(); };
    const mo = bitsOf(mosi), mi = bitsOf(miso);
    const idle = cpol, act = 1 - cpol;
    const clk = [idle, idle], cs = [1, 1], dO = ['x', 'x'], dI = ['z', 'z'], lO = ['', ''], lI = ['', ''];
    for (let k = 0; k < 8; k++) {
      clk.push(...(cpha === 0 ? [idle, act] : [act, idle]));
      cs.push(0, 0); dO.push(mo[k], mo[k]); dI.push(mi[k], mi[k]);
      lO.push('', mo[k]); lI.push('', mi[k]);
    }
    clk.push(idle, idle); cs.push(1, 1); dO.push('x', 'x'); dI.push('z', 'z'); lO.push('', ''); lI.push('', '');
    const sampleEdge = (cpol === 0) === (cpha === 0) ? 'rising' : 'falling';
    const marks = [...Array(8).keys()].map(k => ({ t: 1 + k + 0.5, label: sampleEdge === 'rising' ? '↑' : '↓' }));
    onRender(() => wave($('#s-wave'), [
      { name: 'nCS', kind: 'clock', values: cs },
      { name: 'CLK', kind: 'clock', values: clk },
      { name: 'MOSI', kind: 'clock', values: dO, labels: lO },
      { name: 'MISO', kind: 'clock', values: dI, labels: lI },
    ], { unit: 40, marks }));
    $('#s-out').innerHTML = `Mode ${mode}: CPOL=${cpol} (clock idles <b>${cpol ? 'high' : 'low'}</b>), CPHA=${cpha} → data <b>sampled on the ${sampleEdge} edge</b> (marked ↑/↓), shifted on the ${sampleEdge === 'rising' ? 'falling' : 'rising'} edge.
      Both directions move at the same time (full-duplex): master sends <span class="v">0x${$('#s-mosi').value.toUpperCase()}</span> = ${mo.join('')} while receiving <span class="v">0x${$('#s-miso').value.toUpperCase()}</span> = ${mi.join('')} (${msb ? 'MSB' : 'LSB'} first). MISO is Hi-Z when CS is high.`;
  }
  bind($('#lab-spi'), spi);

  // ---------- SPI daisy chain ----------
  function daisy() {
    const bits = Math.max(1, Math.min(16, Math.floor(num('#d-bits'))));
    const frames = $('#d-frames').value.split(',').map(s => s.trim()).filter(Boolean).map(s => parseInt(s, 16) & ((1 << bits) - 1));
    const lsb = $('#d-order').value === 'lsb';
    const D = $('#d-delay').value === 'full' ? bits : 1;
    const extra = Math.max(0, Math.floor(num('#d-extra')));
    const sdi = [];
    const sdiLab = [];
    frames.forEach((fv, fi) => {
      let b = toBin(fv, bits).split('').map(Number);
      if (lsb) b = b.reverse();
      b.forEach((x, i) => { sdi.push(x); sdiLab.push(String(x)); });
    });
    const N = sdi.length + extra;
    while (sdi.length < N) { sdi.push(0); sdiLab.push(''); }
    const sdo = [], sdoLab = [];
    for (let c = 0; c < N; c++) { const src = c - D; const v = src >= 0 && src < frames.length * bits ? sdi[src] : 0; sdo.push(v); sdoLab.push(src >= 0 && src < frames.length * bits ? String(v) : ''); }
    const clk = []; for (let c = 0; c < N; c++) clk.push(0, 1);
    const marks = [];
    frames.forEach((fv, fi) => {
      marks.push({ t: fi * bits, label: `SDI 0x${fv.toString(16).toUpperCase()}` });
      marks.push({ t: fi * bits + D, label: `SDO 0x${fv.toString(16).toUpperCase()}`, color: CIOT.cssVar('--c2') });
    });
    const edgeNums = [...Array(N).keys()].map(c => String(c + 1));
    onRender(() => wave($('#d-wave'), [
      { name: 'CLK', kind: 'clock', values: clk, labels: clk.map((_, i) => i % 2 ? edgeNums[(i - 1) / 2] : '') },
      { name: 'SDI1', values: sdi, labels: sdiLab },
      { name: 'SDO1', values: sdo, labels: sdoLab },
    ], { unit: 34, marks }));
    const rows = frames.map((fv, fi) => {
      const first = fi * bits + D + 1, last = first + bits - 1;
      return `<li>0x${fv.toString(16).toUpperCase()}: SDI1 bits on rising edges ${fi * bits + 1}–${fi * bits + bits}; driven on SDO1 from falling edge ${fi * bits + D}; slave 2 samples it on rising edges <b>${first}–${last}</b>${last > N ? ' <span class="bad-text">(needs more clocks than shown)</span>' : ''}</li>`;
    }).join('');
    $('#d-out').innerHTML = `<p>Clock: mode 0 (idle low, sample ↑, shift ↓). Edge numbers count rising edges. Data lines idle low. Slave 1 delay = <b>${D} clock${D > 1 ? 's' : ''}</b> (${D === bits ? 'receives the whole frame, then shifts it out on the next falling edge' : 'standard 1-bit pass-through'}).</p><ul>${rows}</ul>
      <p class="small muted">Wiring: master MOSI → SDI1, SDO1 → SDI2, SDO2 → master MISO. One shared CS. Data ripples through the chain, so to load n slaves you clock n frames.</p>`;
  }
  bind($('#lab-daisy'), daisy);

  // ---------- CAN arbitration ----------
  function can() {
    const len = Math.max(1, Math.min(29, Math.floor(num('#c-len'))));
    const ids = $('#c-ids').value.split(',').map(s => s.trim()).filter(Boolean).map(s => {
      const v = /^0x/i.test(s) ? parseInt(s, 16) : parseInt(s, 2);
      return { raw: s, v: v & ((1 << len) - 1), bits: toBin(v & ((1 << len) - 1), len) };
    });
    if (!ids.length) { $('#c-out').textContent = 'Enter at least one ID.'; return; }
    let alive = ids.map(() => true);
    const lostAt = ids.map(() => -1);
    const bus = [];
    for (let k = 0; k < len; k++) {
      const active = ids.filter((_, i) => alive[i]);
      const b = active.every(x => x.bits[k] === '1') ? '1' : '0';
      bus.push(b);
      ids.forEach((x, i) => { if (alive[i] && x.bits[k] === '1' && b === '0') { alive[i] = false; lostAt[i] = k; } });
    }
    const winner = ids.findIndex((_, i) => alive[i]);
    const table = h('div');
    ids.forEach((x, i) => {
      const row = h('div', { class: 'bits' }, h('span', { style: 'display:inline-block;width:70px' }, `ID${i + 1}`));
      x.bits.split('').forEach((b, k) => {
        let cls = 'bit-cell';
        if (lostAt[i] === k) cls += ' lost';
        else if (lostAt[i] >= 0 && k > lostAt[i]) cls += '';
        else if (i === winner) cls += ' win';
        const cell = h('span', { class: cls, style: lostAt[i] >= 0 && k > lostAt[i] ? 'opacity:.35' : '' }, b);
        row.append(cell);
      });
      row.append(h('span', { class: 'small muted', style: 'margin-left:8px' }, lostAt[i] >= 0 ? `lost at bit ${lostAt[i] + 1} (sent 1, bus 0) → listens` : i === winner ? 'WINS arbitration' : ''));
      table.append(row);
    });
    const busRow = h('div', { class: 'bits' }, h('span', { style: 'display:inline-block;width:70px;font-weight:700' }, 'Bus'));
    bus.forEach(b => busRow.append(h('span', { class: 'bit-cell hl' }, b)));
    table.append(busRow);
    const order = ids.map((x, i) => ({ ...x, i })).sort((a, b) => a.v - b.v).map(x => `ID${x.i + 1} (0x${x.v.toString(16).toUpperCase()})`).join(' → ');
    const out = $('#c-out'); out.innerHTML = '';
    out.append(table, h('p', { class: 'small' }, 'Wired-AND: any node sending dominant 0 forces the bus to 0. A node that sends recessive 1 but reads 0 knows it lost and stops transmitting. No message is destroyed. ', h('b', null, 'Transmission order across rounds: '), order));
  }
  bind($('#lab-can'), can);

  // ---------- PWM ----------
  function pwm() {
    const vin = num('#p-vin'), duty = num('#p-duty') / 100, f = num('#p-f'), target = num('#p-target');
    const per = 20, on = Math.round(duty * per), vals = [];
    for (let p = 0; p < 4; p++) for (let k = 0; k < per; k++) vals.push(k < on ? 1 : 0);
    onRender(() => wave($('#p-wave'), [{ name: 'PWM', values: vals }], { unit: 7, nameW: 50 }));
    const T = 1 / f;
    const need = target / vin;
    $('#p-out').innerHTML = `Duty = ${fmt(duty * 100, 1)}% → V<sub>out</sub> = ${vin} × ${fmt(duty, 3)} = <span class="v">${fmt(vin * duty, 3)} V</span>. Period T = ${fmtSI(T, 's')}, on-time = ${fmtSI(duty * T, 's')}.<br>
      For a target of ${target} V you need duty = ${target}/${vin} = <span class="v">${fmt(need * 100, 1)}%</span>${need > 1 ? ' <span class="bad-text">(impossible, target > V<sub>in</sub>)</span>' : ''}.`;
  }
  bind($('#lab-pwm'), pwm);
})();
