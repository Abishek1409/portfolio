// story.js: the hero's rotating line and the stacking chapter cards under the hero.
//   1. Hero line: "I write code that leaves the laptop and ___" types and retypes its ending
//   2. Story: each chapter is a sticky card. The next card slides up over it while the covered one
//      sinks back and dims (--cover), the painting settles as its card arrives (--arrive), and the
//      words rise in once a card is on screen (.is-in). The last card decodes the binary portrait.
// With prefers-reduced-motion the line stays still and the story is a plain list of chapters.
'use strict';

/* ─── Scroll maths (pure, tested in tests/story.test.js) ────────────────── */
function storyClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** 0 while a card's top is at the bottom of the screen, 1 once it reaches where it sticks. */
function storyArrive(top, stickTop, vh) {
  return storyClamp((vh - top) / Math.max(1, vh - stickTop), 0, 1);
}

/** How far a card is covered by the next one, from the next card's top and sticking point. */
function storyCover(nextTop, nextStickTop, vh) {
  return storyArrive(nextTop, nextStickTop, vh);
}

/** Whether a card's words should be shown: on once its top passes 60% of the screen, off again
    only after it drops back below 85%, so the reveal never flickers at the edge. */
function storyIn(top, vh, wasIn) {
  if (top <= vh * 0.6) return true;
  if (top >= vh * 0.85) return false;
  return wasIn;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { storyArrive, storyCover, storyIn };
}

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ─── 1. Hero line ─────────────────────────────────────────────────── */
  function initHeroSwap() {
    const word = document.querySelector('.hero-swap-word');
    if (!word || reduced) return;
    const endings = [
      'runs a real café.',
      'reads your PDFs for you.',
      'spots a sick plant in one photo.',
      'lets a whole team type at once.',
      'puts donations on-chain.',
    ];
    let idx = 0;
    let shown = endings[0];
    let timer = 0;

    const step = (fn, ms) => { timer = setTimeout(fn, ms); };
    const erase = () => {
      if (shown.length) {
        shown = shown.slice(0, -1);
        word.textContent = shown;
        step(erase, 22);
      } else {
        idx = (idx + 1) % endings.length;
        step(type, 260);
      }
    };
    const type = () => {
      const target = endings[idx];
      if (shown.length < target.length) {
        shown = target.slice(0, shown.length + 1);
        word.textContent = shown;
        step(type, 48 + Math.random() * 40);
      } else {
        step(erase, 2300);
      }
    };
    // Wait for the intro to finish, and pause while the tab is hidden
    const start = () => { clearTimeout(timer); step(erase, 2600); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(timer);
      else start();
    });
    start();
  }

  /* ─── 2. Stacking chapter cards ────────────────────────────────────── */
  function initStory() {
    const section = document.getElementById('story');
    if (!section || reduced) return;
    const scenes = Array.from(section.querySelectorAll('.story-scene'));
    if (!scenes.length) return;
    section.classList.add('is-live');

    const state = scenes.map((scene) => ({ scene, stick: 0, cover: -1, arrive: -1, isIn: false }));

    // Where each card sticks, read from its computed `top` (it depends on rem, nav height and --i)
    const layout = () => {
      state.forEach((s) => { s.stick = parseFloat(getComputedStyle(s.scene).top) || 0; });
    };

    let ticking = false;
    const render = () => {
      ticking = false;
      const vh = window.innerHeight;
      const tops = state.map((s) => s.scene.getBoundingClientRect().top);
      state.forEach((s, i) => {
        const arrive = storyArrive(tops[i], s.stick, vh);
        const next = state[i + 1];
        const cover = next ? storyCover(tops[i + 1], next.stick, vh) : 0;
        if (Math.abs(arrive - s.arrive) > 0.001) {
          s.arrive = arrive;
          s.scene.style.setProperty('--arrive', arrive.toFixed(3));
        }
        if (Math.abs(cover - s.cover) > 0.001) {
          s.cover = cover;
          s.scene.style.setProperty('--cover', cover.toFixed(3));
        }
        const isIn = storyIn(tops[i], vh, s.isIn);
        if (isIn !== s.isIn) {
          s.isIn = isIn;
          s.scene.classList.toggle('is-in', isIn);
        }
      });
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(render);
    };

    layout();
    render();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => { layout(); onScroll(); }, { passive: true });
    window.addEventListener('load', () => { layout(); onScroll(); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initHeroSwap();
    initStory();
  });
})();
