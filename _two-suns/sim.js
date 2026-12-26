// Three bodies (two stars, one planet) under Newtonian gravity, all in one plane.
// Units: AU, days, solar masses. x is across our view; +y points at Earth.
const Sim = (() => {
  const G = 0.01720209895 ** 2, C = 173.1446327, MJUP = 9.5458e-4, RSUN = 0.00465047, RJUP = 4.7789e-4;

  // Position and velocity on a Kepler orbit, from orbit elements (angles in radians, lam = mean anomaly + w).
  function kepler(mu, a, e, w, lam) {
    const M = lam - w; let E = M + e * Math.sin(M);
    for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const n = Math.sqrt(mu / a ** 3), b = Math.sqrt(1 - e * e), d = 1 - e * Math.cos(E);
    const x = a * (Math.cos(E) - e), y = a * b * Math.sin(E), u = -a * n * Math.sin(E) / d, v = a * n * b * Math.cos(E) / d;
    const c = Math.cos(w), s = Math.sin(w);
    return [x * c - y * s, x * s + y * c, u * c - v * s, u * s + v * c];
  }

  // p: {m1,m2,ab,eb,wb,lb, mp,ap,ep,wp,lp, r1,r2}; angles in degrees. opt: {days, steps}
  function run(p, opt = {}) {
    const D = Math.PI / 180, m = [p.m1, p.m2, p.mp * MJUP], M12 = m[0] + m[1];
    const single = !!opt.single;
    const o = kepler(G * (M12 + m[2]), p.ap, p.ep, p.wp * D, p.lp * D);
    const s = new Float64Array(12); // x,y ×3 then vx,vy ×3
    const b = single ? [0, 0, 0, 0] : kepler(G * M12, p.ab, p.eb, p.wb * D, p.lb * D);
    const fp = m[2] / (M12 + m[2]), f1 = single ? 0 : m[1] / M12, f2 = single ? 0 : m[0] / M12;
    for (const [k, j] of [[0, 0], [6, 2]]) for (let i = 0; i < 2; i++) {
      s[k + i] = -fp * o[j + i] - f1 * b[j + i];
      s[k + 2 + i] = -fp * o[j + i] + f2 * b[j + i];
      s[k + 4 + i] = (1 - fp) * o[j + i];
    }
    const Pb = 2 * Math.PI * Math.sqrt(p.ab ** 3 / (G * M12)), Pp = 2 * Math.PI * Math.sqrt(p.ap ** 3 / (G * (M12 + m[2])));
    const peri = 1 - p.eb;
    const dt = Math.min(Pb / (opt.steps || 150) * Math.max(0.2, peri ** 1.5), Pp / 400), n = Math.ceil((opt.days || Pp * (opt.orbits || 30)) / dt);
    const path = new Float32Array((n + 1) * 6), acc = new Float64Array(6);
    const pairs = single ? [[0, 2]] : [[0, 1], [0, 2], [1, 2]];
    const mm = single ? [M12, 0, m[2]] : m;
    function force() {
      acc.fill(0);
      for (const [i, j] of pairs) {
        const dx = s[2 * j] - s[2 * i], dy = s[2 * j + 1] - s[2 * i + 1], r2 = dx * dx + dy * dy, k = G / (r2 * Math.sqrt(r2));
        acc[2 * i] += k * mm[j] * dx; acc[2 * i + 1] += k * mm[j] * dy; acc[2 * j] -= k * mm[i] * dx; acc[2 * j + 1] -= k * mm[i] * dy;
      }
    }
    // Suzuki's 4th-order leapfrog: five small steps whose errors cancel
    const w1 = 1 / (4 - Math.cbrt(4)), W = [w1, w1, 1 - 4 * w1, w1, w1];
    const ev = { A: [], B: [], P: [], S: [] }; // transits of star A, star B; primary and secondary eclipses
    let turn = Math.atan2(s[5], s[4]), last = turn, lost = 0, hit = false;
    const prev = new Float64Array(12);
    // time when body j passes the centre of body i as seen from Earth (cubic Hermite through the step)
    function cross(i, j, t) {
      const f0 = prev[2 * j] - prev[2 * i], f1 = s[2 * j] - s[2 * i];
      if (f0 * f1 > 0 || f0 === f1) return null;
      const d0 = (prev[6 + 2 * j] - prev[6 + 2 * i]) * dt, d1 = (s[6 + 2 * j] - s[6 + 2 * i]) * dt;
      const h = u => { const v = 1 - u; return f0 * (1 + 2 * u) * v * v + d0 * u * v * v + f1 * u * u * (3 - 2 * u) - d1 * u * u * v; };
      let lo = 0, hi = 1; for (let k = 0; k < 50; k++) { const c = (lo + hi) / 2; (h(c) > 0) === (f0 > 0) ? lo = c : hi = c; }
      const u = (lo + hi) / 2, y = k => prev[2 * k + 1] + u * (s[2 * k + 1] - prev[2 * k + 1]);
      const front = Math.max(y(i), y(j)), speed = Math.abs((s[6 + 2 * j] - s[6 + 2 * i]) * u + (prev[6 + 2 * j] - prev[6 + 2 * i]) * (1 - u));
      return { t: t + u * dt - front / C, d: y(j) - y(i), speed }; // light from nearer bodies reaches us sooner
    }
    let k = 0;
    for (; k <= n; k++) {
      for (let i = 0; i < 6; i++) path[6 * k + i] = s[i];
      if (k === n) break;
      prev.set(s);
      for (const w of W) {
        const h = w * dt;
        for (let i = 0; i < 6; i++) s[i] += s[6 + i] * h / 2;
        force(); for (let i = 0; i < 6; i++) s[6 + i] += acc[i] * h;
        for (let i = 0; i < 6; i++) s[i] += s[6 + i] * h / 2;
      }
      const ang = Math.atan2(s[5], s[4]); let da = ang - last; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; turn += da; last = ang;
      const orbit = Math.round((turn - Math.PI / 2) / (2 * Math.PI)), t = k * dt;
      const a = cross(0, 2, t); if (a && a.d > 0) ev.A.push({ t: a.t, n: orbit, speed: a.speed });
      if (!single) {
        const c = cross(1, 2, t); if (c && c.d > 0) ev.B.push({ t: c.t, n: orbit, speed: c.speed });
        const g = cross(0, 1, t); if (g) (g.d > 0 ? ev.P : ev.S).push({ t: g.t, speed: g.speed });
      }
      const r = Math.hypot(s[4], s[5]);
      const near = Math.min(Math.hypot(s[4] - s[0], s[5] - s[1]) / p.r1, single ? 9e9 : Math.hypot(s[4] - s[2], s[5] - s[3]) / p.r2) / RSUN;
      if (r > 5 * p.ap || near < 1 || !(r < 1e9)) { lost = t; hit = near < 1; k++; for (let i = 0; i < 6; i++) path[6 * k + i] = s[i]; break; }
    }
    return { path, dt, n: k, ev, lost, hit, Pb, Pp };
  }

  // Straight-line timetable through [number, time] pairs, and how early or late each one is.
  function late(list) {
    const N = list.length; if (N < 3) return null;
    let mx = 0, my = 0; for (const [x, y] of list) { mx += x / N; my += y / N; }
    let a = 0, b = 0; for (const [x, y] of list) { a += (x - mx) * (y - my); b += (x - mx) ** 2; }
    const P = a / b; return { P, t0: my - P * mx, oc: list.map(([x, y]) => y - my - P * (x - mx)) };
  }

  // Inner edge of stable circular orbits (Holman & Wiegert 1999, eq. 3), in AU.
  const edge = (ab, e, mu) => ab * (1.60 + 5.10 * e - 2.22 * e * e + 4.12 * mu - 4.27 * e * mu - 5.09 * mu * mu + 4.61 * e * e * mu * mu);

  return { run, late, edge, MJUP, RSUN, RJUP, G };
})();
if (typeof module !== 'undefined') module.exports = Sim;
