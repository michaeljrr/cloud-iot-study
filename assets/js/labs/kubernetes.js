/* Kubernetes labs: component game, ReplicaSet loop, rolling update, canary, quota, service + troubleshooting games */
(function () {
  const { $, h, bind, num, fmt, matchGame, choice } = CIOT;

  matchGame($('#comp-game'), {
    buckets: [{ id: 'api', label: 'API server' }, { id: 'etcd', label: 'etcd' }, { id: 'sch', label: 'Scheduler' }, { id: 'cm', label: 'Controller manager' },
      { id: 'kl', label: 'kubelet' }, { id: 'kp', label: 'kube-proxy' }, { id: 'rt', label: 'Container runtime' }],
    items: [
      { text: 'Entry point for kubectl requests', bucket: 'api' }, { text: 'Validates and authorises requests', bucket: 'api' }, { text: 'Only component that talks to etcd', bucket: 'api' },
      { text: 'Distributed key-value store of cluster state', bucket: 'etcd' },
      { text: 'Assigns a node to a new pod', bucket: 'sch' }, { text: 'Respects nodeSelector constraints', bucket: 'sch' },
      { text: 'Reconciles desired vs actual (e.g. replica count)', bucket: 'cm' },
      { text: 'Agent on every node that starts pods', bucket: 'kl' }, { text: 'Talks to the runtime through the CRI', bucket: 'kl' },
      { text: 'Implements Service load balancing on each node', bucket: 'kp' },
      { text: 'Pulls images and runs containers (containerd)', bucket: 'rt' },
    ],
  });

  // ---------- ReplicaSet loop ----------
  const NODES = ['agent-0', 'agent-1', 'agent-2'];
  let pods = [], down = new Set(), seq = 0, rlog = [];
  const mk = node => ({ name: 'web-' + Math.random().toString(36).slice(2, 7), node, age: seq++ });
  function rsInit() { pods = []; down = new Set(); const n = num('#rs-n'); for (let i = 0; i < n; i++) pods.push(mk(NODES[i % 3])); rlog = ['ReplicaSet created with ' + n + ' replicas.']; rsRender(); }
  function rsRender() {
    const v = $('#rs-view'); v.innerHTML = '';
    const row = h('div', { class: 'cols-2', style: 'grid-template-columns:repeat(3,1fr)' });
    NODES.forEach(nd => {
      const card = h('div', { class: 'card', style: down.has(nd) ? 'opacity:.5;border-color:var(--bad)' : '' }, h('b', { class: 'small' }, nd, down.has(nd) ? ' (NotReady)' : ''));
      pods.filter(p => p.node === nd).forEach(p => card.append(h('div', { class: 'chip ok', style: 'display:block;margin:4px 0' }, p.name)));
      row.append(card);
    });
    const desired = num('#rs-n');
    v.append(h('div', { class: 'small', style: 'margin-bottom:6px' }, `Desired: ${desired} · Actual: ${pods.length} → ${pods.length === desired ? 'in sync ✓' : (pods.length < desired ? 'need ' + (desired - pods.length) + ' more' : 'need to remove ' + (pods.length - desired))}`), row);
    $('#rs-log').innerHTML = rlog.slice().reverse().map(x => `<div>${x}</div>`).join('');
  }
  $('#rs-kill').addEventListener('click', () => { if (!pods.length) return; const p = choice(pods); pods = pods.filter(x => x !== p); rlog.push(`Pod ${p.name} deleted (crash or kubectl delete).`); rsRender(); });
  $('#rs-node').addEventListener('click', () => {
    const live = NODES.filter(n => !down.has(n)); if (live.length <= 1) { rlog.push('Keeping at least one node alive.'); rsRender(); return; }
    const nd = choice(live); down.add(nd); const lost = pods.filter(p => p.node === nd); pods = pods.filter(p => p.node !== nd);
    rlog.push(`Node ${nd} failed and ${lost.length} pod(s) were lost.`); rsRender();
  });
  $('#rs-tick').addEventListener('click', () => {
    const desired = num('#rs-n'), live = NODES.filter(n => !down.has(n));
    if (pods.length < desired) {
      const add = desired - pods.length;
      for (let i = 0; i < add; i++) { const nd = live.slice().sort((a, b) => pods.filter(p => p.node === a).length - pods.filter(p => p.node === b).length)[0]; const p = mk(nd); pods.push(p); }
      rlog.push(`Controller: actual ${desired - add} < desired ${desired}, so create ${add} pod(s). Scheduler spreads them over healthy nodes.`);
    } else if (pods.length > desired) {
      const rm = pods.length - desired; pods.sort((a, b) => b.age - a.age); pods.splice(0, rm);
      rlog.push(`Controller: actual > desired, so delete ${rm} pod(s) (newest first).`);
    } else rlog.push('Controller: actual = desired, nothing to do.');
    rsRender();
  });
  $('#rs-n').addEventListener('input', rsRender);
  rsInit();

  // ---------- rolling update ----------
  function parseQ(str, n, up) {
    const t = String(str).trim();
    if (t.endsWith('%')) { const v = n * parseFloat(t) / 100; return up ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9); }
    return Math.max(0, Math.floor(+t || 0));
  }
  const sq = (c, n, label) => Array.from({ length: n }, () => `<span title="${label}" style="display:inline-block;width:13px;height:13px;margin:1px;border-radius:3px;background:${c}"></span>`).join('');
  bind($('#lab-roll'), () => {
    const N = Math.max(1, Math.floor(num('#r-n'))), type = $('#r-type').value;
    const surge = parseQ($('#r-s').value, N, true), unav = parseQ($('#r-u').value, N, false);
    const OLD = 'var(--c6)', NEWR = 'var(--good)', NEWP = 'var(--warn)';
    const rows = [];
    if (type === 'recreate') {
      rows.push([N, 0, 0, 'Start: all old pods serving']);
      rows.push([0, 0, 0, 'Kill ALL old pods → <b class="bad-text">downtime</b>']);
      rows.push([0, 0, N, 'Create all new pods (starting)']);
      rows.push([0, N, 0, 'New pods ready, rollout complete']);
    } else {
      if (surge === 0 && unav === 0) { $('#r-out').innerHTML = '<span class="bad-text">maxSurge and maxUnavailable cannot both be 0: no progress is possible.</span>'; return; }
      let old = N, ready = 0, pending = 0, guard = 0;
      rows.push([old, ready, pending, 'Start']);
      while ((old > 0 || ready < N) && guard++ < 60) {
        const create = Math.max(0, Math.min(N + surge - (old + ready + pending), N - ready - pending));
        pending += create;
        const minAvail = N - unav;
        const kill = Math.max(0, Math.min(old, old + ready - minAvail));
        old -= kill;
        if (create || kill) rows.push([old, ready, pending, `${create ? 'create ' + create + ' new' : ''}${create && kill ? ', ' : ''}${kill ? 'terminate ' + kill + ' old' : ''}`]);
        if (pending) { ready += pending; rows.push([old, ready, 0, `${pending} new pod(s) become Ready`]); pending = 0; }
      }
    }
    const minAvail = type === 'recreate' ? 0 : N - unav;
    $('#r-out').innerHTML = `${type === 'rolling' ? `maxSurge ${$('#r-s').value} → <b>${surge}</b> (rounded up), maxUnavailable ${$('#r-u').value} → <b>${unav}</b> (rounded down). Pods may total up to <b>${N + surge}</b>, and at least <b>${minAvail}</b> must stay available.` : 'Recreate: no overlap and no surge, but there is downtime.'}
      <table><tr><th>Step</th><th>Pods</th><th>Old</th><th>New ready</th><th>New starting</th><th>Available</th><th>Action</th></tr>${rows.map((r, i) => `<tr><td>${i}</td><td>${sq(OLD, r[0], 'old')}${sq(NEWR, r[1], 'new ready')}${sq(NEWP, r[2], 'new starting')}</td><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td class="${r[0] + r[1] < minAvail || r[0] + r[1] === 0 ? 'bad-text' : ''}">${r[0] + r[1]}</td><td class="small">${r[3]}</td></tr>`).join('')}</table>
      <div class="small muted">Grey = old version, green = new and ready, amber = new and starting. A simplified controller with instant readiness after one step. Real rollouts also wait for readiness probes.</div>`;
  });

  // ---------- canary ----------
  bind($('#lab-canary'), () => {
    const o = Math.max(0, num('#k-old')), n = Math.max(0, num('#k-new')), t = Math.min(99.9, Math.max(0.1, num('#k-t'))) / 100;
    const frac = o + n ? n / (o + n) : 0;
    const needNew = Math.max(1, Math.ceil(t * o / (1 - t) - 1e-9));
    const needTotal = Math.ceil(1 / t - 1e-9);
    $('#k-out').innerHTML = `The Service selects both versions (a shared label such as <code>app: web</code>), and kube-proxy spreads connections roughly evenly over endpoints, so the canary gets ≈ ${n}/(${o}+${n}) = <span class="v">${fmt(frac * 100, 1)}%</span> of traffic.<br>
      For ≈${fmt(t * 100)}% with ${o} old pods you need ≈${needNew} canary pod(s) (${fmt(100 * needNew / (o + needNew), 1)}%). Getting exactly ${fmt(t * 100)}% with 1 canary needs ${needTotal - 1} old pods. Pod-count splitting is coarse. <span class="badge-extra">Extra</span> Service meshes and Ingress controllers can split by exact weights.`;
  });

  // ---------- quota ----------
  bind($('#lab-quota'), () => {
    const qp = num('#qq-pods'), qrc = num('#qq-rc'), qlm = num('#qq-lm'), n = num('#qq-n'), pc = num('#qq-pc'), pm = num('#qq-pm');
    if ((qrc > 0 && pc <= 0) || (qlm > 0 && pm <= 0)) {
      $('#qq-out').innerHTML = `<span class="bad-text">0/${n} pods created.</span> The quota constrains ${[qrc > 0 && 'requests.cpu', qlm > 0 && 'limits.memory'].filter(Boolean).join(' and ')}, so every pod must declare them. Event: <code>failed quota: web-quota: must specify ${[pc <= 0 && qrc > 0 && 'requests.cpu', pm <= 0 && qlm > 0 && 'limits.memory'].filter(Boolean).join(', ')}</code>`;
      return;
    }
    const byPods = qp > 0 ? qp : Infinity, byCpu = qrc > 0 ? Math.floor(qrc / pc) : Infinity, byMem = qlm > 0 ? Math.floor(qlm / pm) : Infinity;
    const allowed = Math.min(byPods, byCpu, byMem), made = Math.min(n, allowed);
    const lim = allowed === byPods ? `pods (${qp})` : allowed === byCpu ? `requests.cpu (${qrc}m ÷ ${pc}m)` : `limits.memory (${qlm}Mi ÷ ${pm}Mi)`;
    $('#qq-out').innerHTML = `Pods allowed by count: ${byPods === Infinity ? '∞' : byPods} · by CPU requests: ${byCpu === Infinity ? '∞' : byCpu} · by memory limits: ${byMem === Infinity ? '∞' : byMem}.<br>
      Deployment of ${n} replicas → <span class="${made < n ? 'bad-text' : 'good-text'}">${made}/${n} created</span>${made < n ? `. The binding constraint is ${lim}. Events show <code>exceeded quota: web-quota, requested: …, used: …, limited: …</code>` : ''}.`;
  });

  matchGame($('#svc-game'), {
    buckets: [{ id: 'c', label: 'ClusterIP' }, { id: 'n', label: 'NodePort' }, { id: 'l', label: 'LoadBalancer' }],
    items: [
      { text: 'Backend DB only called by other pods', bucket: 'c' }, { text: 'Default if you omit type', bucket: 'c' }, { text: 'Internal MQTT-to-DB bridge', bucket: 'c' },
      { text: 'Demo on a lab k3d cluster via <node-ip>:30001', bucket: 'n' }, { text: 'Port range 30000–32767 on every node', bucket: 'n' },
      { text: 'Public dashboard on AWS with a cloud LB', bucket: 'l' }, { text: 'Gets an EXTERNAL-IP from the provider', bucket: 'l' },
    ],
  });
  matchGame($('#trouble-game'), {
    revealOnWrong: true,
    buckets: [{ id: 'sched', label: 'Scheduling (no suitable node)' }, { id: 'quota', label: 'ResourceQuota' }, { id: 'image', label: 'Image problem (Extra)' }, { id: 'app', label: 'App crashes / limits (Extra)' }, { id: 'sel', label: 'Label/selector mismatch' }],
    items: [
      { text: 'Pod Pending, FailedScheduling: didn\'t match node selector', bucket: 'sched' }, { text: 'Pod Pending: 0/3 nodes have enough CPU', bucket: 'sched' },
      { text: 'Deployment 0/1, event “exceeded quota”', bucket: 'quota' }, { text: '“must specify limits.memory”', bucket: 'quota' },
      { text: 'ImagePullBackOff / ErrImagePull', bucket: 'image' }, { text: 'Typo in image tag nginx:latset', bucket: 'image' },
      { text: 'CrashLoopBackOff, logs show a stack trace', bucket: 'app' }, { text: 'Container status OOMKilled', bucket: 'app' },
      { text: 'Service has no endpoints', bucket: 'sel' }, { text: 'Deployment selector ≠ template labels (rejected)', bucket: 'sel' },
    ],
  });
})();
