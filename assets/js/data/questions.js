/* Question bank. Each entry: { id, topic, kind, title, hw?, extra?, gen(R) }.
   kind: 'num' → { q, ans, tol?(relative, default 0.02), abs?, unit?, sol }
         'text' → { q, ans (string; compare ignores spaces/case), alt?:[], sol }
         'mcq'  → { q, choices:[...], correct: index, sol }   (engine shuffles)
         'open' → { q, sol }  (self-marked)                                        */
(function () {
  const f = (x, d = 3) => CIOT.fmt(x, d);
  const bin = (n, b) => (n >>> 0).toString(2).padStart(b, '0').slice(-b);
  const hx = b => b.toString(16).toUpperCase().padStart(2, '0');
  const C = 3e8;
  const Q = [];
  const add = (id, topic, kind, title, gen, o = {}) => Q.push(Object.assign({ id, topic, kind, title, gen }, o));

  // ================= EMBEDDED =================
  add('uart-frame', 'embedded', 'text', 'UART frame for a character', R => {
    const ch = R.pick('abcdefghijklmnopqrstuvwxyz0123456789'.split('')), code = ch.charCodeAt(0);
    const par = R.pick(['even', 'odd']);
    const lsb = bin(code, 7).split('').reverse().join('');
    const ones = lsb.split('').filter(b => b === '1').length;
    const p = par === 'even' ? ones % 2 : 1 - ones % 2;
    const frame = '0' + lsb + p + '1';
    return { q: `UART, 7 data bits, <b>${par}</b> parity, 1 stop bit, LSB first. Write the bit sequence on the line (start → stop) for the character <code>'${ch}'</code>.`,
      ans: frame, sol: `'${ch}' = ${code} = ${bin(code, 7)}₂ (7 bits). LSB first → ${lsb}. It contains ${ones} ones, so the ${par} parity bit = ${p}. Frame = start 0 · ${lsb} · P ${p} · stop 1 → <b>${frame}</b>. The line idles high before and after.` };
  }, { hw: 1 });
  add('i2c-time', 'embedded', 'num', 'I²C transfer time', R => {
    const n = R.ri(2, 20), fk = R.pick([100, 400]);
    const cyc = 9 + 9 * n, t = cyc / (fk * 1e3) * 1e3;
    return { q: `An I²C master writes <b>${n}</b> data bytes to one slave at <b>${fk} kHz</b>. The 7-bit address + R/W is sent once, each byte (address or data) is followed by an ACK, and each bit takes one clock cycle. Ignore START/STOP. How long does the transfer take?`, ans: t, unit: 'ms',
      sol: `Address phase: 7 + 1 (R/W) + 1 (ACK) = 9 cycles. Each data byte: 8 + 1 ACK = 9 cycles. Total = 9 + ${n}×9 = ${cyc} cycles. Time = ${cyc} / ${fk} kHz = <b>${f(t, 4)} ms</b>.` };
  }, { hw: 1 });
  add('uart-throughput', 'embedded', 'num', 'UART transfer time', R => {
    const baud = R.pick([9600, 19200, 57600, 115200]), n = R.pick([100, 256, 1000, 1500]);
    const bits = 10 * n, t = bits / baud * 1e3;
    return { q: `How long does it take to send <b>${n}</b> bytes over UART at <b>${baud}</b> baud with 8 data bits, no parity, 1 stop bit (8N1), back to back?`, ans: t, unit: 'ms',
      sol: `Each frame = 1 start + 8 data + 1 stop = 10 bits. ${n} × 10 = ${bits} bits. ${bits} / ${baud} = <b>${f(t, 4)} ms</b>. Effective data rate = 80% of the baud rate.` };
  });
  add('can-arb', 'embedded', 'mcq', 'CAN bus arbitration', R => {
    const ids = new Set(); while (ids.size < 3) ids.add(R.ri(0, 255));
    const a = [...ids], win = Math.min(...a);
    return { q: `Three nodes start sending 8-bit IDs at the same time: ${a.map((x, i) => `ID${i + 1} = <code>${bin(x, 8)}</code>`).join(', ')}. Which message wins arbitration?`,
      choices: a.map((x, i) => `ID${i + 1} (${bin(x, 8)})`), correct: a.indexOf(win),
      sol: `The bus is wired-AND: a dominant 0 overrides 1. Bit by bit, a node that sends 1 but reads back 0 drops out and listens. The lowest ID (most leading 0s) wins: <b>${bin(win, 8)}</b> (= ${win}). After arbitration the bus carries the winner's ID, ${bin(win, 8)}. The losers retry in the next round.` };
  }, { hw: 1 });
  add('pwm', 'embedded', 'num', 'PWM average voltage', R => {
    const vin = R.pick([3.3, 5, 12]), on = R.ri(1, 19) * 50, T = 1000;
    const v = vin * on / T;
    return { q: `A PWM signal switches between 0 V and ${vin} V with period ${T} µs and on-time ${on} µs. What is the average output voltage?`, ans: v, unit: 'V', sol: `Duty = ${on}/${T} = ${f(on / T * 100)}%. V_out = V_in × duty = ${vin} × ${f(on / T)} = <b>${f(v)} V</b>.` };
  });
  add('spi-mode', 'embedded', 'mcq', 'SPI modes', R => {
    const m = R.ri(0, 3), cpol = m >> 1, cpha = m & 1;
    const desc = ['Clock idles low, sample on rising edge, shift on falling', 'Clock idles low, sample on falling edge, shift on rising', 'Clock idles high, sample on falling edge, shift on rising', 'Clock idles high, sample on rising edge, shift on falling'];
    return { q: `SPI mode ${m} (CPOL = ${cpol}, CPHA = ${cpha}) means…`, choices: desc, correct: m, sol: `CPOL sets the idle level (0 = low, 1 = high). CPHA = 0 samples on the first (leading) edge, CPHA = 1 on the second (trailing) edge. Mode ${m}: <b>${desc[m]}</b>.` };
  });
  add('daisy-open', 'embedded', 'open', 'SPI daisy chain timing (HW1 Q3)', () => ({
    q: 'Master → Slave 1 → Slave 2 in a daisy chain, 4-bit shift registers. The master sends 0xA then 0x5 (LSB first, mode 0, one bit per clock). Slave 1 stores a full frame before shifting it out on SDO1 at the first falling edge after the 4th bit. (a) Draw SDI1. (b) Draw SDO1. (c) On which rising edges does Slave 2 sample 0xA and 0x5?',
    sol: 'SDI1: 0xA LSB first = 0 1 0 1 on edges 1–4, then 0x5 = 1 0 1 0 on edges 5–8. SDO1: idle low until falling edge 4, then drives 0xA (0 1 0 1), sampled by Slave 2 on rising edges <b>5–8</b>, then 0x5 on edges <b>9–12</b> (4 extra clocks with SDI1 held low). Try it in the Embedded page daisy-chain lab.' }), { hw: 1 });
  add('mcu-mcq', 'embedded', 'mcq', 'MCU vs MPU', R => R.pick([
    { q: 'Which is characteristic of an MCU rather than an MPU?', choices: ['Processor, memory and I/O on a single chip, optimised for latency', 'Needs external memory and runs a full OS', 'Heterogeneous big.LITTLE multi-core design for laptops', 'Optimised for throughput with large on-chip caches'], correct: 0, sol: 'MCUs are application-specific single-chip systems (processor + memory + I/O), low power and low latency, often bare-metal or RTOS.' },
    { q: 'The ESP32 Xtensa LX6 uses…', choices: ['RISC ISA, Harvard architecture', 'CISC ISA, von Neumann architecture', 'RISC ISA, von Neumann architecture', 'CISC ISA, Harvard architecture'], correct: 0, sol: 'Xtensa LX6: RISC, Harvard (separate instruction and data buses), 240 MHz, 4 GB address space.' },
    { q: 'Which memory needs periodic refresh?', choices: ['DRAM', 'SRAM', 'Flash', 'eFuse'], correct: 0, sol: 'DRAM stores bits on leaky capacitors, so it needs refresh (that\'s the "dynamic"). PSRAM is DRAM with built-in self-refresh.' },
    { q: 'Which serial interface selects slaves using addresses on a shared 2-wire bus?', choices: ['I²C', 'SPI', 'UART', 'PWM'], correct: 0, sol: 'I²C uses SDA + SCL with 7/10-bit addresses. SPI uses a chip-select line per slave. UART is point-to-point.' },
  ]));

  // ================= SENSORS =================
  add('gyro-bias', 'sensors', 'num', 'Gyro integration with bias', R => {
    const T = R.pick([5, 8, 10, 12, 20]), b = R.pick([2, 5, 10, -5]), t = R.pick([5, 10, 20]);
    const w = 360 / T, est = (w + b) * t;
    return { q: `A device rotates once every <b>${T} s</b>. The gyro has a constant bias of <b>${b > 0 ? '+' : ''}${b} °/s</b> (no noise). Integrating from 0, what angle is estimated after <b>${t} s</b>?`, ans: est, unit: '°',
      sol: `True rate ω = 360/${T} = ${f(w)} °/s. Reported rate = ${f(w)} + ${b} = ${f(w + b)} °/s (that's the slope of the estimated angle line). Angle = ${f(w + b)} × ${t} = <b>${f(est)}°</b> (true ${f(w * t)}°, drift error ${f(b * t)}°).` };
  }, { hw: 1 });
  add('avg-noise', 'sensors', 'num', 'Averaging reduces noise', R => {
    const s = R.pick([0.4, 0.8, 1.2, 2]), N = R.pick([4, 16, 25, 64, 100]);
    return { q: `A sensor has zero-mean Gaussian noise with σ = ${s}. What is the standard deviation of the average of <b>${N}</b> independent readings?`, ans: s / Math.sqrt(N), sol: `σ/√N = ${s}/√${N} = ${s}/${f(Math.sqrt(N))} = <b>${f(s / Math.sqrt(N), 4)}</b>. Averaging doesn't remove bias.` };
  });
  add('comp-step', 'sensors', 'num', 'Complementary filter step', R => {
    const al = R.pick([0.9, 0.95, 0.98]), p = R.ri(10, 40), w = R.ri(-30, 30), dt = R.pick([0.01, 0.02, 0.1]), a = p + R.ri(-6, 6);
    const v = al * (p + w * dt) + (1 - al) * a;
    return { q: `Complementary filter with α = ${al}. Previous angle ${p}°, gyro ${w} °/s, Δt = ${dt} s, accelerometer angle ${a}°. New angle estimate?`, ans: v, unit: '°', tol: 0.002,
      sol: `θ = α(θ_prev + ω·Δt) + (1−α)·θ_acc = ${al}×(${p} + ${f(w * dt)}) + ${f(1 - al)}×${a} = ${f(al * (p + w * dt), 4)} + ${f((1 - al) * a, 4)} = <b>${f(v, 4)}°</b>` };
  });
  add('acc-angle', 'sensors', 'num', 'Tilt from accelerometer', R => {
    const th = R.ri(5, 80), ax = 9.81 * Math.sin(th * Math.PI / 180), ay = 9.81 * Math.cos(th * Math.PI / 180);
    return { q: `At rest in Flatland, a 2-axis accelerometer reads a_x = ${f(ax, 2)} m/s², a_y = ${f(ay, 2)} m/s². What tilt angle θ = atan2(a_x, a_y) does it give?`, ans: Math.atan2(+f(ax, 2), +f(ay, 2)) * 180 / Math.PI, unit: '°', tol: 0.01,
      sol: `θ = atan2(${f(ax, 2)}, ${f(ay, 2)}) = <b>${f(th, 1)}°</b>. Gravity alone sets the reading (no external force). No drift, but noisy.` };
  });
  add('sensor-mcq', 'sensors', 'mcq', 'Sensor concepts', R => R.pick([
    { q: 'Repeated readings cluster tightly, but their mean is 2 units off the true value. The sensor is…', choices: ['precise but not accurate', 'accurate but not precise', 'both precise and accurate', 'neither'], correct: 0, sol: 'Precision = spread, accuracy = closeness of the average to the truth.' },
    { q: 'The output depends on whether the input is rising or falling. This is…', choices: ['hysteresis', 'drift', 'saturation', 'non-linearity'], correct: 0, sol: 'Hysteresis: the path differs by direction. Drift: changes over time. Saturation: output clips at full scale.' },
    { q: 'In the complementary filter, the gyro path is effectively…', choices: ['high-pass filtered (removes drift)', 'low-pass filtered (removes noise)', 'band-stop filtered', 'not filtered'], correct: 0, sol: 'Gyro: good short-term, drifts long-term → high-pass. Accel: noisy short-term, no drift → low-pass.' },
    { q: 'A gyroscope measures…', choices: ['angular velocity via the Coriolis effect', 'linear acceleration via proof-mass displacement', 'magnetic field via the Hall effect', 'absolute orientation directly'], correct: 0, sol: 'MEMS gyros sense the Coriolis force on a vibrating mass. Integrate to get the angle.' },
  ]));

  // ================= FRAMEWORK =================
  add('lens-mcq', 'framework', 'mcq', 'IoT Lens layers & pillars', R => R.pick([
    { q: 'Which IoT Lens layer handles device identity, certificates and registration?', choices: ['Provisioning', 'Communication', 'Ingestion', 'Edge'], correct: 0, sol: 'Layer 3 Provisioning: unique identity, credentials, bootstrapping.' },
    { q: 'Which layer comes directly after Communication in the IoT Lens?', choices: ['Ingestion', 'Analytics', 'Provisioning', 'Application'], correct: 0, sol: 'Design & Manufacturing → Edge → Provisioning → Communication → <b>Ingestion</b> → Analytics → Application.' },
    { q: '"Implement OTA updates" best fits which pillar?', choices: ['Operational excellence', 'Cost optimisation', 'Performance efficiency', 'Reliability'], correct: 0, sol: 'OTA, bootstrapping and documenting communication patterns are operational-excellence practices.' },
    { q: 'An API gateway doing JWT validation and rate limiting is an example of…', choices: ['offloading', 'routing', 'aggregation', 'provisioning'], correct: 0, sol: 'Offloading moves cross-cutting concerns (auth, TLS, rate limits, caching) from services to the gateway.' },
    { q: 'One client call to the gateway fans out to three services and returns a combined reply. This is…', choices: ['aggregation', 'routing', 'offloading', 'ingestion'], correct: 0, sol: 'Aggregation reduces client round trips.' },
  ]));
  add('serverless-open', 'framework', 'open', 'Serverless trade-offs', () => ({ q: 'Give two advantages and two drawbacks of serverless functions for processing IoT telemetry.', sol: 'Pros: no servers to manage, scales automatically (incl. to zero), pay per invocation, which suits bursty traffic. Cons: cold-start latency, execution time limits, stateless (needs an external DB), vendor lock-in, costly under high steady load. (Some of these points are Extra.)' }));

  // ================= PROTOCOLS =================
  const mqttMatch = (flt, topic) => {
    const fp = flt.split('/'), tp = topic.split('/');
    for (let i = 0; i < fp.length; i++) { if (fp[i] === '#') return true; if (i >= tp.length) return false; if (fp[i] !== '+' && fp[i] !== tp[i]) return false; }
    return fp.length === tp.length;
  };
  add('mqtt-wild', 'protocols', 'mcq', 'MQTT topic wildcards', R => {
    const topics = ['home/livingroom/temperature', 'home/kitchen/temperature', 'home/livingroom/humidity', 'home/livingroom/lamp/state', 'sutd/team3/mood', 'office/floor2/room5/co2'];
    const filters = ['home/+/temperature', 'home/#', 'home/livingroom/+', 'sutd/+/mood', '+/+/temperature', 'home/+', '#', 'office/+/+/co2', 'home/livingroom/#'];
    const fl = R.pick(filters);
    const m = topics.filter(t => mqttMatch(fl, t));
    const pick = R.pick(topics);
    const yes = mqttMatch(fl, pick);
    return { q: `Does the subscription <code>${fl}</code> receive a message published to <code>${pick}</code>?`, choices: ['Yes', 'No'], correct: yes ? 0 : 1, noShuffle: true,
      sol: `+ matches exactly one level, # matches all remaining levels. <code>${fl}</code> matches: ${m.map(t => `<code>${t}</code>`).join(', ') || 'none of the listed topics'}. So <b>${yes ? 'yes' : 'no'}</b>.` };
  });
  add('mqtt-qos', 'protocols', 'mcq', 'MQTT QoS handshake', R => {
    const q = R.ri(0, 2);
    const opts = ['PUBLISH only', 'PUBLISH → PUBACK', 'PUBLISH → PUBREC → PUBREL → PUBCOMP', 'PUBLISH → PUBACK → PUBCOMP'];
    return { q: `Which packet exchange delivers a QoS ${q} message from a publisher to the broker?`, choices: opts, correct: q,
      sol: `QoS 0 at most once: ${opts[0]}. QoS 1 at least once: ${opts[1]} (duplicates possible, DUP flag on resend). QoS 2 exactly once: ${opts[2]}.` };
  });
  add('mqtt-varint', 'protocols', 'text', 'MQTT remaining-length encoding', R => {
    const n = R.pick([R.ri(0, 127), R.ri(128, 1000), R.ri(1000, 16383), R.ri(16384, 40000)]);
    const out = []; let x = n; do { let b = x % 128; x = Math.floor(x / 128); if (x > 0) b |= 128; out.push(b); } while (x > 0);
    return { q: `Encode an MQTT <i>remaining length</i> of <b>${n}</b> as hex bytes (variable-length integer, 7 bits per byte, MSB = continuation).`, ans: out.map(hx).join(' '),
      sol: `Repeatedly take n mod 128 and set bit 7 if more bytes follow: ${n} → ${out.map(b => `${hx(b)} (${b & 127}${b & 128 ? ' + continue' : ''})`).join(', ')} → <b>${out.map(hx).join(' ')}</b>. Value = Σ (b & 0x7F)·128^i.` };
  }, { extra: 1 });
  add('coap-code', 'protocols', 'text', 'CoAP code byte', R => {
    const codes = [[0, 1, 'GET'], [0, 2, 'POST'], [0, 3, 'PUT'], [0, 4, 'DELETE'], [2, 1, 'Created'], [2, 4, 'Changed'], [2, 5, 'Content'], [4, 4, 'Not Found'], [4, 0, 'Bad Request'], [5, 0, 'Internal Server Error']];
    const [c, d, name] = R.pick(codes), byte = (c << 5) | d;
    return { q: `CoAP code <b>${c}.${String(d).padStart(2, '0')}</b> (${name}). What is the code byte in hex?`, ans: hx(byte), alt: ['0x' + hx(byte)],
      sol: `Code = 3-bit class | 5-bit detail: ${bin(c, 3)} ${bin(d, 5)} = 0x<b>${hx(byte)}</b>.` };
  });
  add('coap-hdr', 'protocols', 'mcq', 'CoAP first header byte', R => {
    const t = R.ri(0, 3), tkl = R.ri(0, 8), b = (1 << 6) | (t << 4) | tkl;
    const types = ['CON (confirmable)', 'NON (non-confirmable)', 'ACK', 'RST (reset)'];
    return { q: `A CoAP message begins with byte <code>0x${hx(b)}</code> (Ver 2 bits | Type 2 bits | TKL 4 bits). What is the message type?`, choices: types, correct: t, noShuffle: true,
      sol: `0x${hx(b)} = ${bin(b, 8)} → Ver ${bin(1, 2)} = 1, Type ${bin(t, 2)} = ${t} → <b>${types[t]}</b>, TKL = ${tkl} (token length ${tkl} bytes).` };
  });
  add('proto-mcq', 'protocols', 'mcq', 'MQTT / CoAP concepts', R => R.pick([
    { q: 'A thermostat must let new subscribers see the current temperature immediately. Use…', choices: ['the retain flag on its publications', 'QoS 2', 'a Last Will message', 'a # wildcard'], correct: 0, sol: 'The broker keeps the last retained message per topic and delivers it on subscribe.' },
    { q: 'When is a Last Will message published?', choices: ['When the client disconnects ungracefully (no DISCONNECT)', 'On every DISCONNECT', 'When the client subscribes', 'When the retain flag is cleared'], correct: 0, sol: 'LWT is registered at CONNECT and sent by the broker if the connection drops without a clean DISCONNECT.' },
    { q: 'In CoAP, what matches a request to a separate (later) response?', choices: ['Token', 'Message ID', 'Option delta', 'Version'], correct: 0, sol: 'Message ID pairs CON with ACK (message layer). Token pairs request with response (request layer).' },
    { q: 'CoAP runs over…', choices: ['UDP', 'TCP', 'HTTP', 'MQTT'], correct: 0, sol: 'CoAP is RESTful over UDP with a compact 4-byte header. Reliability comes from CON/ACK.' },
    { q: 'Which protocol uses a broker?', choices: ['MQTT', 'CoAP', 'HTTP', 'UART'], correct: 0, sol: 'MQTT is publish/subscribe through a broker. CoAP and HTTP are client/server request/response.' },
    { q: 'Publishing an empty payload with retain = 1 to a topic…', choices: ['clears the retained message for that topic', 'is rejected by the broker', 'disconnects the client', 'sends the Last Will'], correct: 0, sol: 'A zero-length retained message deletes the stored retained message.' },
  ]));
  add('qos2-open', 'protocols', 'open', 'QoS 2 four-way handshake', () => ({ q: 'Explain why QoS 2 needs four packets, and what happens if the PUBREC is lost.', sol: 'PUBLISH → PUBREC: the receiver has stored it (ownership transferred, receiver remembers the packet ID). PUBREL: the sender releases it, telling the receiver it may forget the ID after delivery. PUBCOMP: done. If PUBREC is lost, the sender re-sends PUBLISH with DUP = 1, and the receiver recognises the stored packet ID, so it doesn\'t deliver twice. That is what makes it exactly once.' }));

  // ================= CONTAINERS =================
  add('mem-oom', 'containers', 'mcq', 'Memory limit & OOM', R => {
    const m = R.pick([100, 200, 256, 512]), sw = m + R.pick([0, 100, 200]), use = R.pick([m - 20, m + 50, sw - 10, sw + 10]);
    const ok = use < sw;
    return { q: `<code>docker run -m ${m}M --memory-swap ${sw}M stress --vm 1 --vm-bytes ${use}M</code>. What happens?`, choices: ['Runs (may use swap)', 'OOM-killed'], correct: ok ? 0 : 1, noShuffle: true,
      sol: `--memory-swap is memory + swap = ${sw} MB total (${sw - m} MB swap). ${use} MB ${ok ? `&lt; ${sw} MB, so it <b>runs</b>${use > m ? ' using swap' : ''}` : `&gt; ${sw} MB, so the kernel <b>OOM-kills</b> it`}.` };
  });
  add('cpu-shares', 'containers', 'num', 'CPU shares', R => {
    const s = [R.pick([512, 1024, 2048]), R.pick([512, 1024]), R.pick([256, 512, 1024])];
    const k = R.ri(2, 3), arr = s.slice(0, k), tot = arr.reduce((a, b) => a + b, 0);
    return { q: `${k} CPU-bound containers run on one core with --cpu-shares ${arr.join(', ')}. What percentage of the CPU does the first container get?`, ans: 100 * arr[0] / tot, unit: '%',
      sol: `Shares are relative weights under contention: ${arr[0]} / (${arr.join(' + ')}) = ${arr[0]}/${tot} = <b>${f(100 * arr[0] / tot, 2)}%</b>. If the others were idle, it could use 100%.` };
  });
  add('build-cache', 'containers', 'num', 'Build cache invalidation', R => {
    const steps = ['FROM python:3.12-slim', 'WORKDIR /app', 'COPY requirements.txt .', 'RUN pip install -r requirements.txt', 'COPY . .', 'CMD ["python", "app.py"]'];
    const k = R.ri(2, 5);
    const what = { 2: 'the WORKDIR path', 3: 'requirements.txt', 4: 'the pip command', 5: 'app.py (source code)' }[k] || 'step ' + k;
    return { q: `Dockerfile:<pre>${steps.map((s, i) => `${i + 1}  ${s}`).join('\n')}</pre>You change <b>${what}</b> and rebuild. How many instructions (steps 2–6) are re-executed rather than cached?`, ans: 6 - k + 1, tol: 0, abs: 0.01,
      sol: `The cache is used up to step ${k - 1}. Step ${k} changes, and every later step is rebuilt: steps ${k}–6 = <b>${6 - k + 1}</b>. That's why dependencies are installed before COPY . .` };
  });
  add('cont-mcq', 'containers', 'mcq', 'Container concepts', R => R.pick([
    { q: 'Which Linux feature limits how much memory a container can use?', choices: ['cgroups', 'PID namespace', 'NET namespace', 'UnionFS'], correct: 0, sol: 'cgroups limit how much (CPU, memory, I/O). Namespaces limit what a process can see.' },
    { q: 'Which gives a container its own process tree where its main process is PID 1?', choices: ['PID namespace', 'cgroups', 'Copy-on-write', 'MNT namespace'], correct: 0, sol: 'The PID namespace isolates process IDs.' },
    { q: 'A container modifies /etc/hosts, which exists in an image layer. What happens?', choices: ['The file is copied up into the container\'s writable layer, then modified', 'The image layer is modified', 'The write fails (read-only)', 'A new image is created'], correct: 0, sol: 'Copy-on-write: image layers are read-only and shared.' },
    { q: 'You want a shell inside a running container without affecting its main process. Use…', choices: ['docker exec -it <c> bash', 'docker attach <c>', 'docker run -it <image> bash', 'docker commit <c>'], correct: 0, sol: 'exec starts a new process. attach connects to PID 1 (Ctrl-C may stop it). run creates a new container.' },
    { q: 'Containers vs VMs: containers…', choices: ['share the host kernel', 'each run their own kernel', 'need a hypervisor', 'boot a full guest OS'], correct: 0, sol: 'Containers package user space only and rely on the host kernel.' },
  ]));
  add('cgroup-open', 'containers', 'open', 'cgroups vs namespaces', () => ({ q: 'Explain the difference between cgroups and namespaces with two examples each.', sol: 'Namespaces isolate what a process can <b>see</b>: PID (own process tree), NET (own interfaces/IPs), MNT (own filesystem view), UTS (hostname), IPC, USER. cgroups limit how much it can <b>use</b>: memory (-m, OOM), CPU (shares, quota), block I/O weight/bps.' }));

  // ================= KUBERNETES =================
  add('k8s-rolling', 'kubernetes', 'num', 'Rolling update bounds', R => {
    const n = R.pick([4, 5, 8, 10, 12]), s = R.pick([25, 30, 50]), u = R.pick([0, 25, 30]);
    const surge = Math.ceil(n * s / 100), unav = Math.floor(n * u / 100);
    const askMax = R.ri(0, 1);
    return { q: `Deployment with <b>${n}</b> replicas, RollingUpdate maxSurge = ${s}%, maxUnavailable = ${u}%. ${askMax ? 'What is the maximum total number of pods during the rollout?' : 'What is the minimum number of available pods during the rollout?'}`,
      ans: askMax ? n + surge : n - unav, tol: 0, abs: 0.01,
      sol: `maxSurge rounds <b>up</b>: ⌈${n}×${s}%⌉ = ${surge}. maxUnavailable rounds <b>down</b>: ⌊${n}×${u}%⌋ = ${unav}. Max pods = ${n} + ${surge} = ${n + surge}. Min available = ${n} − ${unav} = ${n - unav}.` };
  });
  add('k8s-quota', 'kubernetes', 'num', 'ResourceQuota fit', R => {
    const q = R.pick([2000, 4000, 8000]), used = R.pick([500, 1000, 1500]), req = R.pick([200, 250, 300, 500]);
    const fit = Math.floor((q - used) / req);
    return { q: `Namespace quota requests.cpu = ${q}m. Existing pods request ${used}m in total. A new Deployment's pods each request ${req}m. How many of its pods can be created?`, ans: fit, tol: 0, abs: 0.01,
      sol: `Remaining = ${q} − ${used} = ${q - used}m. ⌊${q - used}/${req}⌋ = <b>${fit}</b> pods. Further pods are rejected at admission (the ReplicaSet reports a quota-exceeded error).` };
  });
  add('k8s-mcq', 'kubernetes', 'mcq', 'Kubernetes concepts', R => R.pick([
    { q: 'Which component stores the cluster state?', choices: ['etcd', 'kube-scheduler', 'kubelet', 'kube-proxy'], correct: 0, sol: 'etcd is the consistent key-value store. Everything else reads and writes through the API server.' },
    { q: 'Which component decides which node a new pod runs on?', choices: ['kube-scheduler', 'kube-controller-manager', 'kubelet', 'etcd'], correct: 0, sol: 'The scheduler filters and scores nodes. The kubelet on the chosen node then starts the containers.' },
    { q: 'Expose a Deployment on a fixed port on every node\'s IP:', choices: ['NodePort', 'ClusterIP', 'Headless', 'ExternalName'], correct: 0, sol: 'NodePort opens 30000–32767 on every node. ClusterIP is internal only.' },
    { q: 'A pod stays Pending, and the events say "0/3 nodes are available: node(s) didn\'t match node selector". Fix by…', choices: ['labelling a node to match or fixing the nodeSelector', 'increasing replicas', 'changing the image tag', 'deleting the Service'], correct: 0, sol: 'The scheduler found no node whose labels satisfy nodeSelector.' },
    { q: 'Which strategy runs two full environments and switches all traffic at once?', choices: ['Blue-green', 'Canary', 'Rolling update', 'Recreate'], correct: 0, sol: 'Blue-green switches the Service selector from blue to green. Instant rollback by switching back.' },
    { q: 'Which strategy causes downtime?', choices: ['Recreate', 'RollingUpdate', 'Blue-green', 'Canary'], correct: 0, sol: 'Recreate terminates all old pods before creating new ones.' },
    { q: 'A Secret value in YAML is…', choices: ['base64-encoded, not encrypted by default', 'AES-encrypted by default', 'hashed', 'stored only in memory'], correct: 0, sol: 'base64 is encoding. Enable encryption at rest and RBAC to protect Secrets.' },
    { q: 'A PVC with access mode RWO can be mounted read-write by…', choices: ['a single node', 'many nodes', 'no nodes', 'only one container'], correct: 0, sol: 'ReadWriteOnce = one node (possibly several pods on that node). RWOP = one pod.' },
    { q: 'Container restarts repeatedly with status CrashLoopBackOff. First check…', choices: ['kubectl logs <pod> --previous', 'kubectl get nodes', 'the Service type', 'etcd backups'], correct: 0, sol: 'The app is exiting, so read the previous container\'s logs and kubectl describe.' },
  ]));
  add('k8s-open', 'kubernetes', 'open', 'Declarative reconciliation', () => ({ q: 'You delete one pod of a 3-replica Deployment. Describe what happens and which components are involved.', sol: 'The ReplicaSet controller (in kube-controller-manager) sees 2 ≠ 3 via the API server watch → creates a new Pod object → kube-scheduler assigns a node → that node\'s kubelet pulls the image and starts the container via the runtime → kube-proxy updates the Service endpoints. That is declarative reconciliation of the desired state.' }));

  // ================= LOCALISATION =================
  add('rssi-d', 'localisation', 'num', 'RSSI → distance', R => {
    const P0 = R.pick([-40, -45, -50]), n = R.pick([2, 2.5, 3]), d = R.pick([2, 4, 5, 8, 10]);
    const rssi = +(P0 - 10 * n * Math.log10(d)).toFixed(1), est = Math.pow(10, (P0 - rssi) / (10 * n));
    return { q: `Path-loss model RSSI(d) = P₀ − 10n·log₁₀(d/1 m) with P₀ = ${P0} dBm, n = ${n}. A beacon is received at <b>${rssi} dBm</b>. Estimated distance?`, ans: est, unit: 'm',
      sol: `d = 10^((P₀ − RSSI)/(10n)) = 10^((${P0} − (${rssi}))/${10 * n}) = 10^${f((P0 - rssi) / (10 * n), 4)} = <b>${f(est)} m</b>.` };
  });
  add('entropy', 'localisation', 'num', 'Fingerprint entropy', R => {
    if (R.ri(0, 1)) { const N = R.pick([4, 8, 16, 32, 64, 100]); return { q: `A building has ${N} equally likely locations. How many bits of information identify a location?`, ans: Math.log2(N), unit: 'bits', sol: `H = log₂ ${N} = <b>${f(Math.log2(N))} bits</b>.` }; }
    const ps = R.pick([[0.5, 0.25, 0.25], [0.5, 0.5], [0.25, 0.25, 0.25, 0.25], [0.7, 0.2, 0.1], [0.4, 0.3, 0.2, 0.1]]);
    const H = -ps.reduce((a, p) => a + p * Math.log2(p), 0);
    return { q: `A fingerprint feature takes values with probabilities ${ps.join(', ')}. Entropy?`, ans: H, unit: 'bits', sol: `H = −Σ p log₂ p = ${ps.map(p => `−${p}·log₂${p}`).join(' ')} = <b>${f(H, 4)} bits</b>.` };
  });
  add('tof', 'localisation', 'num', 'Time of flight', R => {
    const t = R.pick([10, 33.3, 50, 100, 1000]);
    return { q: `A radio signal's one-way time of flight is <b>${t} ns</b>. Distance? (c = 3×10⁸ m/s)`, ans: C * t * 1e-9, unit: 'm', sol: `d = c·t = 3×10⁸ × ${t}×10⁻⁹ = <b>${f(C * t * 1e-9)} m</b>. That's why a 1 µs clock error ≈ 300 m and ns-level sync is needed.` };
  });
  add('tdoa', 'localisation', 'num', 'TDoA path difference', R => {
    const dt = R.pick([5, 10, 20, 40]), L = R.pick([10, 20]);
    return { q: `Beacons A(−${L / 2}, 0) and B(${L / 2}, 0) m. A device's signal reaches A <b>${dt} ns</b> later than B. What is d_A − d_B?`, ans: C * dt * 1e-9, unit: 'm',
      sol: `d_A − d_B = c·Δt = 0.3 m/ns × ${dt} = <b>${f(C * dt * 1e-9)} m</b>. The device lies on one branch of a hyperbola with foci A and B (nearer B), valid since ${f(C * dt * 1e-9)} &lt; ${L} m.` };
  });
  add('aoa', 'localisation', 'num', 'AoA phase difference', R => {
    const fc = R.pick([2.4, 5, 24]), dl = R.pick([0.5, 0.5, 0.25]), th = R.pick([10, 20, 30, 45, 60]);
    const psi = 2 * Math.PI * dl * Math.sin(th * Math.PI / 180);
    return { q: `Two antennas spaced d = ${dl}λ (f = ${fc} GHz). A plane wave arrives at θ = ${th}° from broadside. Phase difference ψ = 2π d sin θ / λ in radians?`, ans: psi, unit: 'rad',
      sol: `ψ = 2π × ${dl} × sin ${th}° = 2π × ${dl} × ${f(Math.sin(th * Math.PI / 180), 4)} = <b>${f(psi, 4)} rad</b> (${f(psi * 180 / Math.PI, 2)}°). The frequency cancels once d is given in wavelengths.` };
  });
  add('ls-cost', 'localisation', 'num', 'Least-squares cost', R => {
    const A = [[0, 0], [6, 0], [3, 9]], p = [R.ri(1, 5), R.ri(1, 6)];
    const z = A.map(a => +(Math.hypot(p[0] - a[0], p[1] - a[1]) + R.pick([-0.3, -0.2, 0.1, 0.2, 0.3])).toFixed(1));
    const tst = [R.ri(1, 5), R.ri(1, 6)];
    const r = A.map((a, i) => z[i] - Math.hypot(tst[0] - a[0], tst[1] - a[1]));
    const E = r.reduce((s, x) => s + x * x, 0);
    return { q: `Anchors A(0,0), B(6,0), C(3,9). Measured ranges ${z.join(', ')} m. Compute E(p) = Σ(zᵢ − ‖p − aᵢ‖)² at p = (${tst.join(', ')}).`, ans: E, tol: 0.01,
      sol: `Predicted ranges: ${A.map(a => f(Math.hypot(tst[0] - a[0], tst[1] - a[1]), 4)).join(', ')}. Residuals: ${r.map(x => f(x, 4)).join(', ')}. E = ${r.map(x => f(x * x, 4)).join(' + ')} = <b>${f(E, 4)}</b>.` };
  });
  add('wls', 'localisation', 'mcq', 'Weighted least squares', R => {
    const s = [0.2, 0.5, 0.3];
    return { q: `Range errors are Gaussian with σ = ${s.join(', ')} m for anchors A, B, C. Under ML (= weighted LS), which anchor's residual gets the largest weight?`, choices: ['A', 'B', 'C', 'All equal'], correct: 0, noShuffle: true,
      sol: `Weight = 1/σ²: A ${f(1 / 0.04)}, B ${f(1 / 0.25)}, C ${f(1 / 0.09, 2)}. The smallest σ (A) is trusted most.` };
  });
  add('loc-mcq', 'localisation', 'mcq', 'Localisation concepts', R => R.pick([
    { q: 'TDoA removes the need for…', choices: ['knowing the transmit time (device clock sync)', 'anchor positions', 'line of sight', 'multiple anchors'], correct: 0, sol: 'Differences cancel the unknown emission time. Anchors still need to be synchronised with each other.' },
    { q: 'A constant range difference to two beacons defines a…', choices: ['hyperbola', 'circle', 'straight line', 'ellipse'], correct: 0, sol: 'A constant difference of distances to two foci is a hyperbola (a constant sum would be an ellipse).' },
    { q: 'For an AoA array to steer over ±90° without ambiguity, element spacing should be…', choices: ['≤ λ/2', 'exactly λ', '≥ 2λ', 'irrelevant'], correct: 0, sol: 'With d ≤ λ/2 the phase step stays within ±π.' },
    { q: 'Which estimator is optimal when errors are independent Gaussian with different variances?', choices: ['Weighted least squares (weights 1/σ²)', 'Plain least squares', 'Nearest anchor', 'Median of ranges'], correct: 0, sol: 'The Gaussian negative log-likelihood is the weighted sum of squared residuals.' },
    { q: 'Particle filter steps in order:', choices: ['predict → weight by likelihood → resample', 'resample → predict → weight', 'weight → predict → average', 'linearise → invert → solve'], correct: 0, sol: 'Move particles with the motion model, weight by the measurement likelihood, resample proportionally to weight.' },
    { q: 'Fingerprinting\'s main drawback:', choices: ['costly site survey that goes stale when the environment changes', 'needs nanosecond clocks', 'needs antenna arrays', 'only works outdoors'], correct: 0, sol: 'Offline surveying is labour-intensive, and changes (furniture, people) alter the signatures.' },
  ]));

  // ================= UWB =================
  add('uwb-res', 'uwb', 'num', 'Bandwidth → resolution', R => {
    const B = R.pick([50, 100, 250, 500, 1000]);
    return { q: `A UWB receiver has <b>${B} MHz</b> bandwidth. What is the time resolution 1/B, expressed as path length (m)?`, ans: C / (B * 1e6), unit: 'm', sol: `1/B = ${f(1e3 / B)} ns → c/B = <b>${f(C / (B * 1e6))} m</b> of path. Paths closer than this merge in the correlation.` };
  });
  add('sstwr', 'uwb', 'num', 'SS-TWR distance', R => {
    const tof = R.pick([10, 13.3, 20, 33.3]), Db = R.pick([100, 200, 500]), Ra = 2 * tof + Db;
    return { q: `SS-TWR: the device measures R_A = ${f(Ra, 1)} ns. The anchor reports reply delay D_B = ${Db} ns (ideal clocks). Distance?`, ans: C * tof * 1e-9, unit: 'm', sol: `ToF = (R_A − D_B)/2 = (${f(Ra, 1)} − ${Db})/2 = ${f(tof, 2)} ns → d = 0.3 m/ns × ${f(tof, 2)} = <b>${f(C * tof * 1e-9)} m</b>.` };
  });
  add('sstwr-err', 'uwb', 'num', 'SS-TWR clock-rate error', R => {
    const ppm = R.pick([5, 10, 20, 40]), Db = R.pick([100, 200, 500, 1000]);
    const err = ppm * 1e-6 * Db * 1e-6 / 2 * C;
    return { q: `In SS-TWR, the anchor clock runs <b>${ppm} ppm</b> fast relative to the device, and the anchor's reply delay is <b>${Db} µs</b>. Approximate range error?`, ans: err, unit: 'm', tol: 0.03,
      sol: `The timing error in D_B ≈ e·D_B = ${ppm}×10⁻⁶ × ${Db} µs = ${f(ppm * Db * 1e-3, 4)} ns. ToF error = half that, so range error ≈ c·e·D_B/2 = <b>${f(err, 3)} m</b>. Long reply delays make the clock error matter, so use DS-TWR.` };
  });
  add('dstwr', 'uwb', 'num', 'DS-TWR formula', R => {
    const tof = R.pick([10, 20, 30]), Db = R.pick([100, 150]), Da = R.pick([60, 80, 120]);
    const Ra = 2 * tof + Db, Rb = 2 * tof + Da;
    const est = (Ra * Rb - Da * Db) / (Ra + Rb + Da + Db);
    return { q: `DS-TWR: R_A = ${Ra} ns, D_A = ${Da} ns (device); D_B = ${Db} ns, R_B = ${Rb} ns (anchor). ToF?`, ans: est, unit: 'ns',
      sol: `ToF = (R_A·R_B − D_A·D_B)/(R_A + R_B + D_A + D_B) = (${Ra}×${Rb} − ${Da}×${Db})/(${Ra + Rb + Da + Db}) = ${Ra * Rb - Da * Db}/${Ra + Rb + Da + Db} = <b>${f(est, 3)} ns</b> → ${f(est * 0.3, 3)} m.` };
  });
  add('uwb-mcq', 'uwb', 'mcq', 'UWB concepts', R => R.pick([
    { q: 'Why take the first peak above the threshold rather than the strongest?', choices: ['A reflection can be stronger than the direct path but always arrives later', 'The strongest peak is always noise', 'To save power', 'The first peak has the most energy'], correct: 0, sol: 'The direct path is the shortest. Picking a later, stronger multipath peak overestimates the range.' },
    { q: 'One-way ranging fails mainly because…', choices: ['the device and anchor clocks have an unknown offset', 'UWB is too narrowband', 'multipath is absent', 'signals travel slower than light'], correct: 0, sol: 'tx on one clock, rx on another, so the offset adds directly to the measured ToF. TWR uses intervals on a single clock.' },
    { q: 'DS-TWR mainly fixes which SS-TWR weakness?', choices: ['clock-rate (drift) error scaled by the reply delay', 'the fixed clock offset', 'NLOS bias', 'multipath'], correct: 0, sol: 'Offset never matters in TWR. Rate error × D_B does, and DS-TWR largely cancels it.' },
    { q: 'In the 802.15.4 HRP SP1 packet, the STS provides…', choices: ['secure (tamper-resistant) timestamps', 'the payload checksum', 'channel selection', 'power control'], correct: 0, sol: 'The scrambled timestamp sequence is cryptographically generated, so an attacker cannot easily fake an early arrival.' },
  ]));

  // ================= RADAR =================
  add('radar-basic', 'radar', 'num', 'Radar range / Doppler', R => {
    const k = R.ri(0, 2);
    if (k === 0) { const tau = R.pick([100, 200, 400, 1000]); return { q: `Monostatic radar: echo delay τ = ${tau} ns. Target range?`, ans: C * tau * 1e-9 / 2, unit: 'm', sol: `R = cτ/2 = 3×10⁸ × ${tau}×10⁻⁹ / 2 = <b>${f(C * tau * 1e-9 / 2)} m</b>.` }; }
    const fc = R.pick([24, 60, 77]), v = R.pick([1, 2, 5, 10, 20]), lam = C / (fc * 1e9);
    if (k === 1) return { q: `A ${fc} GHz monostatic radar sees a target approaching at ${v} m/s. Doppler shift?`, ans: 2 * v / lam, unit: 'Hz', sol: `λ = ${f(lam * 1e3, 3)} mm. f_D = 2v/λ = 2×${v}/${f(lam, 5)} = <b>${f(2 * v / lam, 1)} Hz</b>.` };
    const fd = R.pick([500, 1000, 2000, 5000]);
    return { q: `A ${fc} GHz monostatic radar measures a Doppler shift of ${fd} Hz. Radial speed?`, ans: fd * lam / 2, unit: 'm/s', sol: `v = f_D·λ/2 = ${fd} × ${f(lam * 1e3, 3)} mm / 2 = <b>${f(fd * lam / 2, 4)} m/s</b>.` };
  });
  add('radar-res', 'radar', 'num', 'Radar resolution', R => {
    if (R.ri(0, 1)) { const B = R.pick([150, 300, 600, 1000, 4000]); return { q: `Radar bandwidth ${B} MHz. Range resolution?`, ans: C / (2 * B * 1e6), unit: 'm', sol: `ΔR = c/(2B) = 3×10⁸ / (2×${B}×10⁶) = <b>${f(C / (2 * B * 1e6), 4)} m</b>.` }; }
    const fc = R.pick([24, 60, 77]), T = R.pick([5, 10, 20, 50]), lam = C / (fc * 1e9);
    return { q: `${fc} GHz radar, observation time ${T} ms. Velocity resolution?`, ans: lam / (2 * T * 1e-3), unit: 'm/s', sol: `Δv = λ/(2T) = ${f(lam * 1e3, 3)} mm / (2×${T} ms) = <b>${f(lam / (2 * T * 1e-3), 4)} m/s</b>. Doppler resolution 1/T = ${f(1e3 / T)} Hz.` };
  });
  add('fmcw', 'radar', 'num', 'FMCW beat frequency', R => {
    const B = R.pick([150, 300, 1000]), Tc = R.pick([20, 50, 100]), Rr = R.pick([3, 5, 10, 20]);
    const S = B * 1e6 / (Tc * 1e-6), fb = 2 * S * Rr / C;
    return { q: `FMCW chirp: B = ${B} MHz over ${Tc} µs. A stationary target is at ${Rr} m. Beat frequency?`, ans: fb, unit: 'Hz', sol: `S = B/T = ${f(S / 1e12, 4)} MHz/µs. τ = 2R/c = ${f(2 * Rr / C * 1e9, 2)} ns. f_b = S·τ = <b>${f(fb / 1e3, 3)} kHz</b>.` };
  });
  add('isac', 'radar', 'num', 'ISAC time-division', R => {
    const rho = R.pick([0.1, 0.2, 0.3, 0.5]), B = R.pick([20, 100]), snr = R.pick([10, 15, 20]);
    const rate = (1 - rho) * B * Math.log2(1 + Math.pow(10, snr / 10));
    return { q: `ISAC with time division: a fraction ρ = ${rho} of each frame is used for sensing. B = ${B} MHz, SNR = ${snr} dB. Data rate (Mb/s)?`, ans: rate, unit: 'Mb/s', sol: `Capacity = B·log₂(1 + SNR) = ${B}×log₂(1 + ${f(Math.pow(10, snr / 10), 2)}) = ${f(B * Math.log2(1 + Math.pow(10, snr / 10)), 3)} Mb/s. Data gets (1−ρ) → <b>${f(rate, 3)} Mb/s</b>.` };
  });
  add('radar-mcq', 'radar', 'mcq', 'Radar & ISAC concepts', R => R.pick([
    { q: 'Monostatic radar\'s typical challenge is…', choices: ['transmitter leakage into the receiver', 'synchronising separate sites', 'needing two antennas far apart', 'no Doppler'], correct: 0, sol: 'Co-located Tx/Rx → leakage. Bistatic → synchronisation errors.' },
    { q: 'To improve range resolution, increase…', choices: ['bandwidth', 'observation time', 'carrier frequency only', 'transmit power'], correct: 0, sol: 'ΔR = c/(2B).' },
    { q: 'To improve velocity resolution, increase…', choices: ['observation time', 'bandwidth', 'sampling rate', 'chirp slope'], correct: 0, sol: 'Δv = λ/(2T).' },
    { q: 'Why does FMCW allow slow ADCs?', choices: ['Mixing the echo with the Tx chirp in analog gives a narrowband beat signal', 'It uses no bandwidth', 'Echoes are digital', 'Doppler is removed'], correct: 0, sol: 'Wideband comparison happens in analog. Only the low-frequency beat is sampled.' },
    { q: 'Sensing-assisted beam search mainly reduces…', choices: ['beam training overhead (pilots tested)', 'carrier frequency', 'path loss', 'antenna count'], correct: 0, sol: 'Sensing shortlists likely beams (81–95% overhead reduction on the slides).' },
    { q: 'A single Doppler measurement gives…', choices: ['only the radial velocity component', 'the full 3-D velocity', 'the range', 'the angle'], correct: 0, sol: 'Doppler sees motion along the line of sight only.' },
  ]));

  // ================= NETWORKING =================
  const bleF = k => k === 37 ? 2402 : k === 38 ? 2426 : k === 39 ? 2480 : k <= 10 ? 2404 + 2 * k : 2428 + 2 * (k - 11);
  add('ble-ch', 'networking', 'num', 'BLE channel → frequency', R => {
    const k = R.pick([R.ri(0, 10), R.ri(11, 36), R.pick([37, 38, 39])]);
    return { q: `What is the centre frequency of BLE channel <b>${k}</b>?`, ans: bleF(k), unit: 'MHz', tol: 0, abs: 0.01,
      sol: k >= 37 ? `Advertising channels: 37 = 2402, 38 = 2426, 39 = 2480 MHz → <b>${bleF(k)} MHz</b>.` : k <= 10 ? `Data ch 0–10: 2404 + 2k = 2404 + ${2 * k} = <b>${bleF(k)} MHz</b>.` : `Data ch 11–36: 2428 + 2(k − 11) = 2428 + ${2 * (k - 11)} = <b>${bleF(k)} MHz</b> (skips 2426 = ch 38).` };
  });
  add('ble-hop', 'networking', 'num', 'BLE hop sequence', R => {
    const s = R.ri(0, 36), h = R.ri(5, 16), n = R.ri(1, 4);
    let c = s; for (let i = 0; i < n; i++) c = (c + h) % 37;
    return { q: `Hop model f_next = (f + hop) mod 37. Current data channel ${s}, hop increment ${h}. Which channel is used ${n} connection event${n > 1 ? 's' : ''} later?`, ans: c, tol: 0, abs: 0.01,
      sol: `${Array.from({ length: n }, (_, i) => { let x = s; for (let j = 0; j <= i; j++) x = (x + h) % 37; return x; }).join(' → ')}. (${s} + ${n}×${h}) mod 37 = <b>${c}</b>.` };
  });
  add('lambda', 'networking', 'num', 'Quarter-wave antenna', R => {
    const fm = R.pick([433, 868, 920, 2440, 5800]);
    return { q: `Length of a λ/4 antenna at <b>${fm} MHz</b> (in cm)?`, ans: C / (fm * 1e6) / 4 * 100, unit: 'cm', sol: `λ = c/f = ${f(C / (fm * 1e6) * 100, 3)} cm. λ/4 = <b>${f(C / (fm * 1e6) / 4 * 100, 3)} cm</b>. Lower frequency → bigger antenna.` };
  });
  add('qpsk-rate', 'networking', 'num', 'Symbols vs bits', R => {
    const sr = R.pick([1, 2, 5]), m = R.pick([['BPSK', 1], ['QPSK', 2]]), sc = R.pick([1, 48, 64]);
    return { q: `${sc > 1 ? `OFDM with ${sc} data subcarriers, each` : 'A single carrier'} using ${m[0]} at ${sr} Msymbol/s${sc > 1 ? ' per subcarrier' : ''}. Bit rate (Mb/s)?`, ans: sr * m[1] * sc, unit: 'Mb/s', sol: `${m[0]} carries ${m[1]} bit/symbol. ${sc} × ${sr} M × ${m[1]} = <b>${sr * m[1] * sc} Mb/s</b>.` };
  });
  add('ble-batt', 'networking', 'num', 'BLE battery life', R => {
    const Ia = R.pick([5, 8, 10]), ta = R.pick([1, 2, 3]), Is = R.pick([0.5, 1]), T = R.pick([100, 500, 1000, 2000]), cap = R.pick([220, 230, 1000]);
    const I = (Ia * ta + Is / 1000 * (T - ta)) / T, days = cap / I / 24;
    return { q: `A BLE sensor draws ${Ia} mA for ${ta} ms per connection event and sleeps at ${Is} µA otherwise. Connection interval ${T} ms, battery ${cap} mAh. Battery life in days?`, ans: days, unit: 'days', tol: 0.03,
      sol: `I_avg = (${Ia}×${ta} + ${Is / 1000}×${T - ta}) / ${T} = ${f(I * 1000, 4)} µA. Life = ${cap} mAh / ${f(I, 6)} mA = ${f(cap / I, 0)} h = <b>${f(days, 1)} days</b>.` };
  });
  add('ble-interval', 'networking', 'mcq', 'Valid connection interval', R => {
    const opts = [R.pick([7.5, 10, 30, 100, 1000, 4000]), R.pick([5, 6.25]), R.pick([31, 101, 1001]), R.pick([4001.25, 5000])];
    return { q: 'Which is a valid legacy BLE connection interval (CC2541 / AN092)?', choices: opts.map(x => x + ' ms'), correct: 0,
      sol: `7.5 ms – 4 s in 1.25 ms steps. ${opts[0]} ms is valid (${opts[0] / 1.25} × 1.25). ${opts[1]} ms is below 7.5. ${opts[2]} ms isn't a multiple of 1.25. ${opts[3]} ms is above 4 s.` };
  });
  add('att-write', 'networking', 'text', 'ATT Write Request bytes', R => {
    const hd = R.pick([0x8003, 0x000F, 0x0012, 0x8013, 0x0025]), val = R.pick([1, 2, 0]);
    const b = [0x12, hd & 255, hd >> 8, val & 255, val >> 8];
    return { q: `Write <b>0x${val.toString(16).padStart(4, '0')}</b> to CCCD handle <b>0x${hd.toString(16).padStart(4, '0').toUpperCase()}</b>. Give the ATT Write Request bytes in hex.`, ans: b.map(hx).join(' '),
      sol: `Opcode 0x12, then handle little-endian ${hx(b[1])} ${hx(b[2])}, then value little-endian ${hx(b[3])} ${hx(b[4])} → <b>${b.map(hx).join(' ')}</b>. ${val === 1 ? 'Enables notifications.' : val === 2 ? 'Enables indications.' : 'Disables both.'} Reply 13.` };
  });
  add('att-notif', 'networking', 'num', 'Decode a heart-rate notification', R => {
    const bpm = R.ri(45, 190), hd = R.pick([0x8002, 0x000E, 0x002A]);
    const att = [0x1B, hd & 255, hd >> 8, 0x00, bpm], frame = [att.length, 0, 4, 0, ...att];
    return { q: `A phone receives L2CAP bytes <code>${frame.map(hx).join(' ')}</code>. Heart rate in bpm?`, ans: bpm, tol: 0, abs: 0.01,
      sol: `L2CAP length ${frame[0]}, CID 0x0004 → ATT. 1B = notification, handle 0x${hx(att[2])}${hx(att[1])}, flags 00 (8-bit format), value 0x${hx(bpm)} = <b>${bpm} bpm</b>.` };
  });
  add('l2cap-hdr', 'networking', 'text', 'L2CAP header', R => {
    const len = R.ri(1, 23), cid = R.pick([4, 6]);
    return { q: `Give the 4-byte L2CAP header (hex) for a ${len}-byte ${cid === 4 ? 'ATT' : 'SMP'} payload.`, ans: [len, 0, cid, 0].map(hx).join(' '),
      sol: `Length ${len} → ${hx(len)} 00 (little-endian). CID ${cid === 4 ? '0x0004 (ATT)' : '0x0006 (SMP)'} → ${hx(cid)} 00. Header = <b>${[len, 0, cid, 0].map(hx).join(' ')}</b>.` };
  });
  add('etx', 'networking', 'num', 'Route ETX', R => {
    const ds = Array.from({ length: R.ri(2, 3) }, () => R.pick([1, 0.9, 0.8, 0.75, 0.6, 0.5, 0.4]));
    const dr = R.ri(0, 1) ? ds.map(() => 1) : ds.map(() => R.pick([1, 0.9, 0.8]));
    const etx = ds.reduce((a, d, i) => a + 1 / (d * dr[i]), 0);
    return { q: `A ${ds.length}-hop route has data delivery ratios d_f = ${ds.join(', ')} and ACK delivery ratios d_r = ${dr.join(', ')}. Route ETX?`, ans: etx,
      sol: `Link ETX = 1/(d_f·d_r): ${ds.map((d, i) => f(1 / (d * dr[i]), 4)).join(' + ')} = <b>${f(etx, 4)}</b> expected transmissions. Throughput ≈ 1/ETX = ${f(1 / etx, 4)} packets/slot.` };
  });
  add('ett', 'networking', 'num', 'Route ETT', R => {
    const hops = Array.from({ length: 2 }, () => [R.pick([1, 2, 5, 11, 20, 54]), R.pick([1, 0.8, 0.5, 0.51, 0.9])]);
    const S = R.pick([20, 100, 1500]) * 8;
    const ett = hops.reduce((a, [r, d]) => a + (S / r) / d, 0);
    return { q: `Two-hop route: link 1 = ${hops[0][0]} Mb/s with delivery ${hops[0][1]}, link 2 = ${hops[1][0]} Mb/s with delivery ${hops[1][1]} (ACKs always arrive). Packet = ${S / 8} bytes. Route ETT in µs?`, ans: ett, unit: 'µs',
      sol: `Airtime per attempt = ${S} bits ÷ rate: ${hops.map(([r]) => f(S / r, 3)).join(', ')} µs. ETT = Σ airtime/d = ${hops.map(([r, d]) => `${f(S / r, 3)}/${d}`).join(' + ')} = <b>${f(ett, 4)} µs</b>.` };
  });
  add('metric-pick', 'networking', 'mcq', 'Which metric picks which route?', R => {
    const which = R.pick(['hop', 'bottleneck', 'e2e', 'etx', 'ett']);
    const ans = { hop: 'Tie (both 2 hops)', bottleneck: 'A–D–C', e2e: 'A–B–C', etx: 'A–B–C', ett: 'A–D–C' }[which];
    const names = { hop: 'hop count', bottleneck: 'bottleneck delivery', e2e: 'end-to-end delivery ratio', etx: 'ETX', ett: 'ETT (20-byte packet)' };
    const ch = ['A–B–C', 'A–D–C', 'Tie (both 2 hops)'];
    return { q: `Routes: A–B–C (2 Mb/s @ 100%, 5 Mb/s @ 50%) and A–D–C (4 Mb/s @ 51%, 20 Mb/s @ 51%). Which route does <b>${names[which]}</b> choose?`, choices: ch, correct: ch.indexOf(ans), noShuffle: true,
      sol: 'Hops 2 vs 2 (tie). Bottleneck 50% vs 51% → A–D–C. End-to-end 50% vs 26.01% → A–B–C. ETX 3.00 vs 3.92 → A–B–C. ETT 144 µs vs 94.1 µs → A–D–C.' };
  });
  add('dijkstra', 'networking', 'num', 'Dijkstra shortest path cost', R => {
    const N = ['S', 'A', 'B', 'C', 'D'];
    const E = [['S', 'A'], ['S', 'B'], ['A', 'D'], ['B', 'C'], ['C', 'D'], ['A', 'C']].map(([u, v]) => [u, v, R.ri(1, 6)]);
    const dist = { S: 0, A: Infinity, B: Infinity, C: Infinity, D: Infinity }, done = new Set();
    while (done.size < 5) { let u = null; for (const n of N) if (!done.has(n) && (u === null || dist[n] < dist[u])) u = n; done.add(u); for (const [a, b, w] of E) { const v = a === u ? b : b === u ? a : null; if (v && dist[u] + w < dist[v]) dist[v] = dist[u] + w; } }
    return { q: `Undirected graph edges: ${E.map(([u, v, w]) => `${u}–${v} (${w})`).join(', ')}. Lowest total cost from S to D?`, ans: dist.D, tol: 0, abs: 0.01,
      sol: `Dijkstra final distances: ${N.map(n => `${n}=${dist[n]}`).join(', ')}. Cost S→D = <b>${dist.D}</b>. Try it in the BLE/Mesh page Dijkstra lab.` };
  });
  add('ttl', 'networking', 'num', 'Managed flooding TTL', R => {
    const t = R.ri(2, 7);
    return { q: `A Bluetooth Mesh switch sends a message with TTL = ${t}. Each relay decreases TTL by 1 before forwarding and only forwards if the result is ≥ 1. Through how many relays can the message pass at most?`, ans: t - 1, tol: 0, abs: 0.01,
      sol: `TTL ${t} → relay 1 sends ${t - 1} → … → relay ${t - 1} sends 1, and a node receiving TTL 1 does not forward. So <b>${t - 1}</b> relays (${t} hops).` };
  });
  add('net-mcq', 'networking', 'mcq', 'BLE & mesh concepts', R => R.pick([
    { q: 'BLE primary advertising channels are…', choices: ['37, 38, 39 (2402, 2426, 2480 MHz)', '0, 1, 2', '1, 6, 11', '11, 12, 13'], correct: 0, sol: 'They sit between Wi-Fi channels 1/6/11.' },
    { q: 'L2CAP CID 0x0006 carries…', choices: ['SMP (pairing)', 'ATT', 'HCI commands', 'GAP advertising'], correct: 0, sol: 'ATT = 0x0004, SMP = 0x0006.' },
    { q: 'A notification differs from an indication because…', choices: ['notifications get no ATT reply; indications are confirmed', 'notifications are encrypted', 'indications are broadcast', 'notifications need pairing'], correct: 0, sol: 'Indication → the client confirms.' },
    { q: 'The CCCD write returns Insufficient Authentication (0x05). Next step:', choices: ['pair/encrypt the link, then retry the same write', 'write 0x0002 instead', 'reduce the MTU', 'switch to advertising'], correct: 0, sol: 'The characteristic requires an encrypted (authenticated) link.' },
    { q: 'Bonding means…', choices: ['storing the LTK so later connections derive fresh session keys without re-pairing', 'using the same session key forever', 'connecting two centrals', 'disabling encryption'], correct: 0, sol: 'Pairing creates the LTK. Bonding saves it.' },
    { q: 'Which layer sends HCI commands such as "start advertising"?', choices: ['Host', 'Controller', 'PHY', 'Radio'], correct: 0, sol: 'Host → commands → Controller. Controller → events → Host.' },
    { q: 'ETX does NOT account for…', choices: ['link bit rate and packet size', 'packet loss', 'ACK loss / asymmetry', 'retries'], correct: 0, sol: 'ETT = ETX × S/B adds bit rate and packet size.' },
    { q: 'If all hops of a 3-hop route share one channel, throughput relative to a single hop is about…', choices: ['1/3', '1', '3', '1/9'], correct: 0, sol: 'Each packet needs 3 slots.' },
    { q: 'GFSK is used by…', choices: ['BLE', 'OFDM Wi-Fi data subcarriers', 'QPSK satellite links', 'NB-IoT'], correct: 0, sol: 'BLE uses Gaussian FSK. Classic EDR uses PSK.' },
    { q: 'Which band is licence-exempt in Singapore for sub-GHz IoT?', choices: ['920 MHz', '1800 MHz', '3.5 GHz', '700 MHz'], correct: 0, sol: 'Singapore: ~433, 868, 920 MHz (ISM / short-range devices).' },
  ]));
  add('flood-open', 'networking', 'open', 'Explain ETX vs ETT disagreement', () => ({ q: 'For the slide routes, ETX prefers A–B–C but ETT prefers A–D–C. Explain why, and which you would use in a multi-rate Wi-Fi mesh.', sol: 'ETX counts attempts only: A–B–C needs 3.00 vs 3.92. But A–D–C\'s links are faster (4 and 20 Mb/s), so each attempt is short: ETT = 94.1 µs vs 144 µs. In a multi-rate mesh, airtime (ETT) better reflects channel occupancy and throughput, so prefer ETT (802.11s uses an airtime metric).' }));

  // ================= EXTRAS =================
  add('lora-toa', 'extras', 'num', 'LoRa symbol time', R => {
    const sf = R.ri(7, 12), bw = R.pick([125, 250, 500]);
    return { q: `LoRa symbol time at SF${sf}, ${bw} kHz?`, ans: 2 ** sf / (bw * 1e3) * 1e3, unit: 'ms', sol: `T_sym = 2^SF/BW = ${2 ** sf}/${bw} kHz = <b>${f(2 ** sf / bw, 4)} ms</b>.` };
  }, { extra: 1 });
  add('quant', 'extras', 'num', 'Model size after quantisation', R => {
    const p = R.pick([100, 250, 500, 1000]), b = R.pick([8, 4]);
    return { q: `A model has ${p}k parameters. Size in KB after ${b}-bit quantisation (1 KB = 1000 B)?`, ans: p * b / 8, unit: 'KB', sol: `${p}000 × ${b}/8 bytes = <b>${p * b / 8} KB</b> (float32 would be ${p * 4} KB).` };
  }, { extra: 1 });
  add('extra-mcq', 'extras', 'mcq', 'Extra concepts', R => R.pick([
    { q: 'MQTT over TLS conventionally uses port…', choices: ['8883', '1883', '5683', '443 only'], correct: 0, sol: '1883 plain MQTT, 8883 MQTT/TLS. CoAP 5683, CoAPS 5684.' },
    { q: 'Which LPWAN uses licensed spectrum?', choices: ['NB-IoT', 'LoRaWAN', 'Sigfox', 'Zigbee'], correct: 0, sol: 'NB-IoT and LTE-M are 3GPP cellular.' },
    { q: 'Thread is…', choices: ['an IPv6 mesh over 802.15.4', 'a cloud service', 'a BLE profile', 'a LoRa class'], correct: 0, sol: 'Thread = 6LoWPAN mesh with border routers. Matter runs over it.' },
    { q: 'A serverless "cold start" is…', choices: ['latency to boot a new function instance', 'a device boot after OTA', 'TLS handshake time', 'a database warm-up'], correct: 0, sol: 'No warm instance is available, so the platform starts one.' },
  ]), { extra: 1 });

  // ================= GAP-FILL ADDITIONS =================
  add('ble-roles', 'networking', 'mcq', 'BLE role names', R => R.pick([
    { q: 'A phone sends CONNECT_REQ to a sensor. After the connection, the phone\'s Link Layer role is…', choices: ['Central', 'Peripheral', 'Observer', 'GATT server'], correct: 0, sol: 'The initiator becomes Central (legacy master); the advertiser becomes Peripheral (legacy slave).' },
    { q: 'A temperature beacon shares readings with many phones without connecting. Its GAP role is…', choices: ['Broadcaster', 'Central', 'Peripheral', 'Initiator'], correct: 0, sol: 'Broadcaster → Observer(s): no connection, many observers can receive the same advertising data.' },
    { q: 'The heart-rate sensor holds the Heart Rate Measurement characteristic and sends notifications. Its GATT role is…', choices: ['Server', 'Client', 'Central', 'Scanner'], correct: 0, sol: 'GATT server holds the data and sends notifications/indications; the phone is the GATT client.' },
    { q: 'Which pair is a Link Layer discovery pair?', choices: ['Advertiser / Scanner', 'Client / Server', 'Broadcaster / Central', 'Server / Observer'], correct: 0, sol: 'Advertiser sends on ch 37/38/39; Scanner listens. A packet is received only when time and channel match.' },
  ]));
  add('mesh-etx-simple', 'networking', 'num', 'Expected attempts on a lossy route', R => {
    const a = R.pick([0.9, 0.8, 0.75, 0.6, 0.5]), b = R.pick([0.9, 0.8, 0.6, 0.5]), n = R.ri(2, 4);
    const ea = n / a, eb = n / b;
    return { q: `Two ${n}-hop routes. Every link on route X delivers ${a * 100}% of data packets, every link on route Y delivers ${b * 100}% (all ACKs arrive). Hop count ties. What is route X's expected number of transmissions (ETX)?`, ans: ea,
      sol: `Link ETX = 1/(d_f·d_r) = 1/${a} = ${f(1 / a, 3)}. Route ETX = ${n} × ${f(1 / a, 3)} = <b>${f(ea, 3)}</b>. Route Y = ${n}/${b} = ${f(eb, 3)}, so ETX picks ${ea < eb ? 'X' : ea > eb ? 'Y' : 'either (tie)'}.` };
  });
  add('k8s-intro', 'kubernetes', 'mcq', 'Kubernetes basics (guide module 1–2)', R => R.pick([
    { q: 'Kubernetes was originally developed by… and donated to… in 2015.', choices: ['Google, the CNCF', 'Docker, the Linux Foundation', 'Red Hat, Apache', 'Rancher, the CNCF'], correct: 0, sol: 'Google → Cloud Native Computing Foundation (2015). Name = Greek for helmsman.' },
    { q: 'Which plane runs the applications you deploy?', choices: ['Data plane (worker nodes)', 'Control plane (master nodes)', 'etcd', 'The API server'], correct: 0, sol: 'Control plane manages the cluster; worker nodes in the data plane run the workloads.' },
    { q: '<code>kubectl run mydatabase --image=mysql</code> shows CrashLoopBackOff. The first thing to run is…', choices: ['kubectl logs mydatabase', 'kubectl scale', 'kubectl rollout undo', 'kubectl taint'], correct: 0, sol: 'Logs show the database is uninitialized with no password option. Add env MYSQL_ROOT_PASSWORD (ideally from a Secret).' },
    { q: 'k3s is…', choices: ['a minimal Kubernetes distribution for IoT and edge', 'a container runtime', 'a Docker registry', 'a cloud load balancer'], correct: 0, sol: 'k3s (Rancher) is lightweight Kubernetes; k3d runs k3s inside Docker.' },
    { q: 'Which command writes a Deployment YAML without creating anything?', choices: ['kubectl create deployment d --image=nginx --dry-run=client -o yaml', 'kubectl apply -f d.yaml', 'kubectl edit deployment d', 'kubectl get deployment d'], correct: 0, sol: '--dry-run=client tests locally; -o yaml prints the manifest so you can save and apply it declaratively.' },
    { q: 'A pod sits in phase Pending with STATUS ContainerCreating. Most likely…', choices: ['its images are still being pulled', 'it exited with code 0', 'its node is unreachable', 'it was OOMKilled'], correct: 0, sol: 'Pending covers "not scheduled yet" and "images pulling" (ContainerCreating). Succeeded = exit 0; Unknown = node unreachable.' },
  ]));
  add('iot-def', 'framework', 'mcq', 'IoT definitions (L1)', R => R.pick([
    { q: 'Which definition explicitly excludes passive sensors and RFID tags by requiring two-way data transmission?', choices: ['GSMA', 'Cisco', 'IBM', 'IEEE IoT Journal'], correct: 0, sol: 'GSMA counts devices capable of two-way data transmission.' },
    { q: 'Which describes IoT as "a network of networks" that provides value-added services via intelligent data processing?', choices: ['IEEE IoT Journal', 'IDC', 'McKinsey', 'GSMA'], correct: 0, sol: 'IEEE IoT Journal definition, with smart city/health/grid/home/transportation/shopping examples.' },
    { q: 'Ambient IoT (3GPP Release 19) targets…', choices: ['battery-free, very low-cost devices', 'satellite broadband', 'cross-brand smart-home setup over NFC', 'AI accelerators in the cloud'], correct: 0, sol: 'Ambient IoT = energy-harvesting / battery-free things. Matter is the cross-brand smart-home standard.' },
  ]));
  add('uwb-ds-k', 'uwb', 'num', 'DS-TWR clock-rate ratio', R => {
    const e = R.pick([1, 2, 5, 10]) / 100, tof = R.pick([10, 20, 30]), db = R.pick([100, 200]), da = R.pick([60, 80, 120]);
    const k = 1 + e, DBphys = db / k, RA = 2 * tof + DBphys, RBphys = 2 * tof + da, RB = RBphys * k;
    const kh = (db + RB) / (RA + da);
    return { q: `DS-TWR. The device measures R_A = ${f(RA, 5)} ns and waits D_A = ${da} ns before the final. The anchor reports D_B = ${db} ns and R_B = ${f(RB, 5)} ns on its own clock. Estimate the anchor/device clock-rate ratio k̂.`, ans: kh, tol: 0.001,
      sol: `Both poll-to-final spans are the same physical time, so k̂ = (D_B + R_B)/(R_A + D_A) = (${db} + ${f(RB, 5)})/(${f(RA, 5)} + ${da}) = <b>${f(kh, 4)}</b>. Then ToF = (R_A − D_B/k̂)/2 = ${f((RA - db / kh) / 2, 4)} ns.` };
  });

  // ================= RFID (L18) =================
  add('rfid-eff', 'rfid', 'num', 'Gen2 slot efficiency', R => {
    const N = R.ri(2, 30), Q = R.ri(1, 6), K = 2 ** Q, p = 1 / K, E = N * p * (1 - p) ** (N - 1);
    return { q: `EPC Gen2 round with <b>N = ${N}</b> tags and <b>Q = ${Q}</b>. Each tag picks a slot uniformly at random. What fraction of slots (in %) is expected to hold exactly one reply?`, ans: 100 * E, unit: '%',
      sol: `K = 2^${Q} = ${K}, p = 1/${K}. E = N·p·(1−p)^(N−1) = ${N} × ${f(p, 4)} × ${f(1 - p, 4)}^${N - 1} = <b>${f(100 * E, 3)}%</b> (≈ ${f(K * E, 3)} successful slots). Best K would be ≈ N = ${N}.` };
  });
  add('rfid-eff-kn', 'rfid', 'num', 'Slot efficiency at K = N', R => {
    const N = R.pick([2, 3, 4, 5, 8, 10, 16, 32]), E = (1 - 1 / N) ** (N - 1);
    return { q: `With the slot count set to the model optimum K = N for <b>N = ${N}</b> tags, what is the expected slot efficiency (%)?`, ans: 100 * E, unit: '%',
      sol: `E = (1 − 1/N)^(N−1) = (${f(1 - 1 / N, 4)})^${N - 1} = <b>${f(100 * E, 3)}%</b>. It falls toward 1/e ≈ 36.8% as N grows (N = 2: 50%, N = 4: 42.2%).` };
  });
  add('rfid-best-q', 'rfid', 'num', 'Choosing Q for a tag estimate', R => {
    const N = R.ri(3, 200);
    const E = k => N / k * (1 - 1 / k) ** (N - 1);
    let best = 0; for (let q = 1; q <= 10; q++) if (E(2 ** q) > E(2 ** best)) best = q;
    return { q: `A reader estimates <b>${N}</b> tags in range. Gen2 only allows K = 2^Q slots. Which Q maximises the model's slot efficiency?`, ans: best, abs: 0.5,
      sol: `The model optimum is K = N = ${N}. Neighbouring powers of two: ${2 ** Math.floor(Math.log2(N))} and ${2 ** Math.ceil(Math.log2(N))}. E(2^${best}) = ${f(100 * E(2 ** best), 3)}% is the larger, so <b>Q = ${best}</b>.` };
  });
  add('rfid-round', 'rfid', 'num', 'Counting successful slots in a round', R => {
    const K = R.pick([4, 8]), N = R.ri(3, K + 2), names = 'ABCDEFGHIJ'.split('');
    const pick = Array.from({ length: N }, () => R.ri(1, K));
    const cnt = Array(K + 1).fill(0); pick.forEach(s => cnt[s]++);
    const ok = cnt.filter(c => c === 1).length, col = cnt.filter(c => c > 1).length, em = K - ok - col;
    return { q: `A Gen2 round has K = ${K} slots. Tags pick: ${pick.map((s, i) => `${names[i]} → slot ${s}`).join(', ')}. How many slots carry exactly one reply (a successful read)?`, ans: ok, abs: 0.5,
      sol: `Slots: ${cnt.slice(1).map((c, i) => `${i + 1}: ${c}`).join(', ')}. Successful = <b>${ok}</b>, collisions = ${col}, empty = ${em}. Efficiency this round = ${f(100 * ok / K, 3)}%.` };
  });
  add('rfid-qt', 'rfid', 'num', 'Query-tree queries', R => {
    const L = 4, ids = new Set(); const n = R.ri(2, 4); while (ids.size < n) ids.add(R.ri(0, 15).toString(2).padStart(L, '0'));
    const arr = [...ids], queue = ['0', '1'], log = [];
    while (queue.length) { const p = queue.shift(); const r = arr.filter(x => x.startsWith(p)); log.push(`${p}: ${r.length === 0 ? 'none' : r.length === 1 ? r[0] : 'collision'}`); if (r.length > 1) queue.push(p + '0', p + '1'); }
    return { q: `A reader uses a query tree, starting with prefixes 0 and 1 and splitting a prefix p into p0 and p1 after a collision. Tags: <b>${arr.join(', ')}</b>. How many queries does it send in total?`, ans: log.length, abs: 0.5,
      sol: `${log.join(' · ')} → <b>${log.length} queries</b>. (Slide: 0100, 0111, 1010 → 6.)` };
  });
  add('rfid-lm', 'rfid', 'text', 'Decode a load-modulation trace', R => {
    const bits = Array.from({ length: 8 }, () => R.pick(['0', '1'])).join('');
    const lv = bits.split('').map(b => b === '1' ? 'high' : 'low').join(', ');
    return { q: `During an HF tag's reply the reader's coil current is, per bit period: ${lv}. High current represents 1. What bits did the tag send?`, ans: bits,
      sol: `The tag switches its load; via mutual inductance the reader current is high for 1 and low for 0 → <b>${bits}</b>.` };
  });
  add('rfid-cfo', 'rfid', 'num', 'Carrier frequency offset', R => {
    const ref = 915, off = R.pick([-1, 1]) * R.ri(5, 120);
    const tag = ref * 1e3 + off;
    return { q: `A reader's reference frequency is ${ref}.000 MHz. A toll tag's carrier sits at ${f(tag / 1e3, 6)} MHz. What is its CFO in kHz?`, ans: off, unit: 'kHz', abs: 0.5,
      sol: `CFO = f_tag − f_reader = ${f(tag / 1e3, 6)} − ${ref} MHz = <b>${off} kHz</b>. Each tag's slightly different CFO gives it its own FFT peak.` };
  });
  add('rfid-concepts', 'rfid', 'mcq', 'RFID concepts (L18)', R => R.pick([
    { q: 'Which tag type uses a battery for its circuitry but still replies by backscatter?', choices: ['Semi-passive', 'Passive', 'Active', 'Load-modulated LF'], correct: 0, sol: 'Semi-passive (battery-assisted). Active tags transmit their own signal.' },
    { q: 'LF and HF RFID tags reply by…', choices: ['load modulation through mutual inductance', 'far-field backscatter', 'transmitting with their own oscillator', 'slotted ALOHA in the PHY'], correct: 0, sol: 'Switching loads changes the reader coil current.' },
    { q: 'Why can a UHF passive tag be read from a few metres but an HF tag only from a few cm?', choices: ['UHF uses radiated far-field waves; HF uses near-field magnetic coupling', 'UHF tags have batteries', 'HF uses higher frequency', 'HF tags use backscatter'], correct: 0, sol: 'Range depends on how the reader powers the tag.' },
    { q: 'Why does the UHF reader keep sending a continuous wave during the tag reply?', choices: ['The tag can only reflect it, and needs it for power', 'To jam other readers', 'To send the next query', 'To synchronise the tag oscillator'], correct: 0, sol: 'Backscatter = modulated reflection of the reader\'s CW.' },
    { q: 'In EPC Gen2, Query with Q = 3 sets the number of slots to…', choices: ['8', '3', '6', '9'], correct: 0, sol: 'K = 2^Q = 8.' },
    { q: 'What does a Gen2 tag send first in its slot?', choices: ['RN16, a random 16-bit number', 'Its full EPC', 'A NAK', 'QueryRep'], correct: 0, sol: 'RN16 → reader ACKs it → tag sends PC/XPC + EPC + CRC.' },
    { q: 'If the reader allocates far more slots than tags…', choices: ['most slots are empty', 'collisions increase', 'efficiency reaches 100%', 'tags send their EPC twice'], correct: 0, sol: 'Too many slots → empty; too few → collisions.' },
    { q: 'As the number of tags grows with K = N, slot efficiency approaches…', choices: ['1/e ≈ 36.8% from above', '50% from below', '100%', '0'], correct: 0, sol: 'E = (1 − 1/N)^(N−1) → 1/e.' },
    { q: 'In the battery-free light sensor, brighter light…', choices: ['lowers the photoresistor\'s resistance, changing the backscatter', 'charges a battery', 'increases the tag\'s transmit power', 'changes the RN16'], correct: 0, sol: 'The reader infers light from the change in the returned signal.' },
    { q: 'Caraoke counts cars by…', choices: ['counting distinct CFO peaks in the FFT of overlapping replies', 'decoding every toll tag ID', 'running slotted ALOHA on E-ZPass', 'a camera at the intersection'], correct: 0, sol: 'Each tag\'s carrier gives one peak; close CFOs can merge.' },
    { q: 'Why do E-ZPass replies collide at a Caraoke roadside reader?', choices: ['Its beam covers many cars and every tag replies immediately', 'E-ZPass uses query trees', 'The tags are passive', 'RN16 values repeat'], correct: 0, sol: 'Toll booths use a narrow one-lane beam; roadside readers do not.' },
    { q: 'Caraoke may undercount when…', choices: ['two tags have nearly the same carrier frequency', 'tags are active', 'the reader is on a pole', 'cars are parked'], correct: 0, sol: 'Their peaks merge into one.' },
  ]));
  add('rfid-open', 'rfid', 'open', 'RFID design questions', R => R.pick([
    { q: 'Compare passive LF/HF and passive UHF RFID: how the tag is powered, how it replies, and what limits read range.', sol: 'LF/HF: reader coil AC → magnetic field → induced voltage in the tag coil (near-field). Reply by load modulation: switching loads changes the reader coil current via mutual inductance. Range a few cm, limited by coil alignment and the fast-decaying field. UHF: radiated far-field wave powers the tag via its antenna\'s harvester; reply by backscatter, switching the antenna load between two reflection states while the reader sends CW. Range a few metres.' },
    { q: 'Derive the slot count that maximises EPC Gen2 slot efficiency and the resulting efficiency for large N. Why can\'t a real reader always use it?', sol: 'p = 1/K. E = Np(1−p)^(N−1). dE/dp = N(1−p)^(N−2)(1−Np) = 0 → p = 1/N → K = N. E = (1−1/N)^(N−1) → 1/e ≈ 36.8%. Real readers don\'t know N exactly and Gen2 only allows K = 2^Q, so they pick a power of two near the estimate (and adapt between rounds).' },
    { q: 'Explain how Caraoke counts vehicles from overlapping toll-tag replies without decoding them, and one limitation.', sol: 'Each active E-ZPass tag replies on its own oscillator-generated carrier with on-off keying; replies overlap because the roadside reader covers many cars and tags reply immediately. Overlapping bits are unreadable, but an FFT shows one main peak per tag at its CFO (tag − reader frequency), so counting distinct peaks estimates the number of tags. Limitation: tags with nearly equal CFOs merge into one peak (undercount); only cars with compatible tags are counted.' },
  ]));

  // ================= CLOUD & ON-DEVICE AI (L19–L20) =================
  add('ai-datarate', 'ai', 'num', 'Raw sensor data rate', R => {
    const fs = R.pick([50, 100, 200, 400]), ax = R.pick([1, 3, 6]), B = R.pick([1, 2, 4]), n = R.pick([1, 100, 1000, 5000]);
    const r = fs * ax * B * n / 1000;
    return { q: `${n === 1 ? 'A wearable' : `<b>${n}</b> wearables each`} sample${n === 1 ? 's' : ''} a motion sensor at <b>${fs} samples/s</b> with <b>${ax}</b> axis value(s) per sample, <b>${B} B</b> per value. What total raw data rate is produced?`, ans: r, unit: 'kB/s',
      sol: `Per device: ${fs} × ${ax} × ${B} B = ${fs * ax * B} B/s. × ${n} = ${fs * ax * B * n} B/s = <b>${f(r, 4)} kB/s</b>. (Slide: 100 × 3 × 2 = 600 B/s; 1,000 devices → 600 kB/s.)` };
  });
  add('ai-layer-ops', 'ai', 'num', 'Operations in a dense layer', R => {
    const T = R.pick([0.25, 0.5, 1]), fs = R.pick([50, 100]), ax = 3, out = R.pick([16, 32, 64, 128]);
    const inp = T * fs * ax, ops = inp * out;
    return { q: `A gesture model takes a <b>${T} s</b> window at <b>${fs} Hz</b> of 3-axis acceleration, flattened into one input vector. Its first dense layer has <b>${out}</b> outputs. How many multiply–accumulate operations does that layer need per window?`, ans: ops,
      sol: `Input length = ${T} × ${fs} × 3 = ${inp}. Weights = ${out} × ${inp}. Operations = <b>${ops}</b>. (Slide: 64 × 150 = 9,600.)` };
  });
  add('ai-battery', 'ai', 'num', 'Battery life from average power', R => {
    const V = R.pick([3.0, 3.7, 3.8]), mAh = R.pick([110, 170, 180, 220, 300]), A = R.pick([10, 20, 30, 50]), d = R.pick([0.5, 1, 2, 5]), S = R.pick([0.1, 0.2, 0.5]);
    const Wh = V * mAh / 1000, P = d / 100 * A + (1 - d / 100) * S, days = Wh / (P / 1000) / 24;
    return { q: `A wearable has a <b>${V} V, ${mAh} mAh</b> battery. It draws <b>${A} mW</b> while sensing/inferring/transmitting for <b>${d}%</b> of the time and <b>${S} mW</b> the rest of the time. Roughly how many days does it last per charge?`, ans: days, unit: 'days',
      sol: `Energy = ${V} × ${mAh / 1000} Ah = ${f(Wh, 4)} Wh. Average power = ${d / 100} × ${A} + ${f(1 - d / 100, 4)} × ${S} = ${f(P, 4)} mW. Time = ${f(Wh, 4)} / ${f(P / 1000, 6)} W = ${f(Wh / (P / 1000), 4)} h = <b>${f(days, 3)} days</b>.` };
  });
  add('ai-int8-code', 'ai', 'num', 'int8 code for a weight', R => {
    const a = R.pick([0.635, 1.27, 2.54, 0.254]), sc = a / 127;
    const w = +(R.ri(-120, 120) * sc + R.pick([-0.4, -0.3, 0.2, 0.3, 0.45]) * sc).toFixed(4);
    const code = Math.max(-127, Math.min(127, Math.round(w / sc)));
    return { q: `Symmetric int8 quantization maps [−a, a] onto codes −127…127 with zero point 0. The largest |weight| in the layer is <b>a = ${a}</b>. What integer code stores the weight <b>${w}</b>?`, ans: code, abs: 0.5,
      sol: `Scale = a/127 = ${a}/127 = ${f(sc, 5)}. w/scale = ${w}/${f(sc, 5)} = ${f(w / sc, 3)} → round → <b>${code}</b>. Represented value ${code} × ${f(sc, 5)} = ${f(code * sc, 5)}, error ${f(Math.abs(w - code * sc), 5)}.` };
  });
  add('ai-int8-error', 'ai', 'num', 'Quantization error', R => {
    const sc = R.pick([0.01, 0.02, 0.005, 0.05]), w = +(R.ri(3, 90) * sc + R.pick([0.13, 0.27, 0.36, 0.42, 0.61, 0.74]) * sc).toFixed(5);
    const code = Math.round(w / sc), err = Math.abs(w - code * sc);
    return { q: `int8 quantization with <b>scale ${sc}</b> and zero point 0. What is the absolute error when the FP32 weight <b>${w}</b> is stored and dequantized?`, ans: err, tol: 0.01, abs: 1e-7,
      sol: `${w} ÷ ${sc} = ${f(w / sc, 4)} → code ${code} → ${code} × ${sc} = ${f(code * sc, 5)}. Error = |${w} − ${f(code * sc, 5)}| = <b>${f(err, 5)}</b> (never more than scale/2 = ${sc / 2}). Slide: 0.063 → 6 → 0.060, error 0.003.` };
  });
  add('ai-model-size', 'ai', 'num', 'Model size after quantization', R => {
    const n = R.pick([50, 100, 250, 400, 1000]) * 1000, b = R.pick([8, 4, 16]);
    const kb = n * b / 8 / 1000;
    return { q: `A model has <b>${n.toLocaleString('en-US')}</b> weights stored as FP32. What is the weight storage after quantizing every weight to <b>${b} bits</b>, ignoring scale and metadata? (1 kB = 1000 B)`, ans: kb, unit: 'kB',
      sol: `FP32 = ${n} × 4 B = ${n * 4 / 1000} kB. ${b}-bit = ${n} × ${b}/8 B = <b>${f(kb, 4)} kB</b> (${32 / b}× smaller). Slide: 100,000 weights → 400 kB vs 100 kB.` };
  });
  add('ai-prune', 'ai', 'num', 'Magnitude pruning', R => {
    const w = Array.from({ length: 8 }, () => +((R.pick([-1, 1])) * R.ri(1, 50) / 100).toFixed(2));
    const t = R.pick([0.05, 0.1, 0.15, 0.2]);
    const z = w.filter(x => Math.abs(x) < t).length;
    return { q: `Weight pruning with rule <b>|w| &lt; ${t} → 0</b> is applied to: ${w.join(', ')}. How many weights become zero?`, ans: z, abs: 0.5,
      sol: `Weights with |w| < ${t}: ${w.filter(x => Math.abs(x) < t).join(', ') || 'none'} → <b>${z}</b>. The dense array still has 8 positions; sparse storage would keep ${8 - z} values plus their positions.` };
  });
  add('ai-struct-prune', 'ai', 'num', 'Structured pruning', R => {
    const o = R.ri(4, 64), i = R.ri(8, 150), k = R.ri(1, Math.max(1, Math.floor(o / 3)));
    return { q: `A dense layer has <b>${o}</b> outputs and <b>${i}</b> inputs. Structured pruning removes <b>${k}</b> whole output neuron(s). How many weights remain in this layer?`, ans: (o - k) * i,
      sol: `Before: ${o} × ${i} = ${o * i}. After: (${o} − ${k}) × ${i} = <b>${(o - k) * i}</b>. The next layer also loses ${k} input column(s). Slide: 3 × 4 = 12 → 2 × 4 = 8.` };
  });
  add('ai-window', 'ai', 'num', 'Model input window', R => {
    const T = R.pick([0.25, 0.5, 0.8, 1, 2]), fs = R.pick([25, 50, 100, 200]);
    return { q: `A TinyML model expects a <b>${T} s</b> window of 3-axis acceleration resampled to <b>${fs} Hz</b>. How many rows does the input tensor have (it is rows × 3)?`, ans: T * fs,
      sol: `${T} s × ${fs} samples/s = <b>${T * fs}</b> rows → ${T * fs} × 3 input. Slide: 0.50 s × 100 = 50 → 50 × 3.` };
  });
  add('ai-fedavg', 'ai', 'num', 'FedAvg weighted average', R => {
    const k = R.pick([2, 3]);
    const cl = Array.from({ length: k }, (_, i) => ({ n: R.pick([10, 20, 30, 40, 50, 60, 80, 100]), w: +(R.ri(-50, 90) / 100).toFixed(2), name: 'ABC'[i] }));
    const N = cl.reduce((s, c) => s + c.n, 0), avg = cl.reduce((s, c) => s + c.n * c.w, 0) / N;
    return { q: `Federated averaging. ${cl.map(c => `Client ${c.name} has <b>${c.n}</b> training windows and reports weight <b>${c.w}</b>`).join('; ')}. What is the shared weight after FedAvg?`, ans: avg, abs: 0.002,
      sol: `n = ${N}. w = ${cl.map(c => `(${c.n}/${N})·${c.w}`).join(' + ')} = <b>${f(avg, 4)}</b>. Clients with more examples contribute more.` };
  });
  add('ai-fd-teacher', 'ai', 'num', 'Federated distillation teacher score', R => {
    const mk = () => { const w = R.ri(55, 90), s = R.ri(0, 100 - w); return [s, w, 100 - w - s]; };
    const a1 = mk(), a2 = mk(), b = mk();
    const sa = a1.map((x, j) => (x + a2[j]) / 2), te = sa.map((x, j) => (x + b[j]) / 2);
    return { q: `Federated distillation, activity <b>Walking</b> (scores in Still, Walking, Running order, %). Watch A has two Walking examples with outputs (${a1.join(', ')}) and (${a2.join(', ')}). Watch B's Walking summary is (${b.join(', ')}). The server averages the two watches' summaries. What <b>Walking</b> score (%) does the teacher target for watch C contain?`, ans: te[1], unit: '%',
      sol: `A's summary = mean of its examples = (${sa.map(x => f(x, 2)).join(', ')}). Teacher = (A + B)/2 = (${te.map(x => f(x, 2)).join(', ')}). Walking = <b>${f(te[1], 3)}%</b>.` };
  });
  add('ai-sl-traffic', 'ai', 'num', 'Split learning traffic per step', R => {
    const B = R.pick([8, 16, 32, 64]), a = R.pick([32, 64, 128, 256]), q = R.pick([1, 2, 4]);
    const kb = 2 * B * a * q / 1000;
    return { q: `Split learning. Each training step uses a minibatch of <b>${B}</b> samples; the cut layer outputs <b>${a}</b> values per sample, each stored in <b>${q} B</b>. The gradient at the cut is the same size as the activations. How much data crosses the link per training step (both directions)? (1 kB = 1000 B)`, ans: kb, unit: 'kB',
      sol: `Activations up: ${B} × ${a} × ${q} = ${B * a * q} B. Gradients down: the same. Total = <b>${f(kb, 4)} kB</b> per step. SL size is set by activation size × batch size and it is sent every step; FL sends #parameters, usually after several steps.` };
  });
  add('ai-concepts', 'ai', 'mcq', 'TinyML concepts (L19)', R => R.pick([
    { q: 'A smart camera must run video analysis with a model larger than it can hold. Where should inference run?', choices: ['In the cloud: send sensor data and wait for the result', 'On the device', 'On the device with event upload', 'In the BLE controller'], correct: 0, sol: 'Cloud inference fits when the model is larger than the device can run.' },
    { q: 'A voice control must respond even when offline. Placement?', choices: ['On-device inference', 'Cloud inference', 'Split learning', 'Federated distillation'], correct: 0, sol: 'On-device inference works without connectivity.' },
    { q: 'The TinyML design target for always-on sensing is about…', choices: ['1 mW average', '1 W average', '100 mW average', '1 µW peak'], correct: 0, sol: 'About 1 mW on average; short active periods can draw tens of mW.' },
    { q: 'In TinyML, which memory stores the model and firmware?', choices: ['Flash', 'RAM', 'The tensor arena', 'The input tensor'], correct: 0, sol: 'Flash: model + firmware. RAM: current input and intermediate results.' },
    { q: 'Which compression method trains a small model on a larger model\'s outputs?', choices: ['Knowledge distillation', 'Quantization', 'Weight pruning', 'Structured pruning'], correct: 0, sol: 'A student learns from the teacher\'s soft targets.' },
    { q: 'Weight pruning sets half the weights to zero. The dense weight array…', choices: ['still has the same number of positions', 'halves in size automatically', 'loses its zero point', 'must be retrained in int4'], correct: 0, sol: 'Zeros still take space; only sparse storage (with recorded positions) and runtime support save memory.' },
    { q: 'Why might structured pruning suit an MCU better than weight pruning?', choices: ['A smaller dense layer schedules fewer operations on any runtime', 'It needs sparse kernels', 'It increases precision', 'It removes the need for flash'], correct: 0, sol: 'Removing whole neurons gives a genuinely smaller dense layer.' },
    { q: 'When should you use quantization-aware training?', choices: ['When converting the trained model to int8 hurts detection quality', 'Always before training', 'Only for cloud GPUs', 'When the model is too small'], correct: 0, sol: 'QAT simulates int8 rounding/clipping during training while keeping full-precision updates.' },
    { q: 'In the adaptive-precision study, which method had the best accuracy-energy balance?', choices: ['Adaptive precision (92.77%, 0.47 mJ)', 'FP32 (93.23%, 1.07 mJ)', 'Uniform INT4 (87.97%, 0.45 mJ)', 'INT8 QAT (92.43%, 0.58 mJ)'], correct: 0, sol: 'Adaptive keeps accuracy close to FP32 with near-INT4 energy.' },
    { q: 'Which tool converts a trained model to a .tflite file?', choices: ['TensorFlow Lite converter (on the computer)', 'LiteRT for Microcontrollers (on the MCU)', 'The BLE stack', 'The bootloader'], correct: 0, sol: 'Converter on the computer; LiteRT Micro interpreter runs it on the MCU.' },
    { q: 'Which interpreter step happens once at startup, not per window?', choices: ['Allocate tensor memory', 'Fill the input tensor', 'Invoke the model', 'Read the output tensor'], correct: 0, sol: 'Startup: create interpreter, allocate tensors. Per window: fill input, invoke, read output.' },
    { q: 'Raising the double-tap threshold from 0.90 to 0.97 will mostly…', choices: ['increase missed taps and reduce false alerts', 'reduce missed taps and false alerts', 'increase false alerts', 'change the model weights'], correct: 0, sol: 'A higher threshold rejects more real taps but fewer false triggers. Tune on validation data.' },
  ]));
  add('ai-learning', 'ai', 'mcq', 'Learning across devices (L20)', R => R.pick([
    { q: 'In federated learning, what do clients upload?', choices: ['Updated model weights', 'Raw sensor recordings', 'Cut-layer activations', 'Per-class score summaries'], correct: 0, sol: 'FL: local training, then weight updates are averaged on the server.' },
    { q: 'In FedAvg, a client\'s contribution is proportional to…', choices: ['its number of training examples', 'its model accuracy', 'its battery level', 'the number of classes it sees'], correct: 0, sol: 'Weighted by sample count: 20 vs 80 windows → 20% vs 80%.' },
    { q: 'Why can many local steps per round hurt FL?', choices: ['Updates diverge on non-IID data', 'They increase upload size', 'They require labels on the server', 'They break FedAvg weighting'], correct: 0, sol: 'Fewer rounds, but each client drifts towards its own data mix.' },
    { q: 'What does a federated distillation device send?', choices: ['Average class scores per true label', 'All model weights', 'Gradients at the cut', 'Encrypted raw examples'], correct: 0, sol: 'Per-activity summaries of output scores; the server combines them into teacher targets.' },
    { q: 'In the lecture\'s experiment, compared with FL, FD…', choices: ['sent fewer bits but had lower test accuracy', 'sent more bits and had higher accuracy', 'had identical accuracy', 'needed the server to hold labels'], correct: 0, sol: 'FD saves traffic at some cost in accuracy.' },
    { q: 'In split learning, what does the server send back to the device?', choices: ['The gradient at the cut layer', 'The full model', 'Teacher scores every step', 'Raw labels'], correct: 0, sol: 'Device sends cut activations; server computes loss and returns the gradient at the cut.' },
    { q: 'Which party needs the activity labels in (basic) split learning?', choices: ['The server', 'Only the device', 'Neither', 'A third party'], correct: 0, sol: 'The server computes the loss on the later layers.' },
    { q: 'Split learning fits best when…', choices: ['devices cannot train the full model and the link supports frequent exchanges', 'devices can train the full model and links are poor', 'models have different output labels', 'there is no server'], correct: 0, sol: 'SL offloads later layers but exchanges every minibatch.' },
    { q: 'In parallel split learning with average pooling, a straggler…', choices: ['is skipped and ready devices\' same-label features are averaged', 'stalls every step', 'has its features concatenated as zeros', 'becomes the teacher'], correct: 0, sol: 'Average A and C if B is late. Frequent skips can under-represent B\'s activities.' },
    { q: 'Gboard\'s 2026 deployment trains on…', choices: ['encrypted examples inside a trusted execution environment', 'local updates only, as before', 'split models with a cut layer', 'public data only'], correct: 0, sol: 'Confidential federated learning: encrypted examples, TEE-isolated training.' },
    { q: 'What sets the message size in split learning?', choices: ['Activation size and batch size', 'Number of model parameters', 'Number of classes only', 'Battery capacity'], correct: 0, sol: 'FL: #parameters. SL: activation size × batch size.' },
  ]));
  add('ai-open', 'ai', 'open', 'Design: on-device AI system', R => R.pick([
    { q: 'A fleet of 1,000 smartwatches must detect double taps and keep a cloud log of detections. Argue where inference should run, and describe the deployment pipeline from trained model to vibration.', sol: 'Local inference + event upload: raw accelerometer data would be 600 kB/s across the fleet and the watch must respond instantly and offline; send only detections. Pipeline: train (3 classes) → compress (int8/QAT, pruning) → convert to .tflite → embed in firmware and flash → on device: read sensor, form 50 × 3 window (same preprocessing), interpreter (create, allocate, fill, invoke, read) → threshold (e.g. 0.90) → vibrate. Check flash, RAM, operator support, latency budget and average power.' },
    { q: 'Compare federated learning, federated distillation and split learning for training an activity model across watches. Which would you choose for small MCUs on a slow BLE link, and why?', sol: 'FL sends model weights after several local steps; needs the device to train the full model. FD sends tiny per-class score summaries; least traffic, lower accuracy in the lecture\'s experiment, each device has its own model. SL sends activations + gradients every minibatch; device trains only early layers, but needs frequent exchanges and the server needs labels. On a slow BLE link with small MCUs: FD (or FL with a small model and many local steps) because SL\'s per-step exchanges suit a link that supports frequent traffic. Mention non-IID drift and stragglers.' },
    { q: 'Explain how a model with 100,000 FP32 weights could be made to fit on a PineTime (512 kB flash, 64 kB RAM), and what you would check after each step.', sol: 'FP32 = 400 kB: too big alongside firmware. int8 quantization → 100 kB (check accuracy; use QAT if it drops). Structured pruning to shrink layers (check accuracy and measured energy). Distillation into a smaller student (check student accuracy, resources). Then check operator support in LiteRT Micro, flash for model + firmware, RAM for input + intermediate tensors, latency vs the 50 ms budget, and average power vs battery life.' },
  ]));

  window.CIOT_QUESTIONS = Q;
})();
