// companion.js: a small, colourful 3D model that follows the visitor down the page and changes
// to match what they are reading.
//
//   About         a glossy planet with orbiting moons, then a graduation cap
//   Skills        a laptop with colourful code on its screen
//   Projects      one model per project, in step with the rolling drum
//                 (a juice glass for BFS, chain links for TOSS, a PDF page for Angel AI, a leaf for
//                 FarmBuddy, a ticked tile for TaskFlow, two cursors for CollabCode)
//   Achievements  a gold trophy
//   Contact       an envelope with a heart seal
//
// The models are real meshes (three.js, loaded from the CDN on demand), lit by a few coloured lights
// and a soft studio reflection. Scroll position decides which two models are involved and how far
// the swap has got: the old model spins and shrinks away, then the new one pops in. The object also
// drifts to a resting spot per section, trailing a little behind the scroll, sways gently while it
// rests and turns to look at the mouse pointer.
//
// Decorative only (aria-hidden). Skipped with prefers-reduced-motion, and removed if WebGL or the
// three.js download is not available.
'use strict';

/* ─── Pure helpers (tested in tests/companion.test.js) ───────────────────── */

const CMP_HOLD = 0.5;   // share of the gap between two keys during which the earlier model holds
const CMP_THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

function cmpClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function cmpSmooth(t) { return t * t * (3 - 2 * t); }

/**
 * Where the companion is along its list of keys for page scroll `y`.
 * `stops` are the scroll offsets (ascending) at which each key is fully formed.
 * Returns { index, morph }: model `index` changing into `index + 1` by `morph` (0..1).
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

/**
 * The swap between two models for a morph of 0..1: the first half shrinks the old model away
 * (which = 0), the second half pops the new one in with a small overshoot (which = 1).
 * Returns { which, scale, spin }: spin is the extra turn, in radians, while it goes or comes.
 */
function cmpSwap(morph) {
  const m = cmpClamp(morph, 0, 1);
  if (m < 0.5) {
    const t = cmpSmooth(m * 2);
    return { which: 0, scale: 1 - t, spin: t * Math.PI };
  }
  const t = (m - 0.5) * 2;
  // easeOutBack: overshoots to about 1.1, then settles at exactly 1
  const c = 1.70158;
  const back = 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  return { which: 1, scale: Math.max(0, back), spin: -(1 - t) * Math.PI };
}

/** A seeded random number generator, so the confetti looks the same on every visit. */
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { cmpStage, cmpSwap, cmpRandom, CMP_HOLD };
}

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // One model per project card, in page order. Unknown cards fall back to the laptop.
  const PROJECT_MODELS = {
    bfs: 'juice', toss: 'chain', angel: 'page', farmbuddy: 'leaf', taskflow: 'check', collabcode: 'cursors'
  };

  /* ─── Models ─────────────────────────────────────────────────────────────
     Each builder returns a THREE.Group, roughly 2 units across, centred on the origin.
     `tick(t)` on a group's userData animates its parts while it is on screen. */
  function buildModels(T) {
    const rand = cmpRandom(1409);
    const v3 = (p) => new T.Vector3(p[0], p[1], p[2] || 0);

    const mat = (color, o) => new T.MeshPhysicalMaterial(Object.assign({
      color, roughness: 0.32, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.18
    }, o || {}));
    const metal = (color) => mat(color, { metalness: 0.9, roughness: 0.22, clearcoat: 0.4 });
    const glass = (color) => mat(color || 0xffffff, {
      transmission: 1, thickness: 0.35, roughness: 0.04, ior: 1.45, clearcoat: 1, transparent: true
    });
    const mesh = (geo, material, pos, rot) => {
      const m = new T.Mesh(geo, material);
      if (pos) m.position.set(pos[0], pos[1], pos[2] || 0);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2] || 0);
      return m;
    };
    // A chunky 3D outline: rounded capsules along a polyline
    const pipe = (pts, r, material) => {
      const g = new T.Group();
      const up = new T.Vector3(0, 1, 0);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = v3(pts[i]);
        const b = v3(pts[i + 1]);
        const c = mesh(new T.CylinderGeometry(r, r, a.distanceTo(b), 24), material);
        c.position.copy(a).add(b).multiplyScalar(0.5);
        c.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
        g.add(c);
      }
      pts.forEach((p) => g.add(mesh(new T.SphereGeometry(r, 24, 16), material, p)));
      return g;
    };
    // A flat 2D shape pushed into a soft, bevelled solid
    const solid = (shape, depth, material, bevel) => {
      const b = bevel === undefined ? depth * 0.4 : bevel;
      const geo = new T.ExtrudeGeometry(shape, {
        depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 5, curveSegments: 32
      });
      geo.center();
      return new T.Mesh(geo, material);
    };
    const roundRect = (w, h, r) => {
      const s = new T.Shape();
      s.moveTo(-w / 2 + r, -h / 2);
      s.lineTo(w / 2 - r, -h / 2);
      s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      s.lineTo(w / 2, h / 2 - r);
      s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
      s.lineTo(-w / 2 + r, h / 2);
      s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
      s.lineTo(-w / 2, -h / 2 + r);
      s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
      return s;
    };
    const star = (points, outer, inner) => {
      const s = new T.Shape();
      for (let i = 0; i < points * 2; i++) {
        const r = i % 2 ? inner : outer;
        const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
        if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.closePath();
      return s;
    };
    const heart = () => {
      const s = new T.Shape();
      s.moveTo(0, -0.5);
      s.bezierCurveTo(-0.1, -0.38, -0.55, -0.1, -0.55, 0.18);
      s.bezierCurveTo(-0.55, 0.42, -0.32, 0.52, -0.17, 0.5);
      s.bezierCurveTo(-0.07, 0.49, -0.01, 0.42, 0, 0.36);
      s.bezierCurveTo(0.01, 0.42, 0.07, 0.49, 0.17, 0.5);
      s.bezierCurveTo(0.32, 0.52, 0.55, 0.42, 0.55, 0.18);
      s.bezierCurveTo(0.55, -0.1, 0.1, -0.38, 0, -0.5);
      return s;
    };
    const group = (...parts) => {
      const g = new T.Group();
      parts.forEach((p) => g.add(p));
      return g;
    };

    const models = {};

    // Dust: bright confetti that the planet gathers out of
    {
      const g = new T.Group();
      const colors = [0xff4d8d, 0x22d3ee, 0xffd23f, 0x8b5cf6, 0x34d399];
      const geo = new T.IcosahedronGeometry(0.09, 1);
      const bits = [];
      for (let i = 0; i < 46; i++) {
        const a = rand() * Math.PI * 2;
        const r = 0.35 + rand() * 0.75;
        const m = mesh(geo, mat(colors[i % colors.length]), [Math.cos(a) * r, (rand() - 0.5) * 1.8, Math.sin(a) * r]);
        m.scale.setScalar(0.5 + rand());
        bits.push({ m, a, r, y: m.position.y, s: 0.3 + rand() * 0.6 });
        g.add(m);
      }
      g.userData.tick = (t) => bits.forEach((b) => {
        const a = b.a + t * b.s * 0.4;
        b.m.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * b.s + b.a) * 0.08, Math.sin(a) * b.r);
      });
      models.dust = g;
    }

    // Planet: an iridescent glossy sphere with a ring and three moons
    {
      const planet = mesh(new T.SphereGeometry(0.62, 64, 48), mat(0x7c5cff, {
        iridescence: 1, iridescenceIOR: 1.6, roughness: 0.18, clearcoat: 1
      }));
      const ring = mesh(new T.TorusGeometry(0.92, 0.045, 20, 96), mat(0xff4d8d, { metalness: 0.4 }), null, [Math.PI / 2.4, 0.3, 0]);
      const moons = [0x22d3ee, 0xffd23f, 0x34d399].map((c, i) => ({
        m: mesh(new T.SphereGeometry(0.1 + i * 0.025, 32, 24), mat(c)), phase: (i / 3) * Math.PI * 2, r: 1.0 + i * 0.08
      }));
      const g = group(planet, ring, ...moons.map((m) => m.m));
      g.userData.spin = true;
      g.userData.tick = (t) => moons.forEach((m, i) => {
        const a = t * (0.9 - i * 0.2) + m.phase;
        m.m.position.set(Math.cos(a) * m.r, Math.sin(a * 0.7) * 0.35, Math.sin(a) * m.r);
      });
      models.planet = g;
    }

    // Graduation cap: navy board, crown, gold button and swinging tassel
    {
      const navy = mat(0x1e3a8a, { roughness: 0.5, clearcoat: 0.3 });
      const board = mesh(new T.BoxGeometry(1.7, 0.09, 1.7), navy, [0, 0.25, 0], [0, Math.PI / 4, 0]);
      const crown = mesh(new T.CylinderGeometry(0.58, 0.64, 0.55, 48), navy, [0, -0.07, 0]);
      const band = mesh(new T.CylinderGeometry(0.645, 0.65, 0.1, 48), mat(0xffc53d, { metalness: 0.6 }), [0, -0.3, 0]);
      const button = mesh(new T.SphereGeometry(0.09, 24, 16), metal(0xffc53d), [0, 0.32, 0]);
      const cord = pipe([[0, 0.31, 0], [0.82, 0.31, 0.3]], 0.025, metal(0xffc53d));
      const tassel = new T.Group();
      tassel.position.set(0.82, 0.31, 0.3);
      tassel.add(pipe([[0, 0, 0], [0, -0.5, 0]], 0.025, metal(0xffc53d)));
      tassel.add(mesh(new T.ConeGeometry(0.1, 0.32, 24), mat(0xff8a00), [0, -0.62, 0]));
      const g = group(board, crown, band, button, cord, tassel);
      g.rotation.x = 0.35;
      g.userData.tick = (t) => { tassel.rotation.z = Math.sin(t * 2.2) * 0.25; tassel.rotation.x = Math.cos(t * 1.7) * 0.15; };
      models.cap = g;
    }

    // Laptop: silver body, dark screen full of colourful code, a blinking cursor
    {
      const silver = mat(0xd4d9e2, { metalness: 0.75, roughness: 0.28, clearcoat: 0.5 });
      const base = solid(roundRect(2.0, 1.3, 0.12), 0.07, silver, 0.025);
      base.rotation.x = -Math.PI / 2;
      const keys = mesh(new T.BoxGeometry(1.66, 0.02, 0.56), mat(0x1e293b, { roughness: 0.6, clearcoat: 0.2 }), [0, 0.055, -0.14]);
      const pad = mesh(new T.BoxGeometry(0.55, 0.012, 0.32), mat(0xb8bfcc, { metalness: 0.6, roughness: 0.35 }), [0, 0.05, 0.38]);

      const lid = new T.Group();
      lid.position.set(0, 0.04, -0.63);
      lid.rotation.x = -0.22;                       // tipped back from upright
      const shell = solid(roundRect(2.0, 1.3, 0.1), 0.05, silver, 0.02);
      shell.position.set(0, 0.67, 0);
      const screen = mesh(new T.BoxGeometry(1.84, 1.12, 0.012), mat(0x0b1020, {
        roughness: 0.15, clearcoat: 1, emissive: 0x1e1b4b, emissiveIntensity: 0.35
      }), [0, 0.68, 0.052]);
      lid.add(shell, screen);
      // Lines of code: [indent, length, colour], glowing a little so they read in the dark
      const code = [
        [0, 0.55, 0xff4d8d], [0.12, 0.8, 0x22d3ee], [0.24, 0.62, 0xffd23f], [0.24, 0.9, 0x34d399],
        [0.12, 0.4, 0xa78bfa], [0.12, 0.72, 0x22d3ee], [0.24, 0.5, 0xfb923c], [0, 0.3, 0xff4d8d]
      ];
      code.forEach(([x, w, c], i) => {
        const line = mesh(new T.BoxGeometry(w, 0.055, 0.01), mat(c, { emissive: c, emissiveIntensity: 0.55, roughness: 0.3 }),
          [-0.78 + x + w / 2, 1.1 - i * 0.115, 0.062]);
        lid.add(line);
      });
      const cursor = mesh(new T.BoxGeometry(0.035, 0.09, 0.01), mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.9 }), [-0.78 + 0.32 + 0.05, 1.1 - 7 * 0.115, 0.062]);
      lid.add(cursor);
      const g = group(base, keys, pad, lid);
      g.rotation.x = 0.32;                          // seen a little from above
      g.userData.tick = (t) => { cursor.visible = Math.sin(t * 6) > -0.2; };
      models.code = g;
    }

    // Juice glass: clear glass, orange juice, a striped straw and a lemon slice
    {
      const glassBody = mesh(new T.CylinderGeometry(0.52, 0.42, 1.4, 48, 1, true), glass(), [0, 0, 0]);
      glassBody.material.side = T.DoubleSide;
      const juice = mesh(new T.CylinderGeometry(0.47, 0.4, 1.0, 48), mat(0xff8a00, { roughness: 0.15, transmission: 0.25, thickness: 0.6 }), [0, -0.18, 0]);
      const base = mesh(new T.CylinderGeometry(0.43, 0.43, 0.08, 48), glass(), [0, -0.7, 0]);
      const straw = pipe([[0.08, -0.4, 0.05], [0.22, 0.85, 0.05], [0.5, 1.05, 0.05]], 0.05, mat(0xff3b5c));
      const lemon = group(
        mesh(new T.CylinderGeometry(0.3, 0.3, 0.07, 40), mat(0xffe14d, { roughness: 0.4 })),
        mesh(new T.CylinderGeometry(0.24, 0.24, 0.08, 40), mat(0xfff7b0, { roughness: 0.5 }))
      );
      lemon.position.set(-0.5, 0.62, 0.05);
      lemon.rotation.set(Math.PI / 2, 0, 0.5);
      const ice = [[-0.12, 0.2, 0.1], [0.15, 0.05, -0.12]].map((p, i) =>
        mesh(new T.BoxGeometry(0.22, 0.22, 0.22), glass(0xe0f2fe), p, [0.4 + i, 0.6, 0.2]));
      models.juice = group(juice, base, ...ice, straw, lemon, glassBody);
    }

    // Chain: two interlocked links, gold and teal
    {
      const link = (color) => {
        const m = mesh(new T.TorusGeometry(0.42, 0.13, 32, 96), metal(color));
        m.scale.set(1, 1.45, 1);
        return m;
      };
      const a = link(0xffc53d);
      a.position.set(-0.32, 0.32, 0);
      a.rotation.set(0, 0, -Math.PI / 4);
      const b = link(0x14b8a6);
      b.position.set(0.32, -0.32, 0);
      b.rotation.set(Math.PI / 2, 0, -Math.PI / 4);
      b.rotation.order = 'ZXY';
      models.chain = group(a, b);
    }

    // PDF page with coloured lines, a red PDF tag and an AI sparkle
    {
      const page = solid(roundRect(1.25, 1.6, 0.12), 0.06, mat(0xf8fafc, { roughness: 0.6, clearcoat: 0.2 }), 0.02);
      const lines = [0x8b5cf6, 0x60a5fa, 0x60a5fa, 0x34d399].map((c, i) =>
        mesh(new T.BoxGeometry(i ? 0.8 : 0.55, 0.07, 0.03), mat(c), [i ? 0 : -0.12, 0.42 - i * 0.24, 0.07]));
      const tag = solid(roundRect(0.55, 0.26, 0.06), 0.08, mat(0xef4444), 0.02);
      tag.position.set(-0.32, -0.52, 0.09);
      const spark = solid(star(4, 0.36, 0.1), 0.1, mat(0xffd23f, { metalness: 0.3 }), 0.03);
      spark.position.set(0.62, 0.72, 0.25);
      const g = group(page, ...lines, tag, spark);
      g.userData.tick = (t) => { spark.rotation.z = t * 0.8; spark.scale.setScalar(1 + Math.sin(t * 3) * 0.1); };
      models.page = g;
    }

    // Leaf with a vein, a stem and a dew drop
    {
      const s = new T.Shape();
      s.moveTo(0, -1);
      s.bezierCurveTo(0.95, -0.6, 0.85, 0.55, 0, 1.05);
      s.bezierCurveTo(-0.85, 0.55, -0.95, -0.6, 0, -1);
      const leaf = solid(s, 0.08, mat(0x22c55e, { roughness: 0.35, sheen: 1, sheenColor: 0xbbf7d0 }), 0.06);
      const vein = pipe([[0, -0.95, 0.1], [0, 0.85, 0.1]], 0.03, mat(0xbbf7d0));
      const side = [-0.4, 0, 0.4].flatMap((y) => [
        pipe([[0, y, 0.1], [0.38, y + 0.3, 0.09]], 0.02, mat(0xbbf7d0)),
        pipe([[0, y, 0.1], [-0.38, y + 0.3, 0.09]], 0.02, mat(0xbbf7d0))
      ]);
      const stem = pipe([[0, -0.95, 0], [-0.08, -1.3, 0]], 0.05, mat(0x15803d));
      const drop = mesh(new T.SphereGeometry(0.11, 32, 24), glass(0xbae6fd), [0.28, 0.25, 0.16]);
      drop.scale.set(1, 1.15, 0.7);
      const g = group(leaf, vein, ...side, stem, drop);
      g.rotation.z = -0.5;
      models.leaf = g;
    }

    // Ticked tile
    {
      const tile = solid(roundRect(1.6, 1.6, 0.34), 0.22, mat(0x3b82f6, { roughness: 0.25 }), 0.08);
      const tick = pipe([[-0.45, 0.02, 0.26], [-0.1, -0.35, 0.26], [0.5, 0.4, 0.26]], 0.13, mat(0xffffff, { roughness: 0.2 }));
      models.check = group(tile, tick);
    }

    // Two mouse cursors and a blinking text caret
    {
      const arrow = () => {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.lineTo(0, -1.2);
        s.lineTo(0.3, -0.9);
        s.lineTo(0.52, -1.38);
        s.lineTo(0.74, -1.28);
        s.lineTo(0.52, -0.82);
        s.lineTo(0.92, -0.8);
        s.closePath();
        return s;
      };
      const a = solid(arrow(), 0.12, mat(0xa855f7), 0.05);
      a.position.set(-0.4, 0.3, 0.1);
      const b = solid(arrow(), 0.12, mat(0xfb923c), 0.05);
      b.position.set(0.45, -0.35, -0.15);
      b.scale.setScalar(0.85);
      const caret = mesh(new T.BoxGeometry(0.08, 0.6, 0.08), mat(0x22d3ee, { emissive: 0x22d3ee, emissiveIntensity: 0.6 }), [0.2, 0.55, 0]);
      const g = group(a, b, caret);
      g.userData.tick = (t) => {
        caret.visible = Math.sin(t * 6) > -0.2;
        a.position.y = 0.3 + Math.sin(t * 1.6) * 0.06;
        b.position.x = 0.45 + Math.cos(t * 1.3) * 0.06;
      };
      models.cursors = g;
    }

    // Trophy: gold cup with handles on a purple plinth, a gold star on the plinth
    {
      const gold = metal(0xffc53d);
      const profile = [[0, 0.05], [0.12, 0.05], [0.1, 0.3], [0.14, 0.42], [0.42, 0.6], [0.56, 0.9], [0.6, 1.25], [0.55, 1.25]]
        .map(([x, y]) => new T.Vector2(x, y));
      const cup = mesh(new T.LatheGeometry(profile, 64), gold);
      cup.material.side = T.DoubleSide;
      const handleL = mesh(new T.TorusGeometry(0.22, 0.05, 16, 48, Math.PI), gold, [-0.56, 0.95, 0], [0, 0, Math.PI / 2]);
      const handleR = mesh(new T.TorusGeometry(0.22, 0.05, 16, 48, Math.PI), gold, [0.56, 0.95, 0], [0, 0, -Math.PI / 2]);
      const foot = mesh(new T.CylinderGeometry(0.3, 0.36, 0.1, 48), gold, [0, 0.03, 0]);
      const plinth = solid(roundRect(0.95, 0.32, 0.06), 0.55, mat(0x7c3aed), 0.04);
      plinth.rotation.x = Math.PI / 2;
      plinth.position.y = -0.3;
      const badge = solid(star(5, 0.13, 0.06), 0.05, mat(0xffd23f, { metalness: 0.5 }), 0.02);
      badge.position.set(0, -0.3, 0.23);
      const g = group(cup, handleL, handleR, foot, plinth, badge);
      g.userData.tick = (t) => { badge.rotation.y = Math.sin(t * 2) * 0.4; };
      models.trophy = g;
    }

    // Envelope with a letter peeking out and a heart seal
    {
      const body = solid(roundRect(1.8, 1.15, 0.1), 0.14, mat(0xfde68a, { roughness: 0.45 }), 0.03);
      const letter = mesh(new T.BoxGeometry(1.45, 0.95, 0.03), mat(0xffffff, { roughness: 0.7 }), [0, 0.32, -0.04]);
      const ink = [0, 1].map((i) => mesh(new T.BoxGeometry(i ? 0.6 : 0.95, 0.06, 0.02), mat(0x60a5fa), [-0.1 - i * 0.17, 0.62 - i * 0.16, -0.02]));
      const flapShape = new T.Shape();
      flapShape.moveTo(-0.9, 0.57);
      flapShape.lineTo(0.9, 0.57);
      flapShape.lineTo(0, -0.12);
      flapShape.closePath();
      const flap = new T.Mesh(new T.ExtrudeGeometry(flapShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }), mat(0xfb7185));
      flap.position.z = 0.1;
      const seal = solid(heart(), 0.1, mat(0xe11d48, { roughness: 0.25 }), 0.05);
      seal.scale.setScalar(0.55);
      seal.position.set(0, -0.08, 0.22);
      const g = group(letter, ...ink, body, flap, seal);
      g.userData.tick = (t) => { seal.scale.setScalar(0.55 * (1 + Math.max(0, Math.sin(t * 4)) * 0.12)); };
      models.mail = g;
    }

    // Same size for every model: about 2.1 units across its biggest side, centred
    const box = new T.Box3();
    const size = new T.Vector3();
    const centre = new T.Vector3();
    Object.values(models).forEach((g) => {
      box.setFromObject(g);
      box.getSize(size);
      box.getCenter(centre);
      const k = 2.1 / Math.max(size.x, size.y, size.z, 0.001);
      const holder = new T.Group();
      g.position.sub(centre);
      holder.add(g);
      holder.scale.setScalar(k);
      holder.userData = g.userData;
      holder.userData.inner = g;
      holder.userData.k = k;
      holder.visible = false;
      Object.keys(models).forEach((name) => { if (models[name] === g) models[name] = holder; });
    });
    return models;
  }

  /* ─── Lights and a soft studio reflection ────────────────────────────── */
  function buildStage(T, renderer, scene) {
    scene.add(new T.HemisphereLight(0xffffff, 0x3b2a55, 1.1));
    const key = new T.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 4, 5);
    const rim = new T.DirectionalLight(0x7dd3fc, 1.6);
    rim.position.set(-4, 2, -3);
    const warm = new T.PointLight(0xff6fb5, 6, 12);
    warm.position.set(-3, -2, 3);
    scene.add(key, rim, warm);

    // Studio: a grey room with a few bright and coloured panels, blurred into an environment map
    const room = new T.Scene();
    room.add(new T.Mesh(new T.BoxGeometry(12, 12, 12), new T.MeshBasicMaterial({ color: 0x2a2a35, side: T.BackSide })));
    const panel = (color, pos, w, h) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel(0xffffff, [0, 5.5, 2], 6, 3);
    panel(0xffffff, [5.5, 1, 3], 3, 4);
    panel(0x38bdf8, [-5.5, 0, 1], 3, 5);
    panel(0xf472b6, [0, -2, -5.5], 6, 2);
    panel(0xfde047, [3, -5.5, 0], 3, 3);
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
  }

  function init() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const about = document.getElementById('about');
    const skills = document.getElementById('skills');
    const projects = document.getElementById('projects');
    const achievements = document.getElementById('achievements');
    const contact = document.getElementById('contact');
    if (!about || !projects || !contact) return;

    // WebGL first: without it there is nothing to show
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;

    import(CMP_THREE).then((T) => start(T, { about, skills, projects, achievements, contact })).catch(() => {});
  }

  function start(T, { about, skills, projects, achievements, contact }) {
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
    const capNum = caption.querySelector('.cmp-num');
    const capText = caption.querySelector('.cmp-text');

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch (err) {
      wrap.remove();
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(0, 0, 7.4);
    buildStage(T, renderer, scene);
    const models = buildModels(T);
    Object.values(models).forEach((m) => scene.add(m));

    /* ── Keys: one per stop on the page ──
       model, where it rests (fraction of the viewport, centre of the object), caption, and the
       element whose arrival forms it. */
    const projectCards = Array.from(projects.querySelectorAll('.project-card'));
    const keys = [];
    const add = (el, model, at, num, text, kind) => keys.push({ el, model, at, num, text, kind: kind || 'section' });

    add(about, 'dust', '.edu-slot', '', '', 'start');
    // It stays out of the painting. Below it, the object gathers beside the Education heading at half
    // size (laptop), so it never covers the painting, the text or the cards
    add(about, 'planet', '.edu-slot', '', '', 'about-in');
    add(about, 'cap', '.edu-slot', '', '');
    keys[0].scale = keys[1].scale = keys[2].scale = 0.5;
    if (skills) add(skills, 'code', [0.86, 0.26], 'Stack', 'Java, Python, JavaScript');
    projectCards.forEach((card, i) => {
      const id = (Array.from(card.classList).find((c) => c.startsWith('project-card--') && c !== 'project-card--live') || '')
        .replace('project-card--', '');
      const name = card.querySelector('h3') ? card.querySelector('h3').textContent.split(/\s+–\s+/)[0].trim() : '';
      add(card, models[PROJECT_MODELS[id]] ? PROJECT_MODELS[id] : 'code', [0.14, 0.5], String(i + 1).padStart(2, '0'), name, 'project');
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
      boxSize = Math.round(phone ? Math.min(104, vw * 0.26) : cmpClamp(vw * 0.17, 160, 250));
      const dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
      // Only touch the canvas when its size really changes: on a phone the address bar showing and
      // hiding fires resize events, and resetting the canvas each time is what made scrolling hitch
      if (canvas.width !== Math.round(boxSize * dpr)) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(boxSize, boxSize);
        wrap.style.width = `${boxSize}px`;
        wrap.style.setProperty('--cmp-box', `${boxSize}px`);
        drawnKey = '';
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

    let posX = vw * 0.82;     // where the object is drawn (follows its resting spot with a lag)
    let posY = vh * 0.6;
    let shown = 0;            // overall visibility, eased
    let scaleNow = 0.5;       // drawn size relative to the box, eased
    let lastT = 0;
    let lastIdx = -1;
    let drawnKey = '';
    let lastDraw = 0;
    let lookX = 0;            // eased turn toward the pointer
    let lookY = 0;
    let pointer = null;       // pointer position in the viewport, or null

    function stageNow() {
      const y = window.scrollY;
      let st = cmpStage(y, stops);
      // While the projects drum is on screen, follow the drum itself, so the model always matches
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

    function frame(now) {
      raf = 0;
      const t = now || performance.now();
      const dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 1 / 60);
      lastT = t;

      const { index, morph } = stageNow();
      const a = keys[index];
      const b = keys[Math.min(index + 1, keys.length - 1)];

      // Visible from the moment the dust starts gathering until the page ends; hidden over the story
      const want = window.scrollY < stops[0] ? 0 : 1;
      shown += (want - shown) * (1 - Math.exp(-5 * dt));
      if (Math.abs(want - shown) < 0.004) shown = want;

      // Resting spot: blend the two keys' spots by the morph; the object trails toward it
      let tx;
      let ty;
      if (phone) {
        tx = vw - boxSize / 2 - 10;
        ty = vh - boxSize / 2 - 20;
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

      // Phone: a still badge. Draw only when the model changes, at most 30 times a second, then sleep
      if (phone) {
        const keyNow = `${index}:${morph.toFixed(3)}`;
        const fading = shown !== want;
        if (keyNow === drawnKey) {
          if (fading || !settled) raf = requestAnimationFrame(frame);
          return;
        }
        if (t - lastDraw < 32) { raf = requestAnimationFrame(frame); return; }
        lastDraw = t;
        drawnKey = keyNow;
      }

      // Which model is on screen, how big, and how far through its spin out or in
      const swap = a.model === b.model ? { which: 0, scale: 1, spin: 0 } : cmpSwap(morph);
      const key = swap.which ? b : a;
      const secs = phone ? 0 : t / 1000;
      Object.keys(models).forEach((name) => { models[name].visible = false; });
      const m = models[key.model];
      m.visible = swap.scale > 0.001;
      m.scale.setScalar(m.userData.k * swap.scale);

      // Turn a little toward the mouse pointer when it is around
      let wantX = 0;
      let wantY = 0;
      if (pointer && !phone) {
        wantY = cmpClamp((pointer[0] - posX) / (vw * 0.5), -1, 1) * 0.6;
        wantX = cmpClamp((pointer[1] - posY) / (vh * 0.5), -1, 1) * 0.4;
      }
      const ease = 1 - Math.exp(-4 * dt);
      lookX += (wantX - lookX) * ease;
      lookY += (wantY - lookY) * ease;

      const inner = m.userData.inner;
      const idle = m.userData.spin ? secs * 0.6 : Math.sin(secs * 0.8) * 0.45;
      inner.rotation.y = idle + lookY + swap.spin;
      m.rotation.x = lookX + Math.sin(secs * 0.9) * 0.06;
      if (m.userData.tick) m.userData.tick(phone ? 1.2 : secs);

      renderer.render(scene, camera);

      // Laptop keeps the gentle sway going; a phone sleeps once the model and spot have settled
      if (!document.hidden && (!phone || !settled || shown !== want)) raf = requestAnimationFrame(frame);
    }

    let raf = 0;
    const kick = () => { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } };
    window.addEventListener('scroll', kick, { passive: true });
    document.addEventListener('pdmove', kick);   // the projects drum turned (a sideways swipe on a phone)

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      pointer = [e.clientX, e.clientY];
    }, { passive: true });
    document.addEventListener('pointerleave', () => { pointer = null; });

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
    // The GPU can drop the canvas (driver reset, too many tabs): just go away quietly
    canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); wrap.remove(); });

    layout();
    [posX, posY] = spotOf(keys[0]);
    wrap.classList.add('is-live');
    kick();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
