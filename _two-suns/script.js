// A planet with two suns: the controls and drawing. The gravity is in sim.js.
(() => {
  // Real systems: Welsh et al. (2012), Table 1. Masses in Suns (planet: Jupiters), radii in Suns (planet: Jupiters),
  // distances in AU, angles in degrees (w = argument of periapse, l = mean longitude).
  const deg = (s, c) => Math.atan2(s, c) * 180 / Math.PI;
  const REAL = [
    { name: 'Kepler-16', m1: 0.6897, m2: 0.20255, r1: 0.6489, r2: 0.22623, T1: 4450, ab: 0.22431, eb: 0.15944, wb: deg(-0.15840, -0.0181481), lb: 92.3520,
      mp: 0.333, rp: 0.7538, ap: 0.7048, ep: 0.00685, wp: deg(-0.00448, 0.0051), lp: 106.51,
      blurb: 'The first planet found crossing two suns. It is about the size and mass of Saturn, and both of its stars are smaller than ours.' },
    { name: 'Kepler-34', m1: 1.0479, m2: 1.0208, r1: 1.1618, r2: 1.0927, T1: 5913, ab: 0.22882, eb: 0.52087, wb: deg(0.49377, 0.165828), lb: 300.1970,
      mp: 0.220, rp: 0.764, ap: 1.0896, ep: 0.182, wp: deg(0.025, 0.180), lp: 106.5,
      blurb: 'Two near-twins of the Sun on a very stretched orbit, swooping past each other every 28 days.' },
    { name: 'Kepler-35', m1: 0.8876, m2: 0.8094, r1: 1.0284, r2: 0.7861, T1: 5606, ab: 0.17617, eb: 0.1421, wb: deg(0.1418, 0.0086412), lb: 89.1784,
      mp: 0.127, rp: 0.728, ap: 0.60345, ep: 0.042, wp: deg(0.034, 0.017), lp: 136.3,
      blurb: 'Two stars a little smaller than the Sun, 21 days per lap. The planet goes round both in a little over four months.' }
  ];
  // Nearest star colours from Harre & Heller (2021), arXiv:2101.06254, and a rough mass-to-temperature guide for edited stars.
  const COLOURS = [[2400,'#ff842d'],[2800,'#ffa548'],[3200,'#ffa24c'],[3600,'#ffa153'],[4000,'#ffa35e'],[4200,'#ffa868'],[4600,'#ffbc87'],[5000,'#ffd1a7'],[5300,'#ffdec0'],[5500,'#ffe5cf'],[5800,'#ffede6'],[6200,'#f3edff']];
  const HEAT = [[0.05,2400],[0.1,2800],[0.2,3200],[0.4,3500],[0.6,4100],[0.7,4500],[0.8,5200],[0.9,5500],[1,5800],[1.1,6000]];
  const colour = T => COLOURS.reduce((a, b) => Math.abs(b[0] - T) < Math.abs(a[0] - T) ? b : a)[1];
  const heat = m => { let i = 1; while (i < HEAT.length - 1 && HEAT[i][0] < m) i++; const [a, b] = [HEAT[i - 1], HEAT[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, (m - a[0]) / (b[0] - a[0])); };

  const $ = id => document.getElementById(id);
  const A = '#ffc46b', B = '#79a8ff', PLANET = '#e9eef7', MUTED = '#9199a8', RED = '#ff7b72';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let base = REAL[0], p = { ...base }, run, table = {}, mode = 't', t = 0, playing = !calm, visible = true, view = 1, flash = null, edited = false;

  // ---------- Words for times ----------
  function span(d) {
    const a = Math.abs(d), f = (v, u) => `${v < 9.95 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)} ${u}${v.toFixed(1) === '1.0' ? '' : 's'}`;
    return a >= 1 ? f(a, 'day') : a * 24 >= 1 ? f(a * 24, 'hour') : a * 1440 >= 1 ? f(a * 1440, 'minute') : f(a * 86400, 'second');
  }
  const howLate = d => Math.abs(d) < 1 / 1440 ? 'right on time' : `${span(d)} ${d > 0 ? 'late' : 'early'}`;

  // ---------- Simulate ----------
  function simulate(quick) {
    const single = $('single').checked;
    run = Sim.run(p, { orbits: 30, steps: quick ? 110 : 250, single });
    table = {};
    for (const k of ['A', 'B']) table[k] = Sim.late(run.ev[k].map(e => [e.n, e.t]));
    // eclipses: both kinds against one shared period, so that a drift between them shows
    const pf = Sim.late(run.ev.P.map((e, i) => [i, e.t])), sf = Sim.late(run.ev.S.map((e, i) => [i, e.t]));
    if (pf && sf) {
      const P = (pf.P + sf.P) / 2;
      for (const [k, ev] of [['P', run.ev.P], ['S', run.ev.S]]) {
        const raw = ev.map((e, i) => e.t - P * i), mean = raw.reduce((x, y) => x + y, 0) / raw.length;
        table[k] = { P, oc: raw.map(x => x - mean) };
      }
    }
    // everything the timeline needs, in time order
    const L1 = p.r1 ** 2 * p.T1 ** 4, T2 = heat(p.m2), L2 = single ? 0 : p.r2 ** 2 * T2 ** 4, rp = p.rp * 0.10276; // Jupiter radii to solar radii
    const depth = { A: L1 * (rp / p.r1) ** 2, B: L2 * (rp / p.r2) ** 2, P: L1 * Math.min(1, (p.r2 / p.r1) ** 2), S: L2 };
    run.marks = ['P', 'S', 'A', 'B'].flatMap(k => run.ev[k].map((e, i) => ({ k, t: e.t, i, d: depth[k] / (L1 + L2), oc: table[k] ? table[k].oc[i] : 0 })));
    run.marks.sort((a, b) => a.t - b.t);
    run.edge = single ? 0 : Sim.edge(p.ab, p.eb, p.m2 / (p.m1 + p.m2));
    run.end = run.n * run.dt;
    run.colA = colour(p.T1); run.colB = colour(T2);
    if (t > run.end) t = 0;
    flash = null;
  }

  // ---------- Orbit view ----------
  const sky = $('sky'), curve = $('curve');
  function fit(c) {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    g.font = '12px Inter,system-ui,sans-serif';
    return [g, c.clientWidth, c.clientHeight];
  }
  function where(time) { // positions at any moment, between two stored steps
    const f = Math.max(0, Math.min(run.n - 1e-6, time / run.dt)), i = Math.floor(f), u = f - i, q = run.path;
    return Array.from({ length: 6 }, (_, j) => q[6 * i + j] * (1 - u) + q[6 * i + 6 + j] * u);
  }
  function drawSky() {
    const [g, W, H] = fit(sky), single = $('single').checked;
    const X0 = W / 2, Y0 = (H - 70) / 2, want = Math.min(W / 2 - 14, Y0 - 6) / Math.max(p.ap * (1 + p.ep) * 1.08, p.ab * 1.3);
    view += (want - view) * (view === 1 || !playing ? 1 : 0.15);
    const X = x => X0 + x * view, Y = y => Y0 + y * view, s = where(t), px = Math.min(W, H);
    const big = Math.min(px * 0.034, p.ab * view * 0.2), R1 = big * (single ? 1.15 : 1), R2 = Math.max(3, big * p.r2 / p.r1);
    const stars = single ? [[s[0], s[1], R1, run.colA, A, '']] : [[s[0], s[1], R1, run.colA, A, 'A'], [s[2], s[3], R2, run.colB, B, 'B']];

    // where planets don't last
    if (run.edge) {
      g.beginPath(); g.arc(X0, Y0, run.edge * view, 0, 7); g.setLineDash([4, 6]); g.strokeStyle = 'rgba(255,123,114,.55)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]);
    }
    // lines of sight to Earth
    for (const [x, y, r, , c] of stars) {
      const f = g.createLinearGradient(0, Y(y), 0, H - 30); f.addColorStop(0, c + '55'); f.addColorStop(1, c + '14');
      g.fillStyle = f; g.fillRect(X(x) - r, Y(y), 2 * r, H - 30 - Y(y));
    }
    g.fillStyle = MUTED; g.textAlign = 'center'; g.fillText('To Earth ↓', X0, H - 10);

    // trails: the last lap of each
    const trail = (j, len, c, w) => {
      const e = Math.min(run.n, t / run.dt), n = Math.min(e, len / run.dt), parts = 40; g.lineWidth = w; g.strokeStyle = c;
      for (let k = 0; k < parts; k++) {
        const a = e - n * (1 - k / parts), b = e - n * (1 - (k + 1) / parts); g.globalAlpha = 0.75 * ((k + 1) / parts) ** 1.6; g.beginPath();
        for (let m = 0; m <= 6; m++) { const q = where((a + (b - a) * m / 6) * run.dt); m ? g.lineTo(X(q[j]), Y(q[j + 1])) : g.moveTo(X(q[j]), Y(q[j + 1])); }
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    if (!single) { trail(0, run.Pb * 0.9, A, 1.2); trail(2, run.Pb * 0.9, B, 1.2); }
    trail(4, run.Pp * 0.9, PLANET, 1.4);

    for (const [x, y, r, c, , name] of stars) {
      const f = g.createRadialGradient(X(x), Y(y), r * 0.6, X(x), Y(y), r * 3); f.addColorStop(0, c + '70'); f.addColorStop(1, c + '00');
      g.fillStyle = f; g.beginPath(); g.arc(X(x), Y(y), r * 3, 0, 7); g.fill();
      g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r, 0, 7); g.fill();
      if (name) { g.fillStyle = '#d8dce3'; g.fillText(name, X(x), Y(y) - r - 6); }
    }
    const gone = run.lost && t >= run.end - run.dt * 2;
    if (!gone || !run.hit) { g.fillStyle = PLANET; g.beginPath(); g.arc(X(s[4]), Y(s[5]), Math.max(4, px * 0.011), 0, 7); g.fill(); }

    // announce the latest transit
    if (flash && t - flash.t >= 0 && t - flash.t < run.Pp * 0.13) {
      const c = flash.k === 'A' ? A : B, q = where(flash.t), y = Math.min(H - 38, Y(q[5]) + 34);
      const msg = run.lost ? (single ? 'Transit' : `Transit of ${flash.k}`) : single ? 'Transit: right on time' : `Transit of ${flash.k}: ${howLate(flash.oc)}`;
      g.font = '600 14px Inter,system-ui,sans-serif'; const half = g.measureText(msg).width / 2 + 10, x = Math.max(half, Math.min(W - half, X(q[4])));
      g.fillStyle = 'rgba(5,6,10,.88)'; g.fillRect(x - half, y - 17, 2 * half, 25); g.fillStyle = c; g.fillText(msg, x, y);
    }
    if (gone) { g.font = '600 15px Inter,system-ui,sans-serif'; g.fillStyle = RED; g.fillText(run.hit ? 'The planet hit a star' : 'The planet was thrown out', X0, 40); }
  }

  // ---------- Timeline ----------
  function drawCurve() {
    const [g, W, H] = fit(curve), wide = run.Pp * (W < 600 ? 0.9 : 1.7), X = q => W / 2 + (q - t) / wide * W, top = 24, deep = H - top - 6;
    g.strokeStyle = '#d8dce3'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(Math.max(0, X(0)), top); g.lineTo(Math.min(W, X(run.end)), top); g.stroke();
    for (const m of run.marks) {
      const x = X(m.t); if (x < -20 - W || x > 2 * W) continue;
      const planet = m.k === 'A' || m.k === 'B', c = m.k === 'A' ? A : m.k === 'B' ? B : 'rgba(216,220,227,.5)';
      const h = Math.max(planet ? 14 : 5, deep * Math.sqrt(m.d)); // square root, so that shallow dips can be seen
      g.strokeStyle = c; g.lineWidth = planet ? 2.5 : 1.2; g.beginPath(); g.moveTo(x, top); g.lineTo(x, top + h); g.stroke();
      if (planet && !run.lost) { // no timetable once the planet is lost
        const on = X(m.t - m.oc); // where it would be if transits were evenly spaced
        g.lineWidth = 1.2; g.beginPath(); g.moveTo(on - 4, top - 13); g.lineTo(on + 4, top - 13); g.lineTo(on, top - 5); g.closePath(); g.stroke();
      }
    }
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2 + .5, 0); g.lineTo(W / 2 + .5, H); g.stroke();
    g.fillStyle = MUTED; g.textAlign = 'left'; g.fillText('Brightness', 0, H - 6); g.textAlign = 'right'; g.fillText(t < 1000 ? `Day ${Math.round(t)}` : `Year ${(t / 365.25).toFixed(1)}`, W, H - 6);
  }

  // ---------- Chart ----------
  const UNITS = [[1, 'days'], [1 / 24, 'hours'], [1 / 1440, 'minutes']];
  function drawChart() {
    const single = $('single').checked, keys = mode === 't' ? ['A', 'B'] : ['P', 'S'], cols = [A, B], on = [$('show-a').checked, $('show-b').checked && !single];
    const L = 34, R = 356, top = 20, bot = 158, mid = (top + bot) / 2;
    const pts = keys.map((k, i) => on[i] && table[k] ? run.ev[k].map((e, j) => [mode === 't' ? e.n : e.t / 365.25, table[k].oc[j]]) : []);
    const all = pts.flat(), most = Math.max(...all.map(q => Math.abs(q[1])), 0), [size, unit] = UNITS.find(u => most >= u[0]) || UNITS[2];
    const need = Math.max(most / size, 1) * 1.08, pow = 10 ** Math.floor(Math.log10(need)), lim = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(v => v * pow >= need) * pow;
    const xs = all.map(q => q[0]), x0 = mode === 't' ? Math.min(...xs, 1) - 0.5 : 0, x1 = Math.max(...xs, x0 + 1) + (mode === 't' ? 0.5 : 0);
    const X = v => L + (v - x0) / (x1 - x0) * (R - L), Y = v => mid - v / size / lim * (bot - top) / 2, n1 = v => +v.toFixed(2);
    let h = [lim, 0, -lim].map(v => `<path d="M${L} ${Y(v * size)}H${R}" stroke="rgba(255,255,255,${v ? .1 : .3})"/><text x="${L - 5}" y="${Y(v * size) + 3}" text-anchor="end">${v > 0 ? '+' : v < 0 ? '−' : ''}${n1(Math.abs(v))}</text>`).join('');
    h += `<text x="${L}" y="10">${unit[0].toUpperCase() + unit.slice(1)} late (+) or early (−)</text>`;
    const step = [1, 2, 5, 10, 20, 50].find(s => (x1 - x0) / s <= 7) || 100;
    for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) if (v > 0 && X(v) < R - 75) h += `<text x="${X(v)}" y="172" text-anchor="middle">${v}</text>`;
    h += `<text x="${R}" y="172" text-anchor="end">${mode === 't' ? 'planet’s orbits' : 'years'}</text>`;
    pts.forEach((list, i) => {
      if (!list.length) return;
      const d = 'M' + list.map(q => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join('L');
      h += `<path d="${d}" fill="none" stroke="${cols[i]}" stroke-width="${mode === 't' ? 1 : 1.6}" opacity="${mode === 't' ? .4 : 1}"/>`;
      if (mode === 't') h += list.map(q => `<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="2.8" fill="${cols[i]}"/>`).join('');
    });
    $('chart').innerHTML = h + `<path id="now" d="M0 ${top}V${bot}" stroke="rgba(255,255,255,.45)"/>`;
    const line = table.A || table.B;
    run.chartX = time => Math.max(L, Math.min(R, X(mode === 't' ? (line ? (time - line.t0) / line.P : 0) : time / 365.25)));

    $('lab-a').textContent = mode === 't' ? (single ? 'Transits' : 'Across star A') : 'B in front of A'; $('lab-b').textContent = mode === 't' ? 'Across star B' : 'A in front of B';
    $('wrap-b').hidden = single;
    const peak = k => table[k] ? Math.max(...table[k].oc.map(Math.abs)) : 0;
    let say;
    if (run.lost) say = `${run.hit ? 'The planet hits a star' : 'The planet is thrown out'} after ${run.lost > 730 ? `${(run.lost / 365.25).toFixed(1)} years` : `${Math.round(run.lost)} days`}. Try moving it further out.`;
    else if (mode === 't') say = single ? 'With one star, every transit is right on time.' : `Transits come up to ${span(peak('A'))} off schedule across star A, and up to ${span(peak('B'))} across star B.`;
    else if (single) say = 'One star has nothing to eclipse it.';
    else {
      const m = Math.max(peak('P'), peak('S'));
      say = p.mp < 0.0005 ? 'With a weightless planet, the eclipses run like clockwork. Give it some mass.' : m * 1440 < 1 ? 'The planet moves the eclipses by less than a minute. Try making it heavier.'
        : `The planet’s pull moves the eclipses by up to ${span(m)} over ${Math.round(run.end / 365.25)} years.`;
    }
    $('say').textContent = say;
  }

  // ---------- Controls ----------
  const MAXMP = 13, far = () => [base.ab * 1.6, base.ab * 7];
  function show() { // sliders and labels follow p
    const [lo, hi] = far();
    $('s-a').value = 1000 * Math.log(p.ap / lo) / Math.log(hi / lo); $('s-p').value = 1000 * Math.cbrt(p.mp / MAXMP);
    $('s-m').value = 1000 * (p.m2 / p.m1 - 0.1) / 0.9; $('s-e').value = p.eb * 1000;
  }
  function words() {
    const single = $('single').checked;
    $('o-a').textContent = `${p.ap.toFixed(2)} AU`; $('o-p').textContent = p.mp < 0.0005 ? 'none' : `${p.mp < 1 ? p.mp.toFixed(2) : p.mp.toFixed(1)} Jupiters`;
    $('o-m').textContent = `${p.m2.toFixed(2)} Suns`; $('o-e').textContent = p.eb.toFixed(2);
    for (const id of ['s-a', 's-p', 's-m', 's-e']) $(id).setAttribute('aria-valuetext', $(id.replace('s-', 'o-')).textContent);
    $('name').textContent = edited ? `Based on ${base.name}` : base.name;
    $('year').textContent = `${Math.round(run.Pp)}-day year`;
    $('blurb').textContent = single ? 'Now there is one star with the mass of both. Same planet, same distance, no surprises.' : edited ? 'Your own version. The planet and stars all pull on each other, so changing one changes everything.' : base.blurb;
  }
  let settle;
  function update(quick) {
    simulate(quick); words(); drawChart(); if (!playing) paint();
    clearTimeout(settle); if (quick) settle = setTimeout(() => update(false), 220);
  }
  const edit = (id, f) => $(id).addEventListener('input', e => { f(+e.target.value); edited = true; update(true); });
  edit('s-a', v => { const [lo, hi] = far(); p.ap = lo * (hi / lo) ** (v / 1000); });
  edit('s-p', v => { p.mp = MAXMP * (v / 1000) ** 3; });
  edit('s-m', v => { p.m2 = p.m1 * (0.1 + 0.9 * v / 1000); p.r2 = base.r2 * (p.m2 / base.m2) ** 0.9; });
  edit('s-e', v => { p.eb = v / 1000; });
  function choose(s) { base = s; p = { ...s }; edited = false; t = 0; view = 1; $('single').checked = false; show(); update(false); }
  REAL.forEach(s => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.name; b.onclick = () => choose(s); $('presets').append(b); });
  $('single').addEventListener('input', () => update(false));
  $('show-a').addEventListener('input', () => update(false)); $('show-b').addEventListener('input', () => update(false));
  const tab = m => { mode = m; $('tab-t').setAttribute('aria-pressed', m === 't'); $('tab-e').setAttribute('aria-pressed', m === 'e'); drawChart(); if (!playing) paint(); };
  $('tab-t').onclick = () => tab('t'); $('tab-e').onclick = () => tab('e');
  const setPlay = v => { playing = v; $('play').textContent = v ? 'Pause' : 'Play'; };
  $('play').onclick = () => setPlay(!playing);

  let grab = null;
  curve.addEventListener('pointerdown', e => { grab = { x: e.clientX, t, was: playing }; setPlay(false); curve.setPointerCapture(e.pointerId); });
  curve.addEventListener('pointermove', e => {
    if (!grab) return; const wide = run.Pp * (curve.clientWidth < 600 ? 0.9 : 1.7);
    t = Math.max(0, Math.min(run.end, grab.t - (e.clientX - grab.x) / curve.clientWidth * wide)); paint();
  });
  const drop = () => { if (grab) { setPlay(grab.was); grab = null; } };
  curve.addEventListener('pointerup', drop); curve.addEventListener('pointercancel', drop);

  // ---------- Clock ----------
  function paint() {
    flash = null; for (const m of run.marks) { if (m.t > t) break; if (m.k === 'A' || m.k === 'B') flash = m; }
    drawSky(); drawCurve();
    const now = $('now'); if (now) now.setAttribute('transform', `translate(${run.chartX(Math.min(t, run.end)).toFixed(1)} 0)`);
  }
  let before = 0, hold = 0;
  function frame(ms) {
    const dt = Math.min(0.05, (ms - before) / 1000); before = ms;
    if (visible && playing) {
      if (t >= run.end) { hold += dt; if (hold > 2.5) { t = 0; hold = 0; } } else t = Math.min(run.end, t + dt * run.Pp / 16); // one planet orbit every 16 seconds
      paint();
    }
    requestAnimationFrame(frame);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(document.querySelector('.toy'));
  addEventListener('resize', () => { if (!playing) paint(); });

  setPlay(playing); choose(REAL[0]); paint(); requestAnimationFrame(frame);
})();
