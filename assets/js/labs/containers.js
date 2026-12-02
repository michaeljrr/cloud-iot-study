/* Container labs: layer explorer, build cache, state machine, memory, CPU shares, ns/cgroup game */
(function () {
  const { $, h, s, bind, num, fmt, cssVar, matchGame } = CIOT;

  // ---------- layers ----------
  const LAYERS = [
    { name: 'Container layer (writable)', files: {} , rw: true },
    { name: 'Layer 3: CMD bash (metadata only)', files: {} },
    { name: 'Layer 2: RUN apt-get install apache2', files: { '/etc/apache2/apache2.conf': 'apache default config', '/a': '/a version from apache layer' } },
    { name: 'Layer 1: RUN apt-get install emacs', files: { '/usr/bin/emacs': 'emacs binary' } },
    { name: 'Base: debian (rootfs)', files: { '/etc/os-release': 'Debian GNU/Linux', '/bin/bash': 'bash', '/a': '/a version from base' } },
  ];
  function layers() {
    const act = $('#l-act').value;
    const L = JSON.parse(JSON.stringify(LAYERS));
    let msg = '', hit = -1, path = '';
    const find = p => L.findIndex(l => p in l.files);
    if (act === 'read') { path = '/etc/os-release'; hit = find(path); msg = `Lookup goes top → bottom. The first hit is the <b>${L[hit].name}</b>. Nothing is copied, because reads are free.`; }
    if (act === 'readconf') { path = '/etc/apache2/apache2.conf'; hit = find(path); msg = `Found in <b>${L[hit].name}</b>. The read-only image layer is shared by every container built from it.`; }
    if (act === 'write') { path = '/etc/apache2/apache2.conf'; L[0].files[path] = 'modified copy'; hit = 0; msg = '<b>Copy-on-write</b>: the file is first copied up from layer 2 into the writable container layer, then modified there. Layer 2 is unchanged, so other containers still see the original.'; }
    if (act === 'new') { path = '/data/log.txt'; L[0].files[path] = 'new file'; hit = 0; msg = 'New files live only in the container layer. They vanish when the container is removed, unless you use a volume or <code>docker commit</code>.'; }
    if (act === 'del') { path = '/usr/bin/emacs'; L[0].files[path] = '(whiteout marker)'; hit = 0; msg = 'Deleting a lower-layer file adds a <i>whiteout</i> in the container layer that hides it. The image layer still contains it, so the image doesn’t shrink <span class="badge-extra">Extra</span>.'; }
    if (act === 'dup') { path = '/a'; hit = find(path); msg = `<code>/a</code> exists in both layer 2 and the base. The search runs top to bottom, so the <b>upper layer wins</b>: you see “${L[hit].files['/a']}”.`; }
    const box = $('#l-out'); box.innerHTML = '';
    L.forEach((l, i) => {
      const files = Object.keys(l.files).map(f => h('code', { style: f === path && i === hit ? 'background:var(--accent);color:#fff' : '' }, f + (l.files[f].startsWith('(') ? ' ' + l.files[f] : '')));
      box.append(h('div', { class: 'card', style: `margin:4px 0;padding:8px 12px;${l.rw ? 'border-style:dashed;' : ''}${i === hit ? 'border-color:var(--accent);' : ''}` },
        h('b', { class: 'small' }, l.name, l.rw ? ' — read/write' : ' — read-only'), h('div', { class: 'small' }, files.length ? files.reduce((a, f) => (a.push(f, ' '), a), []) : h('span', { class: 'muted' }, '(no files)'))));
    });
    box.append(h('div', { class: 'output small', html: msg }));
  }
  bind($('#lab-layers'), layers);

  // ---------- build cache ----------
  bind($('#lab-cache'), () => {
    const a = $('#c-old').value.split('\n').map(x => x.trim()).filter(Boolean);
    const b = $('#c-new').value.split('\n').map(x => x.trim()).filter(Boolean);
    const nocache = $('#c-nocache').checked;
    let broken = nocache ? 0 : b.length;
    if (!nocache) for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) { broken = i; break; }
    const rows = b.map((line, i) => `<tr><td>${i + 1}</td><td class="mono">${line.replace(/</g, '&lt;')}</td><td class="${i < broken ? 'good-text' : 'bad-text'}">${i < broken ? 'CACHED' : (i === broken && !nocache ? 'REBUILD (changed)' : 'REBUILD (after a change)')}</td></tr>`).join('');
    $('#c-out').innerHTML = `<table><tr><th>#</th><th>Instruction</th><th>Result</th></tr>${rows}</table>
      ${nocache ? '--no-cache ignores the cache completely.' : broken === b.length ? 'Identical, so every layer is reused (instant build).' : `The first difference is at line ${broken + 1}, so that layer and <b>all ${b.length - broken} layers after it</b> are rebuilt.`}
      <div class="small muted">Tip: put rarely changing steps (dependencies) before frequently changing ones (COPY of source) so code edits don't trigger slow reinstalls. In real Docker, COPY/ADD also miss the cache when the copied <i>file contents</i> change.</div>`;
  });

  // ---------- state machine ----------
  const POS = { none: [60, 70], created: [210, 70], running: [400, 70], paused: [590, 70], stopped: [400, 190], removed: [60, 190] };
  const LABEL = { none: 'image only', created: 'Created', running: 'Running', paused: 'Paused', stopped: 'Exited (stopped)', removed: 'Removed' };
  const T = {
    none: { create: 'created', run: 'running' },
    removed: { create: 'created', run: 'running' },
    created: { start: 'running', rm: 'removed', 'rm -f': 'removed' },
    running: { stop: 'stopped', kill: 'stopped', pause: 'paused', restart: 'running', 'rm -f': 'removed' },
    paused: { unpause: 'running', stop: 'stopped', kill: 'stopped', 'rm -f': 'removed' },
    stopped: { start: 'running', restart: 'running', rm: 'removed', 'rm -f': 'removed' },
  };
  const WHY = {
    'running:rm': 'You cannot remove a running container. Stop it first or use <code>rm -f</code>.',
    'running:start': 'Already running.', 'running:unpause': 'Not paused.', 'created:stop': 'Never started, so there is nothing to stop.',
    'paused:start': 'Paused containers resume with <code>unpause</code>.', 'paused:pause': 'Already paused.',
    'stopped:pause': 'Only a running container can be paused (cgroup freezer).', 'paused:rm': 'Paused containers need <code>rm -f</code>.',
  };
  const NOTES = {
    create: 'Creates the writable layer and config, but no process yet.', run: '= create + start. <b>Always makes a new container.</b>',
    start: 'Starts the main process (CMD/ENTRYPOINT).', stop: 'SIGTERM, then SIGKILL after the grace period.', kill: 'SIGKILL immediately.',
    pause: 'Freezes the processes (cgroup freezer). Memory is kept.', unpause: 'Thaws the processes.', restart: 'stop + start, same container ID and filesystem.',
    rm: 'Deletes the container and its writable layer. The image stays.', 'rm -f': 'Kills if needed, then removes.',
  };
  let state = 'none';
  const smLog = [];
  function drawSM() {
    const svg = s('svg', { viewBox: '0 0 680 240', width: 680, height: 240, class: 'state-diagram' });
    const fg = cssVar('--text'), muted = cssVar('--muted');
    svg.append(s('defs', null, s('marker', { id: 'sa', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, s('path', { d: 'M0,0L10,5L0,10z', fill: muted }))));
    const edges = [['none', 'created', 'create'], ['created', 'running', 'start'], ['running', 'paused', 'pause'], ['running', 'stopped', 'stop/kill'], ['stopped', 'running', 'start'], ['stopped', 'removed', 'rm'], ['none', 'running', 'run']];
    const center = k => [POS[k][0] + 55, POS[k][1] + 18];
    edges.forEach(([a, b, lab], i) => {
      let [x1, y1] = center(a), [x2, y2] = center(b);
      if (a === 'none' && b === 'running') { svg.append(s('path', { d: `M${x1},${y1 - 18} C${x1 + 60},10 ${x2 - 60},10 ${x2},${y2 - 18}`, fill: 'none', stroke: muted, 'marker-end': 'url(#sa)' })); svg.append(s('text', { x: (x1 + x2) / 2, y: 22, 'text-anchor': 'middle', 'font-size': 11, fill: muted }, 'run = create + start')); return; }
      const off = (a === 'stopped' && b === 'running') ? 14 : (a === 'running' && b === 'stopped') ? -14 : 0;
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
      x1 += dx / L * 60 + off; x2 -= dx / L * 60 - off; y1 += dy / L * 22; y2 -= dy / L * 22;
      svg.append(s('line', { x1, y1, x2, y2, stroke: muted, 'marker-end': 'url(#sa)' }));
      svg.append(s('text', { x: (x1 + x2) / 2 + (off ? off * 2.2 : 0), y: (y1 + y2) / 2 - 5, 'text-anchor': 'middle', 'font-size': 11, fill: muted }, lab));
    });
    svg.append(s('text', { x: 645, y: 105, 'text-anchor': 'middle', 'font-size': 11, fill: muted }, 'unpause ←'));
    for (const [k, [x, y]] of Object.entries(POS)) {
      svg.append(s('rect', { x, y, width: 110, height: 36, rx: 8, fill: cssVar('--surface-2'), stroke: cssVar('--border'), class: state === k ? 'on' : '' }));
      svg.append(s('text', { x: x + 55, y: y + 22, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': state === k ? 700 : 400 }, LABEL[k]));
    }
    const box = $('#sm-diagram'); box.innerHTML = ''; const w = h('div', { class: 'chart' }); w.append(svg); box.append(w);
    CIOT.remember(box, drawSM);
  }
  const btns = $('#sm-buttons');
  ['create', 'run', 'start', 'stop', 'kill', 'pause', 'unpause', 'restart', 'rm', 'rm -f'].forEach(cmd => {
    btns.append(h('button', { class: 'btn secondary', onclick: () => {
      const next = (T[state] || {})[cmd];
      if (next) { smLog.unshift(`<div><code>docker ${cmd}</code>: ${LABEL[state]} → <b>${LABEL[next]}</b>. ${NOTES[cmd]}</div>`); state = next; }
      else smLog.unshift(`<div class="bad-text"><code>docker ${cmd}</code> rejected in state ${LABEL[state]}. ${WHY[state + ':' + cmd] || 'Not a valid transition from here.'}</div>`);
      $('#sm-log').innerHTML = smLog.join(''); drawSM();
    } }, 'docker ' + cmd));
  });
  drawSM();

  // ---------- memory ----------
  bind($('#lab-mem'), () => {
    const m = num('#m-m'), sRaw = $('#m-s').value.trim(), v = num('#m-v');
    let limit, desc;
    if (sRaw === '') { limit = 2 * m; desc = `--memory-swap unset → Docker allows swap = -m, so RAM+swap = 2 × ${m} = ${limit} MB <span class="badge-extra">Extra</span>`; }
    else if (+sRaw === -1) { limit = Infinity; desc = '--memory-swap = −1 → unlimited swap (bounded by host swap)'; }
    else if (+sRaw < m) { $('#m-out').innerHTML = '<span class="bad-text">Invalid: --memory-swap must be ≥ -m (it is the total of RAM + swap).</span>'; return; }
    else { limit = +sRaw; desc = `RAM ${m} MB + swap ${limit - m} MB = ${limit} MB total`; }
    const ok = v <= limit;
    $('#m-out').innerHTML = `${desc}.<br>Allocating ${v} MB: ${ok ? `<span class="good-text">runs</span>, using ${Math.min(v, m)} MB RAM${v > m ? ` + ${fmt(v - m)} MB swap (slower)` : ''}` : `<span class="bad-text">OOM-killed</span>, because ${v} MB > ${limit} MB (the stress worker gets SIGKILL, exit code 137)`}.`;
  });

  // ---------- CPU shares ----------
  bind($('#lab-cpu'), () => {
    const cores = Math.max(1, num('#cpu-cores'));
    const cs = $('#cpu-in').value.split('\n').map(l => l.trim().split(/\s+/)).filter(p => p.length >= 2).map(([n, sh, busy]) => ({ n, sh: +sh || 1024, busy: !/^n/i.test(busy || 'yes') }));
    const busy = cs.filter(c => c.busy), tot = busy.reduce((a, c) => a + c.sh, 0);
    const rows = cs.map(c => `<tr><td>${c.n}</td><td>${c.sh}</td><td>${c.busy ? 'busy' : 'idle'}</td><td class="v">${c.busy ? fmt(100 * cores * c.sh / tot, 1) + '%' : '0%'}</td><td class="small">${c.busy ? `${c.sh}/${tot} of ${cores * 100}%` : 'idle containers take nothing, and their share is redistributed'}</td></tr>`).join('');
    $('#cpu-out').innerHTML = `<table><tr><th>Container</th><th>--cpu-shares</th><th>Load</th><th>CPU</th><th>Why</th></tr>${rows}</table>
      <div class="small muted">Shares only matter under contention. Values above assume every busy container has enough threads to fill its share (per container ≤ its threads × 100%).</div>`;
  });

  // ---------- ns vs cgroup ----------
  matchGame($('#ns-game'), {
    buckets: [{ id: 'ns', label: 'Namespace (isolation: what you can SEE)' }, { id: 'cg', label: 'cgroup (limits: how much you can USE)' }],
    items: [
      { text: 'Container has its own hostname', bucket: 'ns' }, { text: 'ps inside shows PID 1', bucket: 'ns' }, { text: 'Own IP address and ports', bucket: 'ns' },
      { text: 'Own root filesystem view', bucket: 'ns' }, { text: 'Root in container ≠ root on host (UID mapping)', bucket: 'ns' }, { text: 'Separate POSIX message queues', bucket: 'ns' },
      { text: '-m 200M', bucket: 'cg' }, { text: '--cpu-shares 512', bucket: 'cg' }, { text: '--blkio-weight 300', bucket: 'cg' }, { text: '--device-write-bps', bucket: 'cg' }, { text: 'docker pause (freezer)', bucket: 'cg' },
    ],
  });
})();
