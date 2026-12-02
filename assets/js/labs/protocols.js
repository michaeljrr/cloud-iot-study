/* Protocol labs: QoS flows, topic matcher, broker sim, MQTT header, CoAP header */
(function () {
  const { $, $$, h, s, bind, num, hex2, toBin, cssVar } = CIOT;

  // ---------- QoS sequence diagrams ----------
  function qosSteps(qos, fault) {
    const S = 'S', R = 'R';
    const st = [];
    let delivered = 0;
    if (qos === 0) {
      st.push({ from: S, label: 'PUBLISH (QoS 0)', lost: fault === 'msg' });
      if (fault !== 'msg') { delivered++; st.push({ note: 'Receiver delivers the message' }); }
      else st.push({ note: 'Lost, and nobody retries' });
      return { st, delivered, verdict: 'At most once: delivered ' + delivered + '×' };
    }
    if (qos === 1) {
      if (fault === 'msg') {
        st.push({ from: S, label: 'PUBLISH id=7', lost: true }); st.push({ note: 'Sender times out (no PUBACK)' });
        st.push({ from: S, label: 'PUBLISH id=7 DUP=1' }); delivered++; st.push({ note: 'Receiver delivers' });
        st.push({ from: R, label: 'PUBACK id=7' });
      } else if (fault === 'ack') {
        st.push({ from: S, label: 'PUBLISH id=7' }); delivered++; st.push({ note: 'Receiver delivers' });
        st.push({ from: R, label: 'PUBACK id=7', lost: true }); st.push({ note: 'Sender times out (no PUBACK)' });
        st.push({ from: S, label: 'PUBLISH id=7 DUP=1' }); delivered++; st.push({ note: 'Receiver delivers AGAIN (duplicate)' });
        st.push({ from: R, label: 'PUBACK id=7' });
      } else {
        st.push({ from: S, label: 'PUBLISH id=7' }); delivered++; st.push({ note: 'Receiver delivers, ownership transfers on PUBACK' });
        st.push({ from: R, label: 'PUBACK id=7' });
      }
      return { st, delivered, verdict: `At least once: delivered ${delivered}×${delivered > 1 ? ' (duplicate!)' : ''}` };
    }
    // QoS 2
    if (fault === 'msg') { st.push({ from: S, label: 'PUBLISH id=9', lost: true }); st.push({ note: 'Timeout' }); st.push({ from: S, label: 'PUBLISH id=9 DUP=1' }); }
    else st.push({ from: S, label: 'PUBLISH id=9' });
    st.push({ note: 'Receiver stores packet id 9 (and the message)' });
    if (fault === 'ack') {
      st.push({ from: R, label: 'PUBREC id=9', lost: true }); st.push({ note: 'Timeout' });
      st.push({ from: S, label: 'PUBLISH id=9 DUP=1' }); st.push({ note: 'id 9 already stored, so not delivered twice' });
    }
    st.push({ from: R, label: 'PUBREC id=9' });
    if (fault === 'rel') { st.push({ from: S, label: 'PUBREL id=9', lost: true }); st.push({ note: 'Timeout' }); }
    st.push({ from: S, label: 'PUBREL id=9' });
    delivered = 1; st.push({ note: 'Receiver delivers once, discards id 9' });
    if (fault === 'comp') { st.push({ from: R, label: 'PUBCOMP id=9', lost: true }); st.push({ note: 'Timeout' }); st.push({ from: S, label: 'PUBREL id=9 (resent)' }); st.push({ note: 'id unknown, so just confirm' }); }
    st.push({ from: R, label: 'PUBCOMP id=9' });
    return { st, delivered, verdict: 'Exactly once: delivered 1× (the 4-way handshake removes duplicates)' };
  }
  function drawQos() {
    const qos = +$('#q-qos').value, fault = $('#q-fault').value;
    const { st, verdict } = qosSteps(qos, fault);
    const W = 560, rowH = 30, H = 50 + st.length * rowH;
    const xs = 110, xr = 450;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    const fg = cssVar('--text'), bad = cssVar('--bad'), muted = cssVar('--muted'), acc = cssVar('--accent');
    svg.append(s('defs', null, s('marker', { id: 'qa', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, s('path', { d: 'M0,0L10,5L0,10z', fill: fg })),
      s('marker', { id: 'qb', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, s('path', { d: 'M0,0L10,5L0,10z', fill: bad }))));
    svg.append(s('text', { x: xs, y: 18, 'text-anchor': 'middle', 'font-weight': 700 }, 'Sender'), s('text', { x: xr, y: 18, 'text-anchor': 'middle', 'font-weight': 700 }, 'Receiver'));
    svg.append(s('line', { x1: xs, x2: xs, y1: 26, y2: H - 4, stroke: muted }), s('line', { x1: xr, x2: xr, y1: 26, y2: H - 4, stroke: muted }));
    st.forEach((p, i) => {
      const y = 46 + i * rowH;
      if (p.note) { svg.append(s('text', { x: (xs + xr) / 2, y: y + 4, 'text-anchor': 'middle', 'font-size': 11, fill: muted, 'font-style': 'italic' }, p.note)); return; }
      const a = p.from === 'S' ? xs : xr, b = p.from === 'S' ? xr : xs;
      const end = p.lost ? a + (b - a) * 0.6 : b;
      svg.append(s('line', { x1: a, x2: end, y1: y, y2: y, stroke: p.lost ? bad : fg, 'stroke-width': 1.6, 'marker-end': p.lost ? null : 'url(#qa)', 'stroke-dasharray': p.lost ? '5 3' : null }));
      if (p.lost) svg.append(s('text', { x: end + 4, y: y + 5, fill: bad, 'font-weight': 700 }, '✕'));
      svg.append(s('text', { x: (a + b) / 2, y: y - 5, 'text-anchor': 'middle', 'font-size': 12, fill: p.lost ? bad : acc }, p.label));
    });
    const box = $('#q-diagram'); box.innerHTML = ''; const wrap = h('div', { class: 'chart' }); wrap.append(svg); box.append(wrap);
    CIOT.remember(box, drawQos);
    $('#q-out').innerHTML = `<b>${verdict}</b>. ${qos === 1 ? 'QoS 1 cannot tell a lost PUBLISH from a lost PUBACK, so it resends and the receiver may deliver twice. Applications should be idempotent.' : qos === 2 ? 'Packet-id state at the receiver (stored until PUBREL) makes the retry harmless. The cost is 4 packets per message and state at both ends.' : 'Cheapest: 1 packet, no state. Use it for frequent telemetry where the next reading replaces a lost one.'}`;
  }
  bind($('#lab-qos'), drawQos);

  // ---------- topic matching ----------
  function validFilter(f) {
    const lv = f.split('/');
    for (let i = 0; i < lv.length; i++) {
      if (lv[i].includes('#') && (lv[i] !== '#' || i !== lv.length - 1)) return '“#” must be a whole level and the last level';
      if (lv[i].includes('+') && lv[i] !== '+') return '“+” must occupy a whole level';
    }
    if (f === '') return 'empty filter';
    return null;
  }
  function matches(filter, topic) {
    const f = filter.split('/'), t = topic.split('/');
    if (topic.startsWith('$') && (f[0] === '#' || f[0] === '+')) return false;
    for (let i = 0; i < f.length; i++) {
      if (f[i] === '#') return true;
      if (i >= t.length) return false;
      if (f[i] !== '+' && f[i] !== t[i]) return false;
    }
    return f.length === t.length;
  }
  CIOT.mqttMatches = matches;
  bind($('#lab-topic'), () => {
    const f = $('#t-filter').value.trim();
    const err = validFilter(f);
    const topics = $('#t-topics').value.split('\n').map(x => x.trim()).filter(Boolean);
    let html = err ? `<div class="bad-text">Invalid filter: ${err}</div>` : '';
    if (f.startsWith('/')) html += '<div class="small">⚠ A leading “/” creates an empty first level, which the slides discourage.</div>';
    html += '<table><tr><th>Topic</th><th>Match?</th><th>Why</th></tr>' + topics.map(t => {
      if (/[+#]/.test(t)) return `<tr><td class="mono">${t}</td><td class="bad-text">invalid</td><td>Wildcards are not allowed in publish topics</td></tr>`;
      const m = !err && matches(f, t);
      const why = m ? (f.includes('#') ? '“#” swallows the remaining levels' : f.includes('+') ? 'each “+” matched exactly one level' : 'exact match')
        : (t.split('/').length !== f.split('/').length && !f.includes('#') ? `level count differs (${t.split('/').length} vs ${f.split('/').length})` : 'a literal level differs');
      return `<tr><td class="mono">${t}</td><td class="${m ? 'good-text' : 'bad-text'}">${m ? 'yes' : 'no'}</td><td class="small">${why}</td></tr>`;
    }).join('') + '</table>';
    $('#t-out').innerHTML = html;
  });

  // ---------- broker simulator ----------
  let B;
  function resetBroker() {
    B = { clients: { A: { conn: true, subs: [], will: null }, B: { conn: true, subs: [], will: null }, C: { conn: true, subs: [], will: null } }, retained: {}, log: [] };
  }
  resetBroker();
  function log(msg, cls) { B.log.push(`<div class="${cls || ''}">${msg}</div>`); }
  function deliver(topic, payload, retainFlag, fromWill) {
    let n = 0;
    for (const [id, c] of Object.entries(B.clients)) {
      if (!c.conn) continue;
      if (c.subs.some(f => matches(f, topic))) { log(`&nbsp;&nbsp;→ ${id} receives <b>${topic}</b> = "${payload}"${fromWill ? ' (Last Will)' : ''}`, 'good-text'); n++; }
    }
    if (!n) log('&nbsp;&nbsp;(no connected subscriber matched)', 'muted');
  }
  function brokerAct(act) {
    const id = $('#b-client').value, topic = $('#b-topic').value.trim(), payload = $('#b-payload').value, retain = $('#b-retain').checked;
    const c = B.clients[id];
    if (act === 'reset') { resetBroker(); log('Broker reset. A, B, C connected with no subscriptions.'); }
    else if (act === 'pub') {
      if (!c.conn) log(`${id} is not connected and can't publish`, 'bad-text');
      else if (/[+#]/.test(topic)) log('Publish topics cannot contain wildcards', 'bad-text');
      else {
        log(`${id} PUBLISH ${topic} "${payload}"${retain ? ' [retain]' : ''}`);
        if (retain) {
          if (payload === '') { delete B.retained[topic]; log('&nbsp;&nbsp;Empty retained payload, so the broker <b>clears</b> the retained message', 'muted'); }
          else B.retained[topic] = payload;
        }
        if (payload !== '' || !retain) deliver(topic, payload);
      }
    } else if (act === 'sub') {
      if (!c.conn) { log(`${id} is not connected`, 'bad-text'); }
      else if (validFilter(topic)) log('Invalid filter: ' + validFilter(topic), 'bad-text');
      else {
        if (!c.subs.includes(topic)) c.subs.push(topic);
        log(`${id} SUBSCRIBE ${topic}`);
        const hits = Object.entries(B.retained).filter(([t]) => matches(topic, t));
        hits.forEach(([t, p]) => log(`&nbsp;&nbsp;→ ${id} immediately gets retained <b>${t}</b> = "${p}"`, 'good-text'));
        if (!hits.length) log('&nbsp;&nbsp;(no retained messages match)', 'muted');
      }
    } else if (act === 'will') {
      c.conn = true; c.subs = []; c.will = { topic, payload, retain };
      log(`${id} CONNECT with Will: ${topic} = "${payload}"${retain ? ' [retain]' : ''}. Clean session, so earlier subscriptions are dropped.`);
    } else if (act === 'disc') {
      if (!c.conn) log(`${id} already offline`, 'muted');
      else { c.conn = false; c.subs = []; log(`${id} DISCONNECT (clean). The broker <b>discards</b> its Will and does not publish it.`); c.will = null; }
    } else if (act === 'drop') {
      if (!c.conn) log(`${id} already offline`, 'muted');
      else {
        c.conn = false; c.subs = [];
        log(`${id} connection lost (keep-alive timeout)`, 'bad-text');
        if (c.will) {
          log(`Broker publishes ${id}'s Last Will: ${c.will.topic} = "${c.will.payload}"`);
          if (c.will.retain) B.retained[c.will.topic] = c.will.payload;
          deliver(c.will.topic, c.will.payload, false, true); c.will = null;
        } else log('&nbsp;&nbsp;No Will was set, so nothing is published', 'muted');
      }
    } else if (act === 'conn') {
      if (c.conn) log(`${id} already connected`, 'muted'); else { c.conn = true; c.will = null; log(`${id} CONNECT (no Will)`); }
    }
    renderBroker();
  }
  function renderBroker() {
    const lg = $('#b-log'); lg.innerHTML = B.log.join(''); lg.scrollTop = lg.scrollHeight;
    $('#b-state').innerHTML = Object.entries(B.clients).map(([id, c]) => `<div><b>${id}</b> ${c.conn ? '<span class="good-text">online</span>' : '<span class="bad-text">offline</span>'} · subs: ${c.subs.length ? c.subs.map(x => `<code>${x}</code>`).join(' ') : '—'}${c.will ? ` · will: <code>${c.will.topic}</code>` : ''}</div>`).join('')
      + '<hr><b>Retained store</b>' + (Object.keys(B.retained).length ? Object.entries(B.retained).map(([t, p]) => `<div><code>${t}</code> = "${p}"</div>`).join('') : '<div class="muted">empty</div>');
  }
  $$('#lab-broker [data-act]').forEach(b => b.addEventListener('click', () => brokerAct(b.dataset.act)));
  log('Broker ready. A, B, C connected.'); renderBroker();

  // ---------- MQTT fixed header ----------
  const TYPES = ['Reserved', 'CONNECT', 'CONNACK', 'PUBLISH', 'PUBACK', 'PUBREC', 'PUBREL', 'PUBCOMP', 'SUBSCRIBE', 'SUBACK', 'UNSUBSCRIBE', 'UNSUBACK', 'PINGREQ', 'PINGRESP', 'DISCONNECT', 'AUTH (v5)'];
  const sel = $('#h-type');
  TYPES.forEach((t, i) => sel.append(h('option', { value: i, selected: i === 3 ? true : null }, `${i} ${t}`)));
  bind($('#lab-hdr'), () => {
    const type = +sel.value, dup = $('#h-dup').checked ? 1 : 0, qos = +$('#h-qos').value, ret = $('#h-ret').checked ? 1 : 0;
    let flags = 0, note = '';
    if (type === 3) { flags = (dup << 3) | (qos << 1) | ret; note = `flags = DUP ${dup} · QoS ${toBin(qos, 2)} · RETAIN ${ret}`; }
    else if ([6, 8, 10].includes(type)) { flags = 2; note = 'PUBREL/SUBSCRIBE/UNSUBSCRIBE have fixed flags 0010'; }
    else note = 'flags reserved = 0000 for this type';
    const b1 = (type << 4) | flags;
    let X = Math.max(0, Math.floor(num('#h-len'))); const enc = [];
    do { let d = X % 128; X = Math.floor(X / 128); if (X > 0) d |= 128; enc.push(d); } while (X > 0 && enc.length < 4);
    $('#h-out').innerHTML = `Byte 1 = <span class="v">${toBin(type, 4)} ${toBin(flags, 4)}</span> = 0x${hex2(b1)} (type ${type} ${TYPES[type]} in bits 7–4; ${note})<br>
      Remaining length ${num('#h-len')} → <span class="v">${enc.map(hex2).join(' ')}</span> <span class="badge-extra">Extra</span> (7 data bits per byte, MSB = “more bytes follow”)<br>
      Fixed header on the wire: <span class="v">${[b1, ...enc].map(hex2).join(' ')}</span>`;
  });

  // ---------- CoAP ----------
  const CODES = [[0, 1, 'GET'], [0, 2, 'POST'], [0, 3, 'PUT'], [0, 4, 'DELETE'], [0, 0, 'Empty (empty ACK/RST)'], [2, 1, 'Created'], [2, 2, 'Deleted'], [2, 3, 'Valid'], [2, 4, 'Changed'], [2, 5, 'Content'], [4, 0, 'Bad Request'], [4, 1, 'Unauthorized'], [4, 4, 'Not Found'], [4, 5, 'Method Not Allowed'], [5, 0, 'Internal Server Error'], [5, 3, 'Service Unavailable']];
  const codeSel = $('#co-code');
  CODES.forEach(([c, d, n], i) => codeSel.append(h('option', { value: i }, `${c}.${String(d).padStart(2, '0')} ${n}`)));
  const TYPEN = ['CON', 'NON', 'ACK', 'RST'];
  function coapEnc() {
    const type = +$('#co-type').value, [c, d, name] = CODES[+codeSel.value];
    const mid = parseInt($('#co-mid').value, 16) & 0xffff || 0;
    const tokHex = $('#co-tok').value.replace(/[^0-9a-f]/gi, '');
    const tok = (tokHex.match(/.{1,2}/g) || []).slice(0, 8).map(x => parseInt(x, 16));
    const b0 = (1 << 6) | (type << 4) | tok.length, b1 = (c << 5) | d;
    const bytes = [b0, b1, mid >> 8, mid & 0xff, ...tok];
    $('#co-out').innerHTML = `Byte 0 = Ver <b>01</b> · T <b>${toBin(type, 2)}</b> (${TYPEN[type]}) · TKL <b>${toBin(tok.length, 4)}</b> = 0x${hex2(b0)}<br>
      Byte 1 = Code <b>${toBin(c, 3)} ${toBin(d, 5)}</b> = ${c}.${String(d).padStart(2, '0')} ${name} = 0x${hex2(b1)} (decimal ${b1})<br>
      Bytes 2–3 = Message ID 0x${mid.toString(16).toUpperCase().padStart(4, '0')} (network byte order = big-endian)<br>
      Token = ${tok.length ? tok.map(hex2).join(' ') : '(none)'}<br>
      Header: <span class="v">${bytes.map(hex2).join(' ')}</span> (${bytes.length} bytes, 4 fixed + ${tok.length} token)`;
  }
  bind($('#lab-coap'), () => {
    coapEnc();
    const bytes = ($('#co-hex').value.match(/[0-9a-f]{2}/gi) || []).map(x => parseInt(x, 16));
    if (bytes.length < 4) { $('#co-dec').textContent = 'Need at least 4 bytes.'; return; }
    const ver = bytes[0] >> 6, t = (bytes[0] >> 4) & 3, tkl = bytes[0] & 15, c = bytes[1] >> 5, d = bytes[1] & 31;
    const name = (CODES.find(x => x[0] === c && x[1] === d) || [0, 0, '?'])[2];
    const mid = (bytes[2] << 8) | bytes[3];
    $('#co-dec').innerHTML = `Ver ${ver}${ver !== 1 ? ' <span class="bad-text">(must be 1)</span>' : ''} · Type ${TYPEN[t]} · TKL ${tkl} · Code ${c}.${String(d).padStart(2, '0')} (${name}) · MID 0x${mid.toString(16).toUpperCase().padStart(4, '0')} · Token ${bytes.slice(4, 4 + tkl).map(hex2).join(' ') || '—'}${bytes.length < 4 + tkl ? ' <span class="bad-text">(truncated)</span>' : ''}
      ${t === 2 && c === 2 ? '<br>This is a <b>piggybacked response</b> (an ACK that carries a 2.xx response).' : t === 2 && c === 0 && d === 0 ? '<br>An <b>empty ACK</b>, so a separate response will follow later with the same token.' : ''}`;
  });
})();
