// companion.js: a small particle object that follows the visitor down the page and changes shape
// to match what they are reading.
//
//   About         a halftone sphere gathers out of dust, then becomes a graduation cap
//   Skills        code brackets
//   Projects      one shape per project, in step with the rolling drum
//                 (a juice glass for BFS, a chain link for TOSS, a page for Angel AI, a leaf for
//                 FarmBuddy, a ticked box for TaskFlow, two cursors for CollabCode)
//   Achievements  a trophy
//   Contact       an envelope
//
// The shapes are sampled from icon outlines into the same 640 points, so any shape can flow into
// any other. Scroll position decides which two shapes are on screen and how far the morph has got;
// each section holds its shape while it is read and morphs in the gap to the next one. The object
// also drifts to a new resting spot per section, trailing a little behind the scroll.
//
// Decorative only (aria-hidden). Skipped with prefers-reduced-motion and when canvas is missing.
'use strict';

/* ─── Pure helpers (tested in tests/companion.test.js) ───────────────────── */

const CMP_HOLD = 0.5;   // share of the gap between two keys during which the earlier shape holds

function cmpClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function cmpSmooth(t) { return t * t * (3 - 2 * t); }

/**
 * Where the companion is along its list of keys for page scroll `y`.
 * `stops` are the scroll offsets (ascending) at which each key is fully formed.
 * Returns { index, morph }: shape `index` morphing toward `index + 1` by `morph` (0..1).
 */
function cmpStage(y, stops) {
  const n = stops.length;
  if (!n) return { index: 0, morph: 0 };
  if (y <= stops[0]) return { index: 0, morph: 0 };
  for (let i = 0; i < n - 1; i++) {
    if (y < stops[i + 1]) {
      const local = (y - stops[i]) / Math.max(1, stops[i + 1] - stops[i]);
      return { index: i, morph: cmpSmooth(cmpClamp((local - CMP_HOLD) / (1 - CMP_HOLD), 0, 1)) };
    }
  }
  return { index: n - 1, morph: 0 };
}

/** A seeded random number generator, so the dust and the point order look the same on every visit. */
function cmpRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` points spread evenly over a sphere of `radius` (Fibonacci lattice), as [x, y, z]. */
function cmpSphere(count, radius) {
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    pts.push([Math.cos(a) * r * radius, y * radius, Math.sin(a) * r * radius]);
  }
  return pts;
}

/** Pick exactly `count` items from `list`, evenly spaced, repeating when the list is short. */
function cmpPick(list, count) {
  const out = [];
  if (!list.length) return out;
  for (let i = 0; i < count; i++) out.push(list[Math.floor((i * list.length) / count) % list.length]);
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cmpStage, cmpRandom, cmpSphere, cmpPick, CMP_HOLD };
}

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const COUNT = 640;        // particles on a laptop
  const COUNT_PHONE = 240;  // phones draw fewer, at half the frame rate, and sleep when still
  const LEVELS = 4;         // particles are drawn in four brightness batches, one fill colour each

  // Icon outlines on a 24 x 24 grid (Lucide style). Each part: path data plus optional offset/scale.
  const ICONS = {
    cap: [
      { d: 'M22 10v6M2 10l10-5 10 5-10 5z' },
      { d: 'M6 12v5c3 3 9 3 12 0v-5' }
    ],
    code: [{ d: 'M16 18l6-6-6-6M8 6l-6 6 6 6M14 4l-4 16' }],
    juice: [
      { d: 'M5 9h14l-1.5 11.2a2 2 0 0 1-2 1.8h-7a2 2 0 0 1-2-1.8z' },
      { d: 'M12 9l3-7h3M6.2 14h11.6' },
      { d: 'M9 17.5h.01M12.5 18.5h.01M14 16h.01' }
    ],
    chain: [
      { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' },
      { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }
    ],
    page: [
      { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z' },
      { d: 'M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8' }
    ],
    leaf: [
      { d: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z' },
      { d: 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12' }
    ],
    check: [
      { d: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
      { d: 'M8 12l3 3 5-6' }
    ],
    cursors: [
      { d: 'M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z', x: -2.2, y: -2.2, s: 0.72 },
      { d: 'M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z', x: 8.4, y: 8.4, s: 0.62 }
    ],
    trophy: [
      { d: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16' },
      { d: 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22' },
      { d: 'M18 2H6v7a6 6 0 0 0 12 0V2Z' }
    ],
    mail: [
      { d: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
      { d: 'M22 7l-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' }
    ]
  };

  // One shape per project card, in page order. Unknown cards fall back to code brackets.
  const PROJECT_ICONS = {
    bfs: 'juice', toss: 'chain', angel: 'page', farmbuddy: 'leaf', taskflow: 'check', collabcode: 'cursors'
  };

  function init() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof Path2D !== 'function') return;

    const about = document.getElementById('about');
    const skills = document.getElementById('skills');
    const projects = document.getElementById('projects');
    const achievements = document.getElementById('achievements');
    const contact = document.getElementById('contact');
    if (!about || !projects || !contact) return;

    const wrap = document.createElement('div');
    wrap.className = 'cmp';
    wrap.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    canvas.className = 'cmp-canvas';
    const caption = document.createElement('p');
    caption.className = 'cmp-caption';
    caption.innerHTML = '<span class="cmp-num"></span><span class="cmp-text"></span>';
    wrap.append(canvas, caption);
    document.body.appendChild(wrap);
    const ctx = canvas.getContext('2d');
    if (!ctx) { wrap.remove(); return; }
    const capNum = caption.querySelector('.cmp-num');
    const capText = caption.querySelector('.cmp-text');

    /* ── Shapes ── */
    const rand = cmpRandom(1409);
    const shapes = {};

    // Dust: a loose cloud the sphere gathers out of
    shapes.dust = [];
    for (let i = 0; i < COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.1 + rand() * 1.6;
      shapes.dust.push([Math.cos(a) * r, (rand() - 0.5) * 2.6, Math.sin(a) * r * 0.6]);
    }
    shapes.sphere = cmpSphere(COUNT, 0.82);

    // Icons: stroke the outline on a small canvas, keep the inked pixels, pick COUNT of them
    const RES = 192;
    const ink = document.createElement('canvas');
    ink.width = ink.height = RES;
    const ig = ink.getContext('2d', { willReadFrequently: true });
    Object.keys(ICONS).forEach((name) => {
      ig.setTransform(1, 0, 0, 1, 0, 0);
      ig.clearRect(0, 0, RES, RES);
      ig.lineCap = 'round';
      ig.lineJoin = 'round';
      ig.strokeStyle = '#000';
      ICONS[name].forEach((part) => {
        const k = RES / 24;
        const s = part.s || 1;
        ig.setTransform(k * s, 0, 0, k * s, (part.x || 0) * k + (RES * (1 - s)) / 2, (part.y || 0) * k + (RES * (1 - s)) / 2);
        ig.lineWidth = 1.9 / s;
        ig.stroke(new Path2D(part.d));
      });
      const data = ig.getImageData(0, 0, RES, RES).data;
      const inked = [];
      for (let y = 0; y < RES; y += 2) {
        for (let x = 0; x < RES; x += 2) {
          if (data[(y * RES + x) * 4 + 3] > 110) inked.push([x, y]);
        }
      }
      // Shuffle so neighbouring particles come from all over the outline, then spread evenly
      for (let i = inked.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [inked[i], inked[j]] = [inked[j], inked[i]];
      }
      shapes[name] = cmpPick(inked, COUNT).map(([x, y]) => [
        (x / RES - 0.5) * 2 * 0.95 + (rand() - 0.5) * 0.012,
        (y / RES - 0.5) * 2 * 0.95 + (rand() - 0.5) * 0.012,
        (rand() - 0.5) * 0.16
      ]);
    });

    // Every particle starts its morph a little later than the one before, so shapes pour rather than snap
    const delay = new Float32Array(COUNT);
    const size = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) { delay[i] = rand() * 0.4; size[i] = 0.7 + rand() * 0.6; }

    /* ── Keys: one per stop on the page ──
       shape, where it rests (fraction of the viewport, centre of the object), caption, and the
       element whose arrival forms it. */
    const projectCards = Array.from(projects.querySelectorAll('.project-card'));
    const keys = [];
    const add = (el, shape, at, num, text, kind) => keys.push({ el, shape, at, num, text, kind: kind || 'section' });

    add(about, 'dust', '.edu-slot', '', '', 'start');
    // It stays out of the painting. Below it, the object gathers beside the Education heading at half
    // size (laptop), so it never covers the painting, the text or the cards
    add(about, 'sphere', '.edu-slot', '', '', 'about-in');
    add(about, 'cap', '.edu-slot', '', '');
    keys[0].scale = keys[1].scale = keys[2].scale = 0.5;
    if (skills) add(skills, 'code', [0.86, 0.26], 'Stack', 'Java, Python, JavaScript');
    projectCards.forEach((card, i) => {
      const id = (Array.from(card.classList).find((c) => c.startsWith('project-card--') && c !== 'project-card--live') || '')
        .replace('project-card--', '');
      const name = card.querySelector('h3') ? card.querySelector('h3').textContent.split(/\s+–\s+/)[0].trim() : '';
      add(card, ICONS[PROJECT_ICONS[id]] ? PROJECT_ICONS[id] : 'code', [0.14, 0.5], String(i + 1).padStart(2, '0'), name, 'project');
    });
    if (achievements) add(achievements, 'trophy', [0.86, 0.3], 'Wins', 'Leading teams and events');
    add(contact, 'mail', [0.82, 0.34], 'Hi', 'Your move. Say hello');

    /* ── Layout: the scroll offset at which each key is fully formed ── */
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let phone = vw < 768;
    let boxSize = 200;
    let stops = [];
    const docTop = (el) => el.getBoundingClientRect().top + window.scrollY;
    const aboutGrid = about.querySelector('.about-grid') || about;

    function layout() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      phone = vw < 768;
      boxSize = Math.round(phone ? Math.min(96, vw * 0.24) : cmpClamp(vw * 0.17, 150, 240));
      const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
      const px = Math.round(boxSize * dpr);
      // Only touch the canvas when its size really changes: on a phone the address bar showing and
      // hiding fires resize events, and resetting the canvas each time is what made scrolling hitch
      if (canvas.width !== px) {
        canvas.width = canvas.height = px;
        canvas.style.width = canvas.style.height = `${boxSize}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        wrap.style.width = `${boxSize}px`;
        wrap.style.setProperty('--cmp-box', `${boxSize}px`);
      }
      if (phone) scaleNow = 1;

      // Projects: when the drum is pinned (laptop) the cards do not scroll past, so their stops are
      // spread across the pinned stretch the drum turns through; on a phone the drum swipes
      // sideways, so the stops sit close together and the drum position takes over (see frame).
      const pinTop = docTop(projects.querySelector('.stack') || projects);
      const track = projects.querySelector('.stack');
      const pinLength = track ? Math.max(0, track.offsetHeight - vh) : 0;
      let p = 0;
      stops = keys.map((key) => {
        if (key.kind === 'start') return docTop(aboutGrid) - vh * 0.75;
        if (key.kind === 'about-in') return docTop(aboutGrid) - vh * 0.55;
        if (key.kind === 'project') {
          const i = p++;
          const n = Math.max(1, projectCards.length - 1);
          return pinTop - vh * 0.35 + (pinLength > 0 ? (i / n) * pinLength + vh * 0.35 : i * vh * 0.08);
        }
        if (key.el === about) return docTop(aboutGrid) - vh * 0.35;
        return docTop(key.el) - vh * 0.3;
      });
      for (let i = 1; i < stops.length; i++) if (stops[i] <= stops[i - 1]) stops[i] = stops[i - 1] + 1;
    }

    /* ── Drawing ── */
    let accent = '201, 164, 106';
    const readTheme = () => {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim();
      if (v) accent = v;
    };
    readTheme();
    new MutationObserver(readTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    let posX = vw * 0.82;     // where the object is drawn (follows its resting spot with a lag)
    let posY = vh * 0.6;
    let shown = 0;            // overall visibility, eased
    let scaleNow = 0.5;       // drawn size relative to the box, eased
    let spin = 0;
    let lastT = 0;
    let lastIdx = -1;
    let pointer = null;       // pointer position inside the canvas, in shape units, or null

    function stageNow() {
      const y = window.scrollY;
      let st = cmpStage(y, stops);
      // While the projects drum is on screen, follow the drum itself, so the shape always matches
      // the card in front (and keeps up with swipes on a phone).
      const firstProject = keys.findIndex((k) => k.kind === 'project');
      const pd = typeof window.__pdPos === 'number' ? window.__pdPos : null;
      if (firstProject >= 0 && pd !== null && st.index >= firstProject && st.index < firstProject + projectCards.length) {
        const rect = projects.getBoundingClientRect();
        if (rect.top < vh * 0.5 && rect.bottom > vh * 0.5) {
          const whole = Math.floor(cmpClamp(pd, 0, projectCards.length - 1));
          const frac = cmpClamp(pd - whole, 0, 1);
          st = { index: firstProject + whole, morph: cmpSmooth(cmpClamp((frac - 0.15) / 0.7, 0, 1)) };
          if (whole === projectCards.length - 1) st.morph = 0;
        }
      }
      return st;
    }

    /** A key's resting spot in viewport px: an element slot on the page, or a fraction of the screen. */
    function spotOf(key) {
      if (typeof key.at === 'string') {
        const slot = document.querySelector(key.at);
        const r = slot && slot.getBoundingClientRect();
        if (r && r.width > 0) {
          // Wait low on screen while the slot is still below, then ride along with it, scrolling
          // away with the intro so it never parks over the cards underneath
          return [r.left + r.width / 2, Math.min(r.top + r.height / 2, vh * 0.72)];
        }
        return [vw * 0.82, vh * 0.6];
      }
      return [key.at[0] * vw, key.at[1] * vh];
    }

    // Batches of particle positions, one per brightness level: x, y, half size
    const batch = [];
    const batchLen = new Int32Array(LEVELS);
    for (let l = 0; l < LEVELS; l++) batch.push(new Float32Array(COUNT * 3));
    let lastDraw = 0;
    let drawnKey = '';

    function frame(now) {
      raf = 0;
      const t = now || performance.now();
      const dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 1 / 60);
      lastT = t;

      const { index, morph } = stageNow();
      const a = keys[index];
      const b = keys[Math.min(index + 1, keys.length - 1)];

      // Visible from the moment the dust starts gathering until the page ends; hidden over the story
      const y = window.scrollY;
      const want = y < stops[0] ? 0 : 1;
      shown += (want - shown) * (1 - Math.exp(-5 * dt));
      if (Math.abs(want - shown) < 0.004) shown = want;

      // Resting spot: blend the two keys' spots by the morph; the object trails toward it
      let tx;
      let ty;
      if (phone) {
        tx = vw - boxSize / 2 - 12;
        ty = vh - boxSize / 2 - 24;
      } else {
        const sa = spotOf(a);
        const sb = spotOf(b);
        tx = sa[0] + (sb[0] - sa[0]) * morph;
        ty = sa[1] + (sb[1] - sa[1]) * morph;
      }
      const follow = 1 - Math.exp(-3.2 * dt);
      posX += (tx - posX) * follow;
      posY += (ty - posY) * follow;
      const settled = Math.abs(tx - posX) < 0.3 && Math.abs(ty - posY) < 0.3;
      if (settled) { posX = tx; posY = ty; }
      const lift = phone ? 0 : Math.sin(t / 1400) * 6;
      // Some spots want the object smaller (beside a heading); it shrinks and grows on the way
      const wantScale = phone ? 1 : (a.scale || 1) + ((b.scale || 1) - (a.scale || 1)) * morph;
      scaleNow += (wantScale - scaleNow) * follow;
      if (Math.abs(wantScale - scaleNow) < 0.002) scaleNow = wantScale;
      wrap.style.transform = `translate3d(${(posX - boxSize / 2).toFixed(1)}px, ${(posY - boxSize / 2 + lift).toFixed(1)}px, 0) scale(${scaleNow.toFixed(3)})`;
      wrap.style.opacity = shown.toFixed(3);

      // Caption follows whichever key is nearer
      const capIdx = morph < 0.5 ? index : Math.min(index + 1, keys.length - 1);
      if (capIdx !== lastIdx) {
        lastIdx = capIdx;
        capNum.textContent = keys[capIdx].num;
        capText.textContent = keys[capIdx].text;
        caption.classList.remove('is-in');
        void caption.offsetWidth;
        caption.classList.add('is-in');
      }
      caption.style.opacity = (keys[capIdx].text ? 1 - Math.sin(Math.PI * morph) : 0).toFixed(3);

      // Hidden: nothing to draw; sleep until the next scroll
      if (shown === 0 && want === 0) return;

      // Phone: a still badge. Draw only when the shape changes, at most 30 times a second, then sleep
      const n = phone ? COUNT_PHONE : COUNT;
      if (phone) {
        const keyNow = `${index}:${morph.toFixed(3)}:${accent}`;
        const fading = shown !== want;
        if (keyNow === drawnKey) {
          if (fading) raf = requestAnimationFrame(frame);
          return;
        }
        if (t - lastDraw < 32) { raf = requestAnimationFrame(frame); return; }
        lastDraw = t;
        drawnKey = keyNow;
      }

      // Particles
      if (!phone) spin += dt * (a.shape === 'sphere' || b.shape === 'sphere' ? 0.6 : 0.25);
      const A = shapes[a.shape];
      const B = shapes[b.shape];
      const half = boxSize / 2;
      const scale = half * 0.82;
      const sphereness = (a.shape === 'sphere' ? 1 - morph : 0) + (b.shape === 'sphere' ? morph : 0);
      // Icons sway gently; the sphere turns all the way round
      const angle = sphereness * spin + (1 - sphereness) * Math.sin(spin * 1.3) * 0.38;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tilt = -0.32 * sphereness;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const dot = phone ? 1.05 : 1.35;

      batchLen.fill(0);
      for (let i = 0; i < n; i++) {
        const m = cmpSmooth(cmpClamp((morph - delay[i]) / 0.6, 0, 1));
        const pa = A[i];
        const pb = B[i];
        let x = pa[0] + (pb[0] - pa[0]) * m;
        let yy = pa[1] + (pb[1] - pa[1]) * m;
        let z = pa[2] + (pb[2] - pa[2]) * m;
        // Mid-morph swirl: particles bow outward on their way across
        const bow = Math.sin(Math.PI * m) * 0.22;
        x += Math.cos(i * 2.399) * bow;
        yy += Math.sin(i * 2.399) * bow;
        // Turn round the vertical axis, then tip forward a little
        const rx = x * cos + z * sin;
        const rz = -x * sin + z * cos;
        const ry = yy * ct - rz * st;
        const rz2 = yy * st + rz * ct;
        const k = 3 / (3 - rz2);
        let sx = half + rx * k * scale;
        let sy = half + ry * k * scale;
        if (pointer) {
          const dx = sx - pointer[0];
          const dy = sy - pointer[1];
          const d2 = dx * dx + dy * dy;
          const reach = boxSize * 0.18;
          if (d2 < reach * reach) {
            const push = (1 - Math.sqrt(d2) / reach) * 10;
            const d = Math.sqrt(d2) || 1;
            sx += (dx / d) * push;
            sy += (dy / d) * push;
          }
        }
        const depth = cmpClamp((rz2 + 1) / 2, 0, 1);
        const level = Math.min(LEVELS - 1, Math.floor(depth * LEVELS));
        const j = batchLen[level] * 3;
        batch[level][j] = sx;
        batch[level][j + 1] = sy;
        batch[level][j + 2] = dot * size[i] * (0.65 + depth * 0.55);
        batchLen[level]++;
      }

      // One fill colour per batch instead of one per particle
      ctx.clearRect(0, 0, boxSize, boxSize);
      for (let l = 0; l < LEVELS; l++) {
        ctx.fillStyle = `rgba(${accent}, ${(0.3 + (l / (LEVELS - 1)) * 0.7).toFixed(2)})`;
        const arr = batch[l];
        for (let j = 0, end = batchLen[l] * 3; j < end; j += 3) {
          const r = arr[j + 2];
          ctx.fillRect(arr[j] - r, arr[j + 1] - r, r * 2, r * 2);
        }
      }

      // Laptop keeps the gentle sway going; a phone sleeps once the shape and spot have settled
      if (!document.hidden && (!phone || !settled || shown !== want)) raf = requestAnimationFrame(frame);
    }

    let raf = 0;
    const kick = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } };
    window.addEventListener('scroll', kick, { passive: true });
    // Day and night mode change the colour
    document.addEventListener('themechange', () => { readTheme(); drawnKey = ''; kick(); });

    // The pointer nudges the particles aside when it passes over the object (laptop only)
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      pointer = x > -20 && y > -20 && x < r.width + 20 && y < r.height + 20 ? [x, y] : null;
    }, { passive: true });

    // Layout changes: resize, fonts, lazy images, and the drum growing its pinned track
    let relayout = 0;
    const scheduleLayout = () => {
      clearTimeout(relayout);
      relayout = setTimeout(() => { layout(); kick(); }, 120);
    };
    window.addEventListener('resize', scheduleLayout, { passive: true });
    window.addEventListener('load', scheduleLayout);
    if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleLayout).observe(document.body);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

    layout();
    [posX, posY] = spotOf(keys[0]);
    wrap.classList.add('is-live');
    kick();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
