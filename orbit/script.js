// Orbital parameters.
// Axes: x = north on the sky, y = east, z = towards Earth. The star is at the centre and the sky is the x–y plane.
(() => {
  const D = Math.PI / 180, TAU = 2 * Math.PI, { sin, cos, sqrt, abs, max, min, PI } = Math;
  const $ = id => document.getElementById(id);
  const FIRST = { a: 0.6, e: 0.35, i: 55, O: 40, w: 60, v: 70 }, o = { ...FIRST };

  const fmt = (x, n) => x.toFixed(n), degs = x => `${Math.round(x)}°`;
  // "what" explains each one; "but" is a note for the special cases where it has no meaning
  const ELEMENTS = {
    a: { sym: 'a', name: 'Semi-major axis', c: '#f2f4f7', lo: 0.2, hi: 1, step: 0.005, show: x => `${fmt(x, 2)} AU`,
      what: 'The size of the orbit: half the length of the ellipse.', but: () => '' },
    e: { sym: 'e', name: 'Eccentricity', c: '#c9a6ff', lo: 0, hi: 0.95, step: 0.005, show: x => fmt(x, 2),
      what: 'How stretched the orbit is. Zero is a circle. As it grows, the star sits further from the centre.', but: () => '' },
    i: { sym: 'i', name: 'Inclination', c: '#6fdc7c', lo: 0, hi: 180, step: 0.5, show: degs,
      what: 'How far the orbit is tilted from the plane of the sky. 0° is face-on to Earth and 90° is edge-on.', but: () => '' },
    O: { sym: 'Ω', name: 'Longitude of the ascending node', c: '#ffc46b', lo: 0, hi: 360, step: 1, show: degs,
      what: 'Which way the tilted orbit is turned on the sky. Measured from north to the ascending node, where the planet comes up through the plane towards us.',
      but: () => flat() ? 'With no tilt there’s no node, so Ω has no meaning.' : '' },
    w: { sym: 'ω', name: 'Argument of periastron', c: '#ff8fb1', lo: 0, hi: 360, step: 1, show: degs,
      what: 'Which way the ellipse points. Measured along the orbit from the ascending node to periastron, the planet’s closest point to the star.',
      but: () => o.e < 0.005 ? 'A circle has no closest point, so ω has no meaning.' : flat() ? 'With no tilt there’s no node, so ω has no meaning.' : '' },
    v: { sym: 'ν', name: 'True anomaly', c: '#8cc4ff', lo: 0, hi: 360, step: 0.5, show: degs,
      what: 'Where the planet is right now, measured from periastron. It’s the only one that changes as the planet moves.',
      but: () => o.e < 0.005 ? 'A circle has no closest point, so ν has no fixed starting line.' : '' }
  };

  // ---------- The orbit ----------
  const dist = v => o.a * (1 - o.e * o.e) / (1 + o.e * cos(v));
  const flat = () => sin(o.i * D) < 0.02;
  // direction at angle u along the orbit from the ascending node
  function along(u) {
    const c = cos(u), s = sin(u), O = o.O * D, i = o.i * D;
    return [cos(O) * c - sin(O) * s * cos(i), sin(O) * c + cos(O) * s * cos(i), s * sin(i)];
  }
  const at = (v, r = dist(v)) => along(v + o.w * D).map(q => q * r);
  const meanFrom = v => { const E = 2 * Math.atan2(sqrt(1 - o.e) * sin(v / 2), sqrt(1 + o.e) * cos(v / 2)); return ((E - o.e * sin(E)) % TAU + TAU) % TAU; };
  function trueFrom(M) {
    let E = o.e > 0.8 ? PI : M; for (let k = 0; k < 60; k++) { const d = (E - o.e * sin(E) - M) / (1 - o.e * cos(E)); E -= d; if (abs(d) < 1e-12) break; }
    return ((2 * Math.atan2(sqrt(1 + o.e) * sin(E / 2), sqrt(1 - o.e) * cos(E / 2))) % TAU + TAU) % TAU;
  }

  // ---------- Camera ----------
  const canvas = $('view'), START = { az: -18 * D, el: 27 * D };
  const cam = { ...START }; let goal = null, scale = 0, picked = 'i', playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, visible = true, dirty = true;
  const calm = !playing;
  function turnTo(name) {
    let g = START;
    if (name === 'earth') g = { az: PI, el: PI / 2 };
    const turn = ((g.az - cam.az) % TAU + TAU + PI) % TAU - PI;
    goal = { az: cam.az + turn, el: g.el }; if (calm) { Object.assign(cam, goal); goal = null; } dirty = true;
  }

  // ---------- Drawing ----------
  function draw() {
    const d = min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
    const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    const R = max(0.85, o.a * (1 + o.e) * 1.04); // radius of the piece of sky we draw, in AU
    const px = min(W * 0.44, H * 0.40), want = px / R; scale += (want - scale) * (scale && !calm ? 0.18 : 1); if (abs(want - scale) > 0.05) dirty = true;
    const ca = cos(cam.az), sa = sin(cam.az), ce = cos(cam.el), se = sin(cam.el), X0 = W / 2, Y0 = H / 2 + 14;
    const P = q => { // to screen: x, y, depth (positive = nearer to the viewer)
      const z = q[0] * ce * ca + q[1] * ce * sa + q[2] * se, f = 6 * px / (6 * px - z * scale);
      return [X0 + (-q[0] * sa + q[1] * ca) * scale * f, Y0 - (-q[0] * se * ca - q[1] * se * sa + q[2] * ce) * scale * f, z];
    };
    const all = $('all').checked, on = k => k === picked, seen = k => on(k) || all, fade = k => on(k) ? 1 : 0.5;
    const path = pts => { g.beginPath(); pts.forEach((q, k) => { const s = P(q); k ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); };
    const line = (pts, c, w = 1, dash = []) => { path(pts); g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
    const dot = (q, r, c) => { const s = P(q); g.fillStyle = c; g.beginPath(); g.arc(s[0], s[1], r, 0, 7); g.fill(); };
    const words = (t, q, c, dx = 0, dy = 0, font = '12px') => {
      const s = P(q); g.font = `${font} Inter,system-ui,sans-serif`; g.textBaseline = 'middle';
      const wide = g.measureText(t).width, left = s[0] + dx - (dx > 0 ? 0 : dx < 0 ? wide : wide / 2), x = max(2, min(W - wide - 2, left)); // keep it on the canvas
      g.textAlign = 'left'; g.lineWidth = 4; g.strokeStyle = '#05060a'; g.strokeText(t, x, s[1] + dy); g.fillStyle = c; g.fillText(t, x, s[1] + dy);
    };
    const circle = (r, n = 96) => Array.from({ length: n + 1 }, (_, k) => [r * cos(k / n * TAU), r * sin(k / n * TAU), 0]);
    const mul = (q, k) => q.map(v => v * k), node = along(0), round = o.e < 0.005;
    const orbit = Array.from({ length: 241 }, (_, k) => { const E = k / 240 * TAU; return at(2 * Math.atan2(sqrt(1 + o.e) * sin(E / 2), sqrt(1 - o.e) * cos(E / 2))); });

    // the plane of the sky
    path(circle(R)); g.fillStyle = 'rgba(140,196,255,.055)'; g.fill(); line(circle(R), 'rgba(255,255,255,.22)');
    line([[-R, 0, 0], [R, 0, 0]], 'rgba(255,255,255,.12)'); line([[0, -R, 0], [0, R, 0]], 'rgba(255,255,255,.12)');
    const fromEarth = cam.el > 80 * D;
    if (seen('O')) words('North', [R * 1.07, 0, 0], '#9199a8');
    if (!fromEarth && cam.el < 70 * D) words('Plane of the sky', [-R * 0.72, -R * 0.72, 0], '#9199a8', 0, 14);

    // the orbit: bright on our side of the sky plane, dim behind it
    path(orbit); g.fillStyle = 'rgba(242,244,247,.05)'; g.fill();
    const strokeOrbit = front => {
      let run = [], colour = ''; // join neighbouring pieces, so that see-through lines don't look dotted
      const flush = () => { if (run.length) line(run, colour, on('a') || on('e') ? 2.4 : 1.8); run = []; };
      for (let k = 0; k < 240; k++) {
        const m = mul(orbit[k].map((v, j) => v + orbit[k + 1][j]), 0.5), c = m[2] >= -1e-9 ? '#f2f4f7' : 'rgba(242,244,247,.38)';
        if ((P(m)[2] >= 0) !== front) { flush(); continue; }
        if (c !== colour) { flush(); colour = c; }
        if (!run.length) run.push(orbit[k]);
        run.push(orbit[k + 1]);
      }
      flush();
    };
    strokeOrbit(false);

    // towards Earth
    if (!fromEarth) {
      const top = R * 0.98; line([[0, 0, 0], [0, 0, top]], 'rgba(255,255,255,.4)', 1, [3, 5]);
      words('To Earth', [0, 0, top], '#9199a8', 0, cam.el >= -10 * D ? -10 : 10);
    }

    // nodes and periastron
    const peri = at(0), nodeR = dist(-o.w * D), downR = dist(PI - o.w * D), ref = min(R * 0.95, max(o.a * 0.9, R * 0.45));
    if (!flat() && (seen('O') || seen('w') || seen('i'))) {
      line([mul(node, nodeR), mul(node, -downR)], 'rgba(255,196,107,.65)', 1.2, [6, 5]);
    }
    if (!round && (seen('w') || seen('v'))) line([[0, 0, 0], peri], 'rgba(255,143,177,.75)', 1.2, [6, 5]);

    // an angle: a filled wedge, an arc with an arrowhead, and its symbol
    function angle(k, dir, from, to, r) {
      if (!seen(k)) return; const { c, sym } = ELEMENTS[k], n = max(8, Math.ceil(abs(to - from) * 24)), a = abs(to - from);
      const pts = Array.from({ length: n + 1 }, (_, j) => mul(dir(from + (to - from) * j / n), r));
      g.globalAlpha = on(k) ? 0.28 : 0.1; path([[0, 0, 0], ...pts]); g.closePath(); g.fillStyle = c; g.fill();
      g.globalAlpha = fade(k); line(pts, c, on(k) ? 3 : 1.6);
      if (a > 0.12) {
        const tip = P(pts[n]), back = P(mul(dir(to - Math.sign(to - from) * min(0.12, a / 2)), r)), t = Math.atan2(tip[1] - back[1], tip[0] - back[0]), h = on(k) ? 10 : 7;
        g.fillStyle = c; g.beginPath(); g.moveTo(tip[0], tip[1]); g.lineTo(tip[0] - h * cos(t - 0.45), tip[1] - h * sin(t - 0.45)); g.lineTo(tip[0] - h * cos(t + 0.45), tip[1] - h * sin(t + 0.45)); g.fill();
      }
      words(sym, mul(dir((from + to) / 2), r * 1.0 + 15 / scale), c, 0, 0, on(k) ? '600 19px' : '15px'); g.globalAlpha = 1;
    }
    const sky2 = u => [cos(u), sin(u), 0], inOrbit = along, O = o.O * D, w = o.w * D, v = o.v * D;
    const tilt = u => [-sin(O) * cos(u), cos(O) * cos(u), sin(u)]; // swings from the sky plane up to the orbit, square to the line of nodes
    if (!flat()) {
      if (seen('O')) line([[0, 0, 0], [ref * 0.62, 0, 0]], 'rgba(255,196,107,.55)', 1.2);
      angle('O', sky2, 0, O, ref * 0.5);
      if (seen('i')) { g.globalAlpha = fade('i'); line([[0, 0, 0], mul(tilt(0), ref * 0.92)], '#6fdc7c', 1.2, [2, 4]); line([[0, 0, 0], mul(tilt(o.i * D), ref * 0.92)], '#6fdc7c', 1.2, [2, 4]); g.globalAlpha = 1; }
      angle('i', tilt, 0, o.i * D, ref * 0.82);
      if (!round) angle('w', inOrbit, 0, w, ref * 0.38);
    }
    if (seen('v')) { g.globalAlpha = fade('v'); line([[0, 0, 0], at(v)], '#8cc4ff', on('v') ? 2 : 1.2); g.globalAlpha = 1; }
    angle('v', inOrbit, w, w + v, ref * 0.26);

    // size and stretch
    const mid = mul(along(w), -o.a * o.e);
    if (on('a')) { line([mid, peri], '#f2f4f7', 3); words('a', mul(mid.map((q, j) => q + peri[j]), 0.5), '#f2f4f7', 0, -15, '600 19px'); }
    if (on('a') || on('e')) {
      const s = P(mid); g.strokeStyle = '#c9a6ff'; g.lineWidth = 2; g.beginPath(); g.moveTo(s[0] - 5, s[1] - 5); g.lineTo(s[0] + 5, s[1] + 5); g.moveTo(s[0] + 5, s[1] - 5); g.lineTo(s[0] - 5, s[1] + 5); g.stroke();
      if (on('e') && !round) line([[0, 0, 0], mid], '#c9a6ff', 3);
      words('Centre', mid, '#c9a6ff', 0, 17);
    }

    // star and planet, nearest last
    const here = at(v), sr = max(4, min(13, o.a * (1 - o.e) * scale * 0.55)), sun = P([0, 0, 0]);
    const star = () => {
      const f = g.createRadialGradient(sun[0], sun[1], sr * 0.5, sun[0], sun[1], sr * 3); f.addColorStop(0, 'rgba(255,237,230,.55)'); f.addColorStop(1, 'rgba(255,237,230,0)');
      g.fillStyle = f; g.beginPath(); g.arc(sun[0], sun[1], sr * 3, 0, 7); g.fill(); dot([0, 0, 0], sr, '#ffede6');
    };
    const planet = () => dot(here, 6.5, '#8cc4ff');
    if (P(here)[2] < 0) { planet(); star(); strokeOrbit(true); } else { star(); strokeOrbit(true); planet(); }
    if (!flat() && (seen('O') || seen('w'))) {
      const s = P(mul(node, nodeR)), out = s[0] >= X0 ? 10 : -10;
      dot(mul(node, nodeR), 4.5, '#ffc46b'); dot(mul(node, -downR), 3, 'rgba(255,196,107,.6)'); words('Ascending node', mul(node, nodeR), '#ffc46b', out, 12);
    }
    if (!round && (seen('w') || seen('v') || on('e'))) { const s = P(peri); dot(peri, 4.5, '#ff8fb1'); words('Periastron', peri, '#ff8fb1', s[0] >= X0 ? 10 : -10, -12); }
  }

  // ---------- Controls ----------
  for (const [k, q] of Object.entries(ELEMENTS)) {
    const l = document.createElement('label'); l.id = 'l-' + k; l.style.setProperty('--c', q.c);
    l.innerHTML = `<b>${q.sym}</b> ${q.name} <output id="o-${k}"></output><input type="range" id="s-${k}" min="${q.lo}" max="${q.hi}" step="${q.step}" aria-label="${q.name}">`;
    $('sliders').append(l);
    const s = l.querySelector('input'), pick = () => { if (picked !== k) { picked = k; refresh(); } };
    s.addEventListener('focus', pick); l.addEventListener('pointerdown', pick);
    s.addEventListener('input', () => { o[k] = +s.value; picked = k; if (k === 'v') setPlay(false); refresh(); });
  }
  function refresh() {
    const q = ELEMENTS[picked];
    for (const k in ELEMENTS) { $('l-' + k).classList.toggle('on', k === picked); live(k); }
    $('sym').textContent = q.sym; $('sym').style.color = q.c; $('name').textContent = q.name; $('what').textContent = q.what;
    $('but').textContent = q.but(); dirty = true;
  }
  function live(k) { const t = ELEMENTS[k].show(o[k]); $('o-' + k).textContent = t; $('s-' + k).value = o[k]; $('s-' + k).setAttribute('aria-valuetext', t); }
  $('reset').onclick = () => { Object.assign(o, FIRST); turnTo('start'); refresh(); };
  $('all').addEventListener('input', () => { dirty = true; });
  document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => turnTo(b.dataset.view); });
  const setPlay = q => { playing = q; $('play').textContent = q ? 'Pause' : 'Play'; };
  $('play').onclick = () => setPlay(!playing);

  let grab = null;
  canvas.addEventListener('pointerdown', e => { grab = [e.clientX, e.clientY]; goal = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!grab) return; cam.az -= (e.clientX - grab[0]) * 0.008; cam.el = max(-PI / 2, min(PI / 2, cam.el + (e.clientY - grab[1]) * 0.008)); grab = [e.clientX, e.clientY]; dirty = true;
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { grab = null; });
  addEventListener('resize', () => { dirty = true; });
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(document.querySelector('.toy'));

  // ---------- Clock ----------
  let before = 0;
  function frame(ms) {
    const dt = min(0.05, (ms - before) / 1000); before = ms;
    if (visible) {
      if (goal) { cam.az += (goal.az - cam.az) * 0.12; cam.el += (goal.el - cam.el) * 0.12; dirty = true; if (abs(goal.az - cam.az) + abs(goal.el - cam.el) < 0.001) { Object.assign(cam, goal); goal = null; } }
      if (playing) { o.v = trueFrom((meanFrom(o.v * D) + dt * TAU / 14) % TAU) / D; live('v'); dirty = true; } // one orbit every 14 seconds
      if (dirty) { dirty = false; draw(); }
    }
    requestAnimationFrame(frame);
  }
  setPlay(playing); refresh(); requestAnimationFrame(frame);
})();
