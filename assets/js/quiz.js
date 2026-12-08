/* Question bank page: topic filters, question card, checking, stats, history */
(function () {
  const { $, $$, h, store, PAGES, shuffle, fmt } = CIOT;
  const ALL = window.CIOT_QUESTIONS;
  const R = { ri: (a, b) => a + Math.floor(Math.random() * (b - a + 1)), pick: arr => arr[Math.floor(Math.random() * arr.length)] };
  const title = id => (PAGES.find(p => p.id === id) || {}).short || id;
  const KIND = { num: 'Numeric', text: 'Bits / hex', mcq: 'Multiple choice', open: 'Open' };
  const topics = [...new Set(ALL.map(q => q.topic))].sort((a, b) => PAGES.findIndex(p => p.id === a) - PAGES.findIndex(p => p.id === b));
  let stats = store.get('qstats', {});
  const params = new URLSearchParams(location.search);
  let sel = new Set(params.get('topic') ? params.get('topic').split(',').filter(t => topics.includes(t)) : topics);
  if (!sel.size) sel = new Set(topics);
  if (sel.has('extras') && sel.size === 1) $('#qz-extra').checked = true;
  let session = { n: 0, ok: 0, streak: 0, best: 0 }, cur = null, last = null, history = [], viewing = -1;

  // ----- filters -----
  function drawTopics() {
    const box = $('#topics'); box.innerHTML = '';
    topics.forEach(t => {
      const b = h('button', { class: 'toggle' + (sel.has(t) ? ' on' : ''), 'aria-pressed': sel.has(t) }, title(t), h('span', { class: 'n' }, ALL.filter(q => q.topic === t).length));
      b.onclick = () => { sel.has(t) ? sel.delete(t) : sel.add(t); if (t === 'extras' && sel.has(t)) $('#qz-extra').checked = true; drawTopics(); next(); };
      box.append(b);
    });
  }
  $('#qz-all').onclick = () => { sel = new Set(topics); drawTopics(); next(); };
  $('#qz-none').onclick = () => { sel = new Set(); drawTopics(); next(); };
  ['#qz-kind', '#qz-order', '#qz-extra', '#qz-hw'].forEach(s => $(s).addEventListener('change', next));
  $('#qz-reset').onclick = () => { if (confirm('Reset all question stats?')) { stats = {}; store.set('qstats', stats); drawStats(); } };

  function pool() {
    const k = $('#qz-kind').value;
    return ALL.filter(q => sel.has(q.topic) && (!k || q.kind === k) && ($('#qz-extra').checked || !q.extra) && (!$('#qz-hw').checked || q.hw));
  }
  const score = q => { const s = stats[q.id]; return s ? (s.ok + 1) / (s.n + 2) : 0.5; };
  function pickQ() {
    const all = pool(), p = all.length > 1 ? all.filter(q => q.id !== last) : all;
    if (!p.length) return null;
    if ($('#qz-order').value === 'weak') {
      const sorted = shuffle(p).sort((a, b) => score(a) - score(b));
      return sorted[Math.floor(Math.random() * Math.min(4, sorted.length))];
    }
    return R.pick(p);
  }
  function record(ok) {
    const s = stats[cur.def.id] || { n: 0, ok: 0 };
    s.n++; if (ok) s.ok++;
    stats[cur.def.id] = s; store.set('qstats', stats);
    session.n++; if (ok) { session.ok++; session.streak++; session.best = Math.max(session.best, session.streak); } else session.streak = 0;
    drawSession(); drawStats();
  }
  function drawSession() {
    $('#qz-session').innerHTML = `<span><b>${session.n}</b>answered</span><span><b>${session.n ? Math.round(100 * session.ok / session.n) + '%' : '—'}</b>accuracy</span>
      <span><b>${session.streak}</b>streak${session.best > 1 ? ` (best ${session.best})` : ''}</span><span><b>${pool().length}</b>question types in pool</span>`;
  }
  function drawStats() {
    $('#qz-stats').innerHTML = topics.map(t => {
      const qs = ALL.filter(q => q.topic === t), n = qs.reduce((a, q) => a + (stats[q.id] ? stats[q.id].n : 0), 0), ok = qs.reduce((a, q) => a + (stats[q.id] ? stats[q.id].ok : 0), 0);
      const weak = qs.filter(q => stats[q.id] && stats[q.id].n >= 2 && stats[q.id].ok / stats[q.id].n < 0.6).map(q => q.title);
      const pct = n ? 100 * ok / n : 0, col = !n ? 'var(--border-strong)' : pct >= 80 ? 'var(--good)' : pct >= 60 ? 'var(--warn)' : 'var(--bad)';
      return `<div class="topic-bar"><span class="name">${title(t)}</span><div class="track"><div style="width:${n ? Math.max(4, pct) : 0}%;background:${col}"></div></div><span class="num">${n ? `${Math.round(pct)}% of ${n}` : 'not tried'}</span>${weak.length ? `<span class="weak">Weak: ${weak.join(', ')}</span>` : ''}</div>`;
    }).join('');
  }

  // ----- checking -----
  const norm = s => String(s).replace(/0x/gi, '').replace(/[\s,]/g, '').toUpperCase();
  function check(inst, raw) {
    if (inst.def.kind === 'num') {
      const v = parseFloat(String(raw).replace(/,/g, '').replace(/×10\^/, 'e').replace(/x10\^/i, 'e'));
      if (!Number.isFinite(v)) return null;
      const g = inst.g, tol = g.tol ?? 0.02;
      return g.abs !== undefined ? Math.abs(v - g.ans) <= g.abs : Math.abs(v - g.ans) <= Math.max(tol * Math.abs(g.ans), 1e-9);
    }
    const t = norm(raw); if (!t) return null;
    return [inst.g.ans, ...(inst.g.alt || [])].some(a => norm(a) === t);
  }
  function make(def) { return def ? { def, g: def.gen(R), done: false, result: null, input: '', choice: null, order: null, showSol: false } : null; }
  function next() {
    if (viewing >= 0) { viewing = -1; }
    if (cur) history.push(cur);
    if (history.length > 50) history.shift();
    const d = pickQ(); last = d && d.id; cur = make(d); render(); drawSession();
  }
  function regen() { if (cur && viewing < 0) { cur = make(cur.def); render(); } }
  function prev() {
    if (!history.length) return;
    viewing = viewing < 0 ? history.length - 1 : Math.max(0, viewing - 1);
    render();
  }
  function forward() {
    if (viewing < 0) return;
    viewing = viewing >= history.length - 1 ? -1 : viewing + 1;
    render();
  }

  function render() {
    const area = $('#qz-area'); area.innerHTML = '';
    const inst = viewing >= 0 ? history[viewing] : cur;
    const ro = viewing >= 0;
    if (!inst) { area.append(h('div', { class: 'card' }, h('b', null, 'No questions match these filters. '), 'Pick at least one topic, or relax the type filter.')); return; }
    const { def, g } = inst;
    const s = stats[def.id];
    const card = h('div', { class: 'q-card' });
    card.append(h('div', { class: 'q-head' },
      h('span', { class: 'tag' }, title(def.topic)), h('span', { class: 'tag kind' }, KIND[def.kind]),
      def.hw ? h('span', { class: 'tag kind' }, 'HW1') : null, def.extra ? h('span', { class: 'badge-extra', style: 'margin-left:0' }, 'Extra') : null,
      h('span', { class: 'hist' }, ro ? `Previous question (${history.length - viewing} back)` : s ? `${s.ok}/${s.n} correct so far` : 'New question type')));
    const body = h('div', { class: 'q-body' }, h('h3', null, def.title), h('div', { class: 'q-text', html: g.q }));
    card.append(body);
    const sol = h('div', { class: 'solution', html: `<span class="label">Worked solution</span>${g.sol}` });
    sol.hidden = !(inst.done || inst.showSol);
    const fb = h('div');
    const showFb = () => {
      fb.innerHTML = '';
      if (inst.result === true) fb.append(h('div', { class: 'q-feedback good' }, h('span', { class: 'ico' }, '✓'), h('span', null, 'Correct.')));
      else if (inst.result === false) fb.append(h('div', { class: 'q-feedback bad' }, h('span', { class: 'ico' }, '✗'),
        h('span', { html: def.kind === 'mcq' ? 'Not quite. The correct choice is highlighted.' : def.kind === 'open' ? 'Marked as missed.' : `Not quite. Expected <b class="mono">${def.kind === 'num' ? fmt(g.ans, 4) : g.ans}</b>${g.unit ? ' ' + g.unit : ''}.` })));
      else if (inst.result === 'revealed') fb.append(h('div', { class: 'q-feedback info' }, h('span', { class: 'ico' }, '👁'), h('span', { html: `Revealed. Answer: <b class="mono">${def.kind === 'num' ? fmt(g.ans, 4) : g.ans}</b>${g.unit ? ' ' + g.unit : ''} (counted as missed).` })));
    };
    showFb();

    if (def.kind === 'mcq') {
      if (!inst.order) inst.order = g.noShuffle ? g.choices.map((_, i) => i) : shuffle(g.choices.map((_, i) => i));
      const list = h('div', { class: 'q-choices' });
      const paint = () => [...list.children].forEach((b, k) => {
        const i = inst.order[k];
        b.classList.toggle('correct', inst.done && i === g.correct);
        b.classList.toggle('wrong', inst.done && inst.choice === i && i !== g.correct);
        b.disabled = inst.done || ro;
      });
      inst.order.forEach((i, k) => {
        const b = h('button', { class: 'q-choice' }, h('span', { class: 'key' }, 'ABCDEFG'[k]), h('span', { html: g.choices[i] }));
        b.onclick = () => {
          if (inst.done || ro) return;
          inst.done = true; inst.choice = i; inst.result = i === g.correct;
          record(inst.result); paint(); showFb(); sol.hidden = false; nextBtn.focus({ preventScroll: true });
        };
        list.append(b);
      });
      paint();
      body.append(list);
      inst.pick = k => { const b = list.children[k]; if (b) b.click(); };
    } else if (def.kind === 'open') {
      const ta = h('textarea', { rows: 4, placeholder: 'Write your answer here first (not graded)…', style: 'margin-top:14px' });
      ta.value = inst.input || ''; ta.oninput = () => { inst.input = ta.value; }; ta.disabled = ro;
      const show = h('button', { class: 'btn', style: 'margin-top:10px' }, 'Show model answer');
      const mark = h('div', { class: 'self-mark' }, h('span', { class: 'small muted' }, 'How did you do?'),
        h('button', { class: 'btn good', onclick: () => { if (!inst.done) { inst.done = true; inst.result = true; record(true); next(); } } }, '✓ Got it'),
        h('button', { class: 'btn bad', onclick: () => { if (!inst.done) { inst.done = true; inst.result = false; record(false); next(); } } }, '✗ Missed it'));
      mark.hidden = !(inst.showSol && !inst.done) || ro;
      show.hidden = inst.showSol || inst.done || ro;
      show.onclick = () => { inst.showSol = true; sol.hidden = false; mark.hidden = false; show.hidden = true; };
      body.append(ta, show, mark);
    } else {
      const inp = h('input', { type: 'text', inputmode: def.kind === 'num' ? 'decimal' : 'text', placeholder: def.kind === 'num' ? 'Your answer' : 'Bits or hex', 'aria-label': 'Answer' });
      inp.value = inst.input || ''; inp.disabled = inst.done || ro; inp.oninput = () => { inst.input = inp.value; };
      const group = h('div', { class: 'input-group' }, inp, g.unit ? h('span', { class: 'unit' }, g.unit) : null);
      const go = h('button', { class: 'btn' }, 'Check');
      const reveal = h('button', { class: 'btn secondary' }, 'Reveal answer');
      go.hidden = reveal.hidden = inst.done || ro;
      const submit = () => {
        if (inst.done || ro) return;
        const r = check(inst, inp.value);
        if (r === null) { fb.innerHTML = ''; fb.append(h('div', { class: 'q-feedback info' }, h('span', { class: 'ico' }, '…'), h('span', null, 'Enter an answer first.'))); return; }
        inst.done = true; inst.result = r; record(r); showFb(); sol.hidden = false;
        inp.disabled = true; go.hidden = reveal.hidden = true; nextBtn.focus({ preventScroll: true });
      };
      go.onclick = submit;
      reveal.onclick = () => { if (inst.done || ro) return; inst.done = true; inst.result = 'revealed'; record(false); showFb(); sol.hidden = false; inp.disabled = true; go.hidden = reveal.hidden = true; nextBtn.focus({ preventScroll: true }); };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
      body.append(h('div', { class: 'q-answer' }, group, go, reveal));
      if (!ro && !inst.done) setTimeout(() => inp.focus({ preventScroll: true }), 0);
    }
    body.append(fb, sol);

    const nextBtn = h('button', { class: 'btn', onclick: () => ro ? forward() : next() }, ro ? (viewing === history.length - 1 ? 'Back to current →' : 'Newer →') : 'Next question →');
    card.append(h('div', { class: 'q-foot' },
      h('button', { class: 'btn secondary', disabled: !history.length || viewing === 0, onclick: prev }, '← Previous'),
      !ro && def.kind !== 'open' ? h('button', { class: 'btn secondary', onclick: regen, title: 'Same question type, fresh numbers' }, '↻ New numbers') : null,
      h('span', { class: 'spacer' }), nextBtn));
    area.append(card);
  }

  document.addEventListener('keydown', e => {
    if ((e.target.matches && e.target.matches('input, textarea, select')) || e.ctrlKey || e.metaKey || e.altKey) return;
    const inst = viewing >= 0 ? history[viewing] : cur;
    if (!inst) return;
    const k = e.key.toLowerCase();
    if (inst.def.kind === 'mcq' && !inst.done && viewing < 0 && 'abcdefg'.includes(k) && k.length === 1) { e.preventDefault(); inst.pick && inst.pick('abcdefg'.indexOf(k)); }
    else if (inst.def.kind === 'mcq' && !inst.done && viewing < 0 && /^[1-7]$/.test(k)) { e.preventDefault(); inst.pick && inst.pick(+k - 1); }
    else if (k === 'enter' && (inst.done || viewing >= 0) && !(e.target.matches && e.target.matches('button'))) { e.preventDefault(); viewing >= 0 ? forward() : next(); }
    else if (k === 'n' && viewing < 0) regen();
    else if (k === 'arrowleft') prev();
    else if (k === 'arrowright') forward();
  });
  drawTopics(); drawStats(); next();
})();
