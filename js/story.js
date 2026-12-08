// story.js: the hero's rotating line and the pinned scroll story under the hero.
//   1. Hero line: "I write code that leaves the laptop and ___" types and retypes its ending
//   2. Story: #story pins while five painted chapters play out, scrubbed by the scroll. Each
//      painting wipes in, drifts slowly while it holds, then lifts away as the next one arrives.
//      The last chapter decodes the binary portrait into the real photo with a scan line.
// With prefers-reduced-motion the line stays still and the story is a plain list of chapters.
'use strict';

/* ─── Timeline maths (pure, tested in tests/story.test.js) ──────────────────
   Time is measured in "chapter units" q: chapter i is fully in at q = i. It wipes in over
   [i - ENTER, i], holds, and leaves over [i + 1 - ENTER, i + 1 - ENTER + EXIT], overlapping the next
   chapter's entry. The last chapter never leaves; its portrait decodes over [n - 1 + 0.05, n - 0.45]. */
const STORY_ENTER = 0.35;
const STORY_EXIT = 0.3;
const STORY_TAIL = 0.8;     // chapter units held after the last chapter is in

function storyClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function storyEase(t) { return t * t * (3 - 2 * t); }

/** Total chapter units the pinned scroll covers for `n` chapters. */
function storySpan(n) { return STORY_ENTER + (n - 1) + STORY_TAIL; }

/** Chapter time q for scroll progress p (0..1) through the pinned track. */
function storyQ(p, n) { return -STORY_ENTER + storyClamp(p, 0, 1) * storySpan(n); }

/** How far chapter i (of n) is in and out at time q: { enter, exit, decode }, each eased 0..1. */
function sceneState(q, i, n) {
  const enter = storyEase(storyClamp((q - (i - STORY_ENTER)) / STORY_ENTER, 0, 1));
  const last = i === n - 1;
  const exit = last ? 0 : storyEase(storyClamp((q - (i + 1 - STORY_ENTER)) / STORY_EXIT, 0, 1));
  const decode = last ? storyEase(storyClamp((q - (n - 1 + 0.05)) / 0.5, 0, 1)) : 0;
  return { enter, exit, decode };
}

/** Index of the chapter that owns time q: the dots and the big number switch halfway through the
    crossfade, when the outgoing chapter starts leaving the incoming one is half in. */
function storyIndex(q, n) {
  const flip = 1 - STORY_ENTER / 2;           // chapter i hands over at q = i + flip
  return storyClamp(Math.floor(q + 1 - flip), 0, n - 1);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { storySpan, storyQ, sceneState, storyIndex, STORY_ENTER, STORY_EXIT };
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

  /* ─── 2. Scroll story ───────────────────────────────────────────────── */
  function initStory() {
    const section = document.getElementById('story');
    if (!section || reduced) return;
    const stage = section.querySelector('.story-stage');
    const scenes = Array.from(section.querySelectorAll('.story-scene'));
    const n = scenes.length;
    if (!stage || n < 2) return;

    section.classList.add('is-live');

    const numEl = section.querySelector('.story-num span');
    const dotsEl = section.querySelector('.story-dots');
    const dots = scenes.map((scene, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="story-dot-label">${scene.dataset.label || ''}</span>`;
      li.addEventListener('click', () => goTo(i));
      dotsEl && dotsEl.appendChild(li);
      return li;
    });

    const parts = scenes.map((scene) => ({
      scene,
      pic: scene.querySelector('.story-pic'),
      img: scene.querySelector('.story-pic img'),
      real: scene.querySelector('.story-me-real'),
      scan: scene.querySelector('.story-scan'),
      lines: Array.from(scene.querySelectorAll('.story-line > span')),
      fades: Array.from(scene.querySelectorAll('.story-kicker, .story-text, .story-cta')),
    }));

    let distance = 1;   // px of scroll while pinned
    let vh = window.innerHeight;
    let current = -1;

    const layout = () => {
      vh = window.innerHeight;
      const perChapter = vh * (window.innerWidth < 768 ? 0.75 : 0.9);
      distance = Math.round(storySpan(n) * perChapter);
      section.style.height = `${distance + vh}px`;
    };

    const goTo = (i) => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      const y = top + ((i + STORY_ENTER) / storySpan(n)) * distance + 2;
      if (window.__lenis) window.__lenis.scrollTo(y, { duration: 1.1 });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    };

    const render = () => {
      ticking = false;
      const rect = section.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > vh) return;
      // Chapter one starts wiping in while the section is still sliding up into place
      const lead = vh * 0.45;
      const p = (lead - rect.top) / (distance + lead);
      const q = storyQ(p, n);

      parts.forEach((part, i) => {
        const { enter, exit, decode } = sceneState(q, i, n);
        const on = enter > 0 && exit < 1;
        part.scene.style.visibility = on ? 'visible' : 'hidden';
        part.scene.classList.toggle('is-current', on && storyIndex(q, n) === i);
        if (!on) return;

        // Painting: wipes in (up on even chapters, from the side on odd), slow drift while it holds
        const hide = ((1 - enter) * 100).toFixed(2);
        part.pic.style.clipPath = i % 2
          ? `inset(0 0 0 ${hide}% round 1.25rem)`
          : `inset(${hide}% 0 0 0 round 1.25rem)`;
        part.pic.style.opacity = (1 - exit).toFixed(3);
        part.pic.style.transform = `translate3d(0, ${(-exit * 8).toFixed(2)}vh, 0) scale(${(1 - exit * 0.06).toFixed(4)})`;
        const drift = storyClamp(q - i, -1, 1);
        if (part.img && !part.real) {
          part.img.style.transform = `scale(${(1.28 - 0.18 * enter + drift * 0.05).toFixed(4)}) translate3d(0, ${(drift * -2).toFixed(2)}%, 0)`;
        }

        // Headline lines rise out of their masks one after the other, and lift out on exit
        // The outgoing words are gone in the first half of the exit; the incoming ones wait for
        // the second half of the entry, so two headlines never share the slot.
        const out = storyClamp(exit * 2, 0, 1);
        part.lines.forEach((line, k) => {
          const t = storyClamp((enter - 0.45) * 2.4 - k * 0.25, 0, 1);
          const o = storyClamp(out * 1.3 - k * 0.15, 0, 1);
          line.style.transform = `translate3d(0, ${((1 - t) * 110 - o * 110).toFixed(2)}%, 0)`;
        });
        const f = storyClamp((enter - 0.5) * 2, 0, 1) * (1 - out);
        part.fades.forEach((el, k) => {
          el.style.opacity = storyClamp(f * 1.2 - k * 0.1, 0, 1).toFixed(3);
          el.style.transform = `translate3d(0, ${((1 - f) * 18).toFixed(2)}px, 0)`;
        });

        // Final chapter: the real photo is decoded from the binary portrait under a scan line
        if (part.real) {
          part.real.style.clipPath = `inset(0 0 ${((1 - decode) * 100).toFixed(2)}% 0)`;
          if (part.scan) {
            part.scan.style.top = `${(decode * 100).toFixed(2)}%`;
            part.scan.style.opacity = decode > 0 && decode < 1 ? '1' : '0';
          }
        }
      });

      const idx = storyIndex(q, n);
      if (idx !== current) {
        current = idx;
        dots.forEach((d, i) => d.classList.toggle('is-on', i === idx));
        if (numEl) {
          numEl.textContent = scenes[idx].dataset.chapter || String(idx + 1).padStart(2, '0');
          numEl.classList.remove('is-flip');
          void numEl.offsetWidth; // restart the flip
          numEl.classList.add('is-flip');
        }
      }
    };

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(render);
    };
    layout();
    render();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', () => { layout(); onScroll(); }, { passive: true });
    // Lazy images change nothing in the layout, but make sure the first frame after load is drawn
    window.addEventListener('load', onScroll);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initHeroSwap();
    initStory();
  });
})();
