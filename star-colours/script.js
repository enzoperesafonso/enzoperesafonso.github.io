// What colour are the stars?
// Star colours: Harre & Heller (2021), "Digital color codes of stars", arXiv:2101.06254.
(() => {
  // [type, temperature (K), the paper's hex code]
  const STARS = [
    ['M9V',2400,'#ff842d'],['M6V',2800,'#ffa548'],['M4V',3200,'#ffa24c'],['M2V',3600,'#ffa153'],
    ['M0V',3900,'#ffa25a'],['K8V',4000,'#ffa35e'],['K6.5V',4200,'#ffa868'],['K4V',4600,'#ffbc87'],
    ['K2.5V',5000,'#ffd1a7'],['K0V',5300,'#ffdec0'],['G8V',5500,'#ffe5cf'],['G2V',5800,'#ffede6'],
    ['F8V',6200,'#f3edff'],['F4V',6600,'#d7d9ff'],['F0V',7200,'#b8c5ff'],['A8V',7600,'#abbcff'],
    ['A4V',8400,'#8da6ff'],['A0V',9600,'#7d99ff'],['B8V',12000,'#718fff'],['B5V',16000,'#6988ff'],
    ['B1V',26000,'#5f80ff'],['O8V',35000,'#5b7cff'],['O5V',40000,'#5b7bff'],['O1V',55000,'#5c7cff']
  ];
  // Blackbody colours at the same temperatures: the authors' table up to 12,000 K
  // (doi:10.5281/zenodo.4090873), and their code, spec2col, above that.
  const BLACKBODY = ["#ff6e17", "#ff8429", "#ff973e", "#ffa855", "#ffb367", "#ffb76d", "#ffbe79", "#ffca92", "#ffd5ab", "#ffddbd", "#ffe1c9", "#ffe8da", "#fff0f1", "#f7f0ff", "#dddfff", "#d0d6ff", "#bbc7ff", "#a5b8ff", "#8ca4ff", "#7894ff", "#6585ff", "#5f7fff", "#5d7eff", "#5a7aff"];
  const BLURBS = {
    M: 'We call these red dwarfs, but to the eye they would look orange. They are the most common stars in the Galaxy.',
    K: 'Orange fades towards cream as the star gets hotter. K dwarfs burn steadily for tens of billions of years.',
    G: 'Almost white, with only a hint of warmth. The Sun lives here, and it isn’t the bright yellow we draw.',
    F: 'The tipping point: stars pass through white around here and start turning blue.',
    A: 'Clearly blue now. Many of the brightest stars in the night sky are A stars.',
    B: 'Hot, blue and short-lived. Getting hotter barely changes the colour any more.',
    O: 'The hottest and rarest. Most of their light is ultraviolet, which our eyes can’t see.'
  };
  const PRESETS = [['TRAPPIST-1',0],['Proxima Centauri',1],['Epsilon Eridani',8],['The Sun',11],['Altair',15],['Vega',17]];

  const $ = id => document.getElementById(id);
  const slider = $('slider'), compare = $('compare'), screen = $('screen');
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const hex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const encode = v => v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; // sRGB curve
  const shown = h => screen.checked ? rgb(h).map(encode) : rgb(h);

  // ---------- Star ----------
  const canvas = $('star');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let now = shown(STARS[11][2]), nowBB = shown(BLACKBODY[11]), goal = now, goalBB = nowBB;
  let gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
  let uni = null, visible = true;

  const FRAG = `precision highp float;
  uniform vec2 res; uniform float t, split; uniform vec3 a, b;
  float hash(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  void main(){
    float R=.36*min(res.x,res.y);
    vec2 p=(gl_FragCoord.xy-.5*res)/R; float r=length(p);
    float px=1./R;
    vec3 c=mix(a,b,split*smoothstep(-px,px,p.x));
    float z=sqrt(max(0.,1.-r*r)), m=1.-z;
    float limb=1.-.38*m-.22*m*m;
    float s=sin(t*.05),k=cos(t*.05);
    vec3 q=vec3(k*p.x+s*z,p.y,k*z-s*p.x);
    float g=.6*noise(q*22.+t*.08)+.4*noise(q*48.-t*.1);
    float disc=1.-smoothstep(1.-1.5*px,1.+1.5*px,r);
    vec3 surf=c*limb*(1.-.09*g);
    float edge=min(res.x,res.y)*.5/R;
    float glow=.30*exp(-(r-1.)*7.)*(1.-smoothstep(1.,edge,r));
    glow*=step(1.-2.*px,r);
    float line=split*(1.-smoothstep(.8*px,1.8*px,abs(p.x)))*disc;
    vec3 col=mix(c*glow,surf,disc); col=mix(col,vec3(.02,.024,.04),line);
    gl_FragColor=vec4(col,max(disc,glow));
  }`;

  if (gl) {
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      const loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uni = Object.fromEntries(['res', 't', 'split', 'a', 'b'].map(n => [n, gl.getUniformLocation(prog, n)]));
    } else gl = null;
  }
  const flat = gl ? null : canvas.getContext('2d'); // plain disc if WebGL is unavailable

  function paint(time) {
    const d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (gl) {
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uni.res, w, h); gl.uniform1f(uni.t, time); gl.uniform1f(uni.split, compare.checked ? 1 : 0);
      gl.uniform3fv(uni.a, now); gl.uniform3fv(uni.b, nowBB);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (flat) {
      const R = 0.36 * Math.min(w, h);
      flat.clearRect(0, 0, w, h);
      [[now, 0.5, 1.5], [compare.checked ? nowBB : now, -0.5, 0.5]].forEach(([c, from, to]) => {
        flat.fillStyle = hex(c); flat.beginPath(); flat.arc(w / 2, h / 2, R, from * Math.PI, to * Math.PI); flat.fill();
      });
    }
  }
  const ease = (c, g) => c.map((v, i) => v + (g[i] - v) * 0.14);
  function frame(ms) {
    if (visible) { now = ease(now, goal); nowBB = ease(nowBB, goalBB); paint(ms / 1000); }
    requestAnimationFrame(frame);
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(e => { visible = e[e.length - 1].isIntersecting; }).observe(canvas);

  // ---------- Chart: star spectrum, blackbody and eye response, 300 to 1000 nm ----------
  const N = SPECTRA[0].length, BASE = 150, TOP = 8;
  const nmAt = k => 300 + 2 * k, X = nm => (nm - 300) / 700 * 360;
  const path = v => 'M' + v.map((y, k) => `${X(nmAt(k)).toFixed(1)} ${(BASE - (BASE - TOP) * y).toFixed(1)}`).join('L');
  const close = d => `${d}L360 ${BASE}L0 ${BASE}Z`;
  CONES.forEach((c, k) => $('cone' + k).setAttribute('d', close(path(c.map(v => v / 999)))));
  $('band').setAttribute('x', X(380)); $('band').setAttribute('width', X(750) - X(380));
  $('ticks').innerHTML = [400, 500, 600, 700, 800, 900].map(nm => `<text x="${X(nm)}" y="164" text-anchor="middle">${nm}</text>`).join('');

  function drawChart(i) {
    const T = STARS[i][1], star = path(SPECTRA[i].map(v => v / 999));
    const planck = Array.from({ length: N }, (_, k) => { const w = nmAt(k) * 1e-9; return 1 / (w ** 5 * Math.expm1(0.014387769 / (w * T))); });
    const top = Math.max(...planck);
    $('star-line').setAttribute('d', star);
    $('area').setAttribute('d', close(star));
    $('bb-line').setAttribute('d', path(planck.map(v => v / top * BB_TOP[i])));
    $('g-star').style.display = $('show-star').checked ? '' : 'none';
    $('bb-line').style.display = $('show-bb').checked ? '' : 'none';
    $('g-eye').style.display = $('show-eye').checked ? '' : 'none';
  }

  // ---------- Controls ----------
  function update() {
    const i = +slider.value, [type, T, code] = STARS[i];
    goal = shown(code); goalBB = shown(BLACKBODY[i]);
    const h = hex(goal), temp = `${T.toLocaleString('en')} K`;
    $('type').textContent = type; $('temp').textContent = temp;
    $('hexval').textContent = h; $('swatch').style.background = h; $('copied').textContent = 'copy';
    $('blurb').textContent = BLURBS[type[0]];
    slider.setAttribute('aria-valuetext', `${type}, ${temp}`);
    $('split-labels').hidden = !compare.checked;
    canvas.setAttribute('aria-label', compare.checked
      ? `Left half: a ${type} star, ${h}. Right half: a blackbody at the same temperature, ${hex(goalBB)}.`
      : `A ${type} star in its computed colour, ${h}`);
    const n = STARS.length;
    $('track').style.background = `linear-gradient(90deg,${STARS.map((s, k) => `${hex(shown(s[2]))} ${100 * k / n}% ${100 * (k + 1) / n}%`).join(',')})`;
    drawChart(i);
    const cool = T <= 12000; // which model library this star's spectrum comes from
    $('source').textContent = cool ? 'PHOENIX' : 'TLUSTY';
    $('source').href = cool ? 'https://phoenix.astro.physik.uni-goettingen.de/' : 'http://svo2.cab.inta-csic.es/theory/newov2/';
    $('source').title = `Model spectrum from ${cool ? 'PHOENIX (Husser et al. 2013)' : 'TLUSTY (Lanz & Hubeny), via the SVO model server'}`;
    if (calm) { now = goal; nowBB = goalBB; paint(0); }
  }
  [slider, compare, screen, $('show-star'), $('show-bb'), $('show-eye')].forEach(el => el.addEventListener('input', update));

  [...'MKGFABO'].forEach(c => {
    const s = document.createElement('span');
    s.textContent = c; s.style.flex = STARS.filter(x => x[0][0] === c).length + ' 0 0';
    $('letters').append(s);
  });
  PRESETS.forEach(([name, i]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name;
    b.onclick = () => { slider.value = i; update(); };
    $('presets').append(b);
  });
  $('hex').onclick = async () => {
    try { await navigator.clipboard.writeText($('hexval').textContent); $('copied').textContent = 'copied'; }
    catch { $('copied').textContent = 'select to copy'; }
  };

  update();
  if (calm) addEventListener('resize', () => paint(0)); else requestAnimationFrame(frame);
})();
