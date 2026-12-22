// Starfield background: drifting stars, the occasional passing space telescope,
// and a supernova (with a lingering remnant) when you double-click near a star.

(() => {
    const canvas = document.getElementById('starfield');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const assets = canvas.dataset.assets || '/assets/images/';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;

    function resizeCanvas() {
        const oldWidth = width;
        const oldHeight = height;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Keep the stars spread over the new viewport instead of bunched in the old one.
        if (oldWidth && oldHeight) {
            stars.forEach(star => {
                star.x *= width / oldWidth;
                star.y *= height / oldHeight;
            });
        }
    }

    // --- Stars ---
    const stars = [];
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const numStars = Math.max(90, Math.min(220, Math.round((width * height) / 6500)));
    for (let i = 0; i < numStars; i++) {
        stars.push({
            x: Math.random() * width,
            y: Math.random() * height,
            radius: Math.random() * 1.5,
            alpha: Math.random(),
            speed: reduceMotion ? 0 : Math.random() * 0.2 + 0.1
        });
    }

    // --- Telescopes ---
    // roman.png: NASA's Goddard Space Flight Center (brightened)
    const telescopeSources = [
        'jwst.png', 'hubble.png', 'voyager.png',
        'chandra.png', 'swift.png', 'plato.png',
        'tess.webp', 'gaia.png', 'roman.png'
    ];
    const telescopeImages = telescopeSources.map(src => {
        const img = new Image();
        img.src = assets + 'telescopes/' + src;
        return img;
    });

    // A rare visitor: about 1 fly-by in 20 is the space taxi instead of a telescope.
    const taxiChance = 1 / 20;
    const taxiImage = new Image();
    taxiImage.src = assets + 'telescopes/taxi.png';

    const flyingTelescopes = [];

    function triggerFlyBy() {
        if (flyingTelescopes.length === 0 && !document.hidden) {
            const isTaxi = Math.random() < taxiChance;
            // 0: top, 1: right, 2: bottom, 3: left (the taxi always drives in from the left, nose first)
            const edge = isTaxi ? 3 : Math.floor(Math.random() * 4);
            const telescope = {
                img: isTaxi ? taxiImage : telescopeImages[Math.floor(Math.random() * telescopeImages.length)],
                x: 0,
                y: 0,
                vx: 0,
                vy: 0,
                size: isTaxi ? 110 : 75,
                rotation: isTaxi ? 0 : Math.random() * Math.PI * 2,
            };

            switch (edge) {
                case 0: // top
                    telescope.x = Math.random() * width;
                    telescope.y = -telescope.size;
                    telescope.vx = (Math.random() * 2 - 1) * 0.35;
                    telescope.vy = (Math.random() * 2 + 1) * 0.35;
                    break;
                case 1: // right
                    telescope.x = width + telescope.size;
                    telescope.y = Math.random() * height;
                    telescope.vx = -(Math.random() * 2 + 1) * 0.35;
                    telescope.vy = (Math.random() * 2 - 1) * 0.35;
                    break;
                case 2: // bottom
                    telescope.x = Math.random() * width;
                    telescope.y = height + telescope.size;
                    telescope.vx = (Math.random() * 2 - 1) * 0.35;
                    telescope.vy = -(Math.random() * 2 + 1) * 0.35;
                    break;
                case 3: // left
                    telescope.x = -telescope.size;
                    telescope.y = Math.random() * height;
                    telescope.vx = (Math.random() * 2 + 1) * 0.35;
                    telescope.vy = (Math.random() * 2 - 1) * 0.35;
                    break;
            }

            flyingTelescopes.push(telescope);
        }
        setTimeout(triggerFlyBy, Math.random() * 15000 + 5000);
    }

    // --- Taxi music ---
    // Only plays when somebody calls the taxi (browsers block sound before a click), and only downloads then.
    // To use another track, replace assets/audio/taxi.mp3. taxiLoop is the part that repeats, in seconds
    // (set it to null to repeat the whole file).
    const taxiVolume = 0.35;
    const taxiDoppler = 0.025; // how much the pitch drops as it passes; 0 for none
    const taxiLoop = { start: 0.5, end: 0.5 + 15.238 };
    let audio = null;
    let taxiTrack = null;
    let taxiMusic = null;

    async function playTaxiMusic(taxi) {
        try {
            if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
            audio.resume();
            if (!taxiTrack) {
                const file = await fetch(assets + '../audio/taxi.mp3');
                if (!file.ok) return;
                taxiTrack = await audio.decodeAudioData(await file.arrayBuffer());
            }
        } catch (err) {
            return; // no sound, but the taxi still drives
        }
        if (!flyingTelescopes.includes(taxi)) return; // it left before the music loaded

        const source = audio.createBufferSource();
        source.buffer = taxiTrack;
        source.loop = true;
        if (taxiLoop) {
            source.loopStart = taxiLoop.start;
            source.loopEnd = taxiLoop.end;
        }
        const filter = audio.createBiquadFilter(); // muffled far away, clear up close
        filter.type = 'lowpass';
        const gain = audio.createGain();
        gain.gain.value = 0;
        const pan = audio.createStereoPanner ? audio.createStereoPanner() : null;
        source.connect(filter);
        filter.connect(gain);
        if (pan) { gain.connect(pan); pan.connect(audio.destination); } else gain.connect(audio.destination);
        taxiMusic = { taxi, source, filter, gain, pan, muted: false, horn: makeHorn(gain), nextHoot: audio.currentTime + 1 + Math.random() * 1.5 };
        updateTaxiMusic();
        source.start();
    }

    // Random hoots while the taxi drives. Each pattern is a list of [start, length] in seconds.
    const hootVolume = 0.5;
    const hootPatterns = [
        [[0, 0.09], [0.17, 0.09]],                              // beep-beep
        [[0, 0.09]],                                            // one quick one
        [[0, 0.08], [0.14, 0.08], [0.28, 0.32]],                // beep-beep-beeeep
        [[0, 0.5]],                                             // somebody is in the way
        [[0, 0.07], [0.13, 0.07], [0.26, 0.07], [0.39, 0.07]]   // are you coming or not?
    ];

    // The horn: two buzzing metal discs a third apart, slightly out of tune, with a short echo off the street.
    // It sits outside the taxi, so it skips the filter that muffles the music.
    function makeHorn(gain) {
        // Real horns are loudest around 2-3 kHz, well above the notes themselves.
        const strength = [0, 0.5, 0.6, 0.75, 0.9, 1, 0.95, 0.8, 0.6, 0.42, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05];
        const buzz = audio.createPeriodicWave(new Float32Array(strength.length), new Float32Array(strength));

        const street = audio.createBuffer(1, Math.round(audio.sampleRate * 0.45), audio.sampleRate);
        const echo = street.getChannelData(0);
        for (let i = 0; i < echo.length; i++) {
            echo[i] = (Math.random() * 2 - 1) * Math.exp(-i / audio.sampleRate * 13);
        }
        const reverb = audio.createConvolver();
        reverb.buffer = street;
        const wet = audio.createGain();
        wet.gain.value = 0.3;

        const out = audio.createGain();
        const body = audio.createBiquadFilter(); // takes the boom out, as a small horn has no bass
        body.type = 'highpass';
        body.frequency.value = 380;
        out.connect(body);
        body.connect(gain);
        body.connect(reverb);
        reverb.connect(wet);
        wet.connect(gain);
        return { out, buzz, tuning: 0.95 + Math.random() * 0.1 }; // every taxi's horn is a little different
    }

    function hoot({ source, horn }) {
        const pattern = hootPatterns[Math.floor(Math.random() * hootPatterns.length)];
        const start = audio.currentTime + 0.02;
        const doppler = source.playbackRate.value;
        for (const [at, length] of pattern) {
            // A thumb is never perfectly on time.
            const on = start + at * (0.95 + Math.random() * 0.15);
            const off = on + length * (0.9 + Math.random() * 0.3);
            const press = audio.createGain();
            press.gain.value = 0;
            press.gain.setTargetAtTime(hootVolume / 2, on, 0.007);
            press.gain.setTargetAtTime(0, off, 0.018);
            press.connect(horn.out);
            for (const pitch of [408, 411, 512]) {
                const note = pitch * horn.tuning * doppler;
                const disc = audio.createOscillator();
                disc.setPeriodicWave(horn.buzz);
                disc.frequency.setValueAtTime(note * 0.93, on); // the disc takes a moment to get up to pitch
                disc.frequency.setTargetAtTime(note, on, 0.012);
                disc.frequency.setTargetAtTime(note * 0.95, off, 0.03);
                disc.connect(press);
                disc.start(on);
                disc.stop(off + 0.15);
            }
        }
    }

    // Follows the taxi across the screen: louder, clearer and centred as it passes, with a small Doppler drop.
    function updateTaxiMusic() {
        if (!taxiMusic) return;
        const { taxi, source, filter, gain, pan, muted } = taxiMusic;
        const now = audio.currentTime;
        if (!flyingTelescopes.includes(taxi)) {
            gain.gain.setTargetAtTime(0, now, 0.05);
            source.stop(now + 0.4);
            taxiMusic = null;
            return;
        }
        const place = (taxi.x + taxi.size / 2) / width * 2 - 1; // -1 left edge, 0 middle, 1 right edge
        const near = Math.max(0, 1 - Math.abs(place) / 1.3);
        gain.gain.setTargetAtTime(muted ? 0 : taxiVolume * near, now, 0.08);
        filter.frequency.setTargetAtTime(500 + 11000 * near * near, now, 0.08);
        source.playbackRate.setTargetAtTime(1 - taxiDoppler * Math.tanh(place * 3), now, 0.08);
        if (pan) pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, place)), now, 0.08);
        if (now >= taxiMusic.nextHoot) {
            hoot(taxiMusic);
            taxiMusic.nextHoot = now + 1.5 + Math.random() * 3.5;
        }
    }

    // The taxi stops moving while the tab is hidden, so its music pauses too.
    document.addEventListener('visibilitychange', () => {
        if (audio) document.hidden ? audio.suspend() : audio.resume();
    });

    // Secret: clicking "UCT" in the sidebar calls the taxi (one at a time). Clicking again mutes its music.
    const taxiRank = document.getElementById('taxi-rank');
    let calledAt = 0;
    if (taxiRank && !reduceMotion) {
        taxiRank.addEventListener('click', () => {
            if (flyingTelescopes.some(tele => tele.img === taxiImage)) {
                // Wait a moment first, so that a double-click doesn't mute it straight away.
                if (taxiMusic && Date.now() - calledAt > 800) taxiMusic.muted = !taxiMusic.muted;
                return;
            }
            calledAt = Date.now();
            const taxi = {
                img: taxiImage, size: 110, rotation: 0,
                x: -110, y: height * (0.2 + Math.random() * 0.5),
                vx: 1.6, vy: (Math.random() * 2 - 1) * 0.15,
            };
            flyingTelescopes.push(taxi);
            playTaxiMusic(taxi);
        });
    }

    // --- Supernovas & Remnants ---
    const supernovas = [];
    // Each image is only downloaded when it is first needed. Credits (images cut out and recoloured slightly):
    //   casa     Cassiopeia A: NASA/JPL-Caltech/STScI/CXC/SAO (PIA03519)
    //   tycho    Tycho: MPIA/NASA/Calar Alto Observatory (PIA11435)
    //   kepler   Kepler: NASA/Chandra X-ray Observatory (PIA06908)
    //   sn1987a  SN 1987A: NASA, ESA, STScI and partners (STScI 2017-08)
    //   snr0509  SNR 0509-67.5: NASA, ESA, Hubble Heritage Team (via NASA Goddard)
    const remnantTypes = [
        { src: 'ui/m1.webp', name: 'the Crab Nebula' },
        { src: 'remnants/casa.webp', name: 'Cassiopeia A' },
        { src: 'remnants/tycho.webp', name: 'Tycho’s supernova' },
        { src: 'remnants/kepler.webp', name: 'Kepler’s supernova' },
        { src: 'remnants/sn1987a.webp', name: 'SN 1987A' },
        { src: 'remnants/snr0509.webp', name: 'SNR 0509-67.5' }
    ];
    const remnantImages = {};
    const maxRemnants = 3; // on screen at once

    // Which remnants this visitor has made, remembered until they close the tab.
    let found = [];
    try { found = JSON.parse(sessionStorage.getItem('remnants')) || []; } catch { /* start fresh */ }
    found = found.filter(src => remnantTypes.some(t => t.src === src));

    // Pick one they haven't made yet; once they have them all, any but the last one.
    let lastRemnant = null;
    function nextRemnant() {
        const fresh = remnantTypes.filter(t => !found.includes(t.src));
        const pool = fresh.length ? fresh : remnantTypes.filter(t => t !== lastRemnant);
        lastRemnant = pool[Math.floor(Math.random() * pool.length)];
        if (!remnantImages[lastRemnant.src]) {
            remnantImages[lastRemnant.src] = new Image();
            remnantImages[lastRemnant.src].src = assets + lastRemnant.src;
        }
        return lastRemnant;
    }
    const remnants = [];

    let activeBubble = null;

    // What each telescope says when double-clicked. The names match the image file names.
    const telescopeLines = {
        hubble: [
            "I needed glasses at first. We don't talk about it.",
            "Over 35 and still got it.",
            "Reviewer 2 wants more data."
        ],
        jwst: [
            "Do NOT turn me towards the Sun.",
            "I unfolded myself in space. What did you do today?",
            "Is Overleaf still down?"
        ],
        voyager: [
            "Are we there yet?",
            "I left in 1977 and nobody has said turn back.",
            "I brought a record. Nobody out here has a player."
        ],
        chandra: [
            "I see right through you. X-rays, sorry.",
            "One person's noise is another's PhD thesis."
        ],
        swift: [
            "Gamma-ray burst! Gotta go!",
            "Sorry, can't chat, something just exploded."
        ],
        plato: [
            "26 cameras and I still blinked.",
            "Looking for somewhere nice. Rocky, warm, good star."
        ],
        tess: [
            "That star just blinked. I'm telling everyone.",
            "I've been staring at this star for 27 days. It's not weird.",
            "Wait, was that a planet or a smudge on my lens?"
        ],
        gaia: [
            "I've retired. I counted nearly two billion stars, I'm tired.",
            "I know exactly where you are."
        ],
        roman: [
            "New here! Which way to the dark energy?",
            "Like Hubble, but I can fit the whole family in."
        ],
        taxi: [
            "Mowbray, Claremont, Andromeda!",
            "Room for one more! Squeeze in, squeeze in.",
            "Short left after Saturn, driver!"
        ]
    };
    const lastLine = {};

    // One of this telescope's own lines, never the same one twice in a row.
    function lineFor(id) {
        const pool = telescopeLines[id].filter(line => line !== lastLine[id]);
        lastLine[id] = pool[Math.floor(Math.random() * pool.length)];
        return lastLine[id];
    }

    // Blow up a star and leave a remnant behind.
    function explode(star) {
        supernovas.push({
            x: star.x, y: star.y, radius: 0, alpha: 1,
            maxRadius: Math.random() * 100 + 100,
        });

        // Make room by fading the oldest remnant.
        const active = remnants.filter(r => r.state !== 'fading');
        if (active.length >= maxRemnants) active[0].state = 'fading';

        const type = nextRemnant();
        const maxAlphaValue = 0.8;
        remnants.push({
            x: star.x, y: star.y, speed: star.speed * 0.5,
            img: remnantImages[type.src],
            size: 0, maxSize: (Math.random() * 80 + 40) * 2,
            alpha: maxAlphaValue, maxAlpha: maxAlphaValue,
            state: 'growing', rotation: Math.random() * Math.PI * 2,
        });

        // A new star drifts in from the bottom to replace it.
        star.x = Math.random() * width;
        star.y = height;
        announce(type);
    }

    // --- The hint in the footer ---
    const hint = document.getElementById('sn-hint');
    const touch = window.matchMedia('(pointer: coarse)').matches;

    function announce(type) {
        const isNew = !found.includes(type.src);
        if (isNew) {
            found.push(type.src);
            try { sessionStorage.setItem('remnants', JSON.stringify(found)); } catch { /* not remembered */ }
        }
        if (!hint) return;
        const left = remnantTypes.length - found.length;
        hint.textContent = !isNew ? `You made ${type.name} again.`
            : left ? `You made ${type.name}! ${left} more to find.`
            : `You made ${type.name}! That’s all ${remnantTypes.length} remnants.`;
    }

    if (hint) {
        if (touch) hint.textContent = hint.textContent.replace('Double-click', 'Double-tap');
        hint.hidden = false;
    }

    // Phones don't all report a double-tap as a double-click, so watch for one directly.
    let lastTap = { time: 0, x: 0, y: 0 };
    let lastDoubleTap = 0;
    document.addEventListener('pointerup', (e) => {
        if (e.pointerType !== 'touch') return;
        const now = Date.now();
        if (now - lastTap.time < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
            lastDoubleTap = now;
            lastTap = { time: 0, x: 0, y: 0 };
            poke(e, 45); // fingers are less precise than a mouse
        } else {
            lastTap = { time: now, x: e.clientX, y: e.clientY };
        }
    });
    document.addEventListener('dblclick', (e) => {
        if (Date.now() - lastDoubleTap > 700) poke(e, 25);
    });

    // Double-click or double-tap: a telescope talks, a star explodes.
    function poke(e, reach) {
        if (e.target.closest && e.target.closest('a, button, summary, video, input')) return;
        const x = e.clientX;
        const y = e.clientY;

        // Check for telescope click
        for (const tele of flyingTelescopes) {
            if (x >= tele.x && x <= tele.x + tele.size && y >= tele.y && y <= tele.y + tele.size) {
                const id = tele.img.src.split('/').pop().split('.')[0];
                showBubble(tele, `${lineFor(id)}\n– ${id.toUpperCase()}`);
                return;
            }
        }

        // Star supernova
        let closestStar = null;
        let minDistance = Infinity;
        stars.forEach(star => {
            const distance = Math.hypot(star.x - x, star.y - y);
            if (distance < minDistance) {
                minDistance = distance;
                closestStar = star;
            }
        });

        if (closestStar && minDistance < reach) explode(closestStar);
    }

    function showBubble(telescope, message) {
        if (activeBubble) {
            if (activeBubble.element.parentNode) document.body.removeChild(activeBubble.element);
            activeBubble = null;
        }

        const bubble = document.createElement('div');
        bubble.className = 'telescope-bubble';
        bubble.textContent = message;
        document.body.appendChild(bubble);

        activeBubble = { element: bubble, telescope: telescope };
        updateBubblePosition();
        setTimeout(() => bubble.classList.add('visible'), 10);

        setTimeout(() => {
            if (activeBubble && activeBubble.element === bubble) {
                bubble.classList.remove('visible');
                setTimeout(() => {
                    if (activeBubble && activeBubble.element === bubble && bubble.parentNode) {
                        document.body.removeChild(bubble);
                        activeBubble = null;
                    }
                }, 300);
            }
        }, 4000);
    }

    function updateBubblePosition() {
        if (!activeBubble) return;
        const tele = activeBubble.telescope;
        const bubble = activeBubble.element;
        bubble.style.left = `${tele.x + (tele.size / 2) - (bubble.offsetWidth / 2)}px`;
        bubble.style.top = `${tele.y - bubble.offsetHeight - 15}px`;
    }

    function draw() {
        ctx.clearRect(0, 0, width, height);
        stars.forEach(star => {
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(224, 224, 224, ${star.alpha})`;
            ctx.fill();
        });

        remnants.forEach(rem => {
            if (!rem.img.complete || !rem.img.naturalWidth) return;
            ctx.save();
            ctx.globalAlpha = rem.alpha;
            ctx.translate(rem.x, rem.y);
            ctx.rotate(rem.rotation);
            ctx.drawImage(rem.img, -rem.size / 2, -rem.size / 2, rem.size, rem.size);
            ctx.restore();
        });

        for (let i = supernovas.length - 1; i >= 0; i--) {
            const sn = supernovas[i];
            ctx.beginPath();
            ctx.arc(sn.x, sn.y, sn.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${sn.alpha})`;
            ctx.shadowColor = 'white';
            ctx.shadowBlur = 20;
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        flyingTelescopes.forEach(tele => {
            if (!tele.img.complete) return;
            ctx.save();
            ctx.translate(tele.x + tele.size / 2, tele.y + tele.size / 2);
            ctx.rotate(tele.rotation);
            ctx.drawImage(tele.img, -tele.size / 2, -tele.size / 2, tele.size, tele.size);
            ctx.restore();
        });
    }

    function update() {
        stars.forEach(star => {
            star.y -= star.speed;
            if (star.y < 0) {
                star.y = height;
                star.x = Math.random() * width;
            }
        });

        for (let i = remnants.length - 1; i >= 0; i--) {
            const rem = remnants[i];
            rem.y -= rem.speed * 3;
            if (rem.state === 'growing') {
                rem.size += 1.0;
                if (rem.size >= rem.maxSize) {
                    rem.state = 'lingering';
                    rem.lingerTime = Date.now();
                }
            } else if (rem.state === 'lingering') {
                if (!rem.lingerDuration) rem.lingerDuration = Math.random() * 10000 + 5000;
                if (Date.now() - rem.lingerTime > rem.lingerDuration) rem.state = 'fading';
            } else if (rem.state === 'fading') {
                rem.alpha -= 0.002;
                if (rem.alpha <= 0) remnants.splice(i, 1);
            }
        }

        for (let i = supernovas.length - 1; i >= 0; i--) {
            const sn = supernovas[i];
            sn.radius += 2;
            sn.alpha -= 0.01;
            if (sn.alpha <= 0) supernovas.splice(i, 1);
        }

        for (let i = flyingTelescopes.length - 1; i >= 0; i--) {
            const tele = flyingTelescopes[i];
            tele.x += tele.vx;
            tele.y += tele.vy;
            if (tele.x < -tele.size || tele.x > width + tele.size ||
                tele.y < -tele.size || tele.y > height + tele.size) {
                flyingTelescopes.splice(i, 1);
            }
        }
        updateBubblePosition();
        updateTaxiMusic();
    }

    function animate() {
        draw();
        update();
        requestAnimationFrame(animate);
    }

    animate();
    if (!reduceMotion) setTimeout(triggerFlyBy, 5000);
})();
