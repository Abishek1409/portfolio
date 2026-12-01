// scroll-fx.js: smooth (inertial) scrolling and the scroll progress bar.
//   1. Lenis smooth scrolling on mouse/trackpad (native touch scrolling is left alone)
//   2. Progress bar under the nav
//   3. Scroll-linked motion: hero exit, sliding ghost words behind sections, staggered card depth
// Smooth scrolling and the scroll-linked motion are skipped with prefers-reduced-motion.
'use strict';

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* ─── 1. Lenis smooth scroll ─────────────────────────────────────────── */
  function initSmoothScroll() {
    if (reduced || typeof window.Lenis !== 'function') return null;

    let lenis;
    try {
      lenis = new window.Lenis({
        lerp: 0.085,           // lower = floatier; 0.085 feels smooth without lagging behind the wheel
        wheelMultiplier: 1,
        smoothWheel: true,
        syncTouch: false,      // phones keep their own native momentum
        // Let inner scrollers (project details panel, the swipe drum) scroll on their own
        prevent: (node) => !!(node.closest && node.closest('.pd-detail, .pd-swipe .pd-stage, .nav-links.is-open'))
      });
    } catch (err) {
      return null;
    }

    const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);

    // The intro locks the page (html.is-intro). Lenis scrolls programmatically, which ignores
    // overflow:hidden, so it has to be paused for as long as that class is on.
    const syncIntro = () => {
      if (root.classList.contains('is-intro')) lenis.stop();
      else lenis.start();
    };
    new MutationObserver(syncIntro).observe(root, { attributes: true, attributeFilter: ['class'] });
    syncIntro();

    // In-page links glide with Lenis, landing just below the fixed nav
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest && e.target.closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute('href');
      if (id.length < 2) return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const navH = (document.querySelector('.site-header') || {}).offsetHeight || 0;
      lenis.scrollTo(id === '#hero' ? 0 : target, {
        offset: id === '#hero' ? 0 : -navH,
        duration: 1.2,
        easing: (t) => 1 - Math.pow(1 - t, 4),
        onComplete: () => {
          // Keep keyboard focus and the URL in step with where the page landed
          if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
          if (history.replaceState) history.replaceState(null, '', id);
        }
      });
    });

    window.__lenis = lenis;
    return lenis;
  }

  /* ─── 2. Progress bar under the nav ─────────────────────────────────── */
  function initScrollEffects() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const bar = document.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    header.appendChild(bar);

    let ticking = false;
    const update = () => {
      ticking = false;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max)).toFixed(4)})`;
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  /* ─── 3. Scroll-linked motion ────────────────────────────────────────
     Everything here follows the scroll position frame by frame (it scrubs backwards too):
       a. The hero drifts up, shrinks and fades as it leaves
       b. A giant outlined word slides sideways behind each section
       c. Cards sit at staggered depths, so neighbours move at slightly different speeds
     Only the CSS `translate`, `scale` and `opacity` properties are written, never `transform`, so
     the reveal, hover-lift and tilt effects that use `transform` keep working on the same elements. */
  function initScrollMotion() {
    if (reduced) return;
    const phone = window.matchMedia('(max-width: 767.98px)').matches;

    const items = [];   // { el, host, apply(p) }: p = 0 when host's top enters the bottom of the screen, 1 when its bottom leaves the top

    // a. Hero exit
    const hero = document.getElementById('hero');
    const heroInner = hero && hero.querySelector('.hero-inner');
    if (heroInner) {
      items.push({
        host: hero,
        apply(p, rect) {
          // 0 while the hero fills the screen, 1 once it has scrolled fully away
          const out = clamp01(-rect.top / Math.max(1, rect.height));
          const e = out * out * (3 - 2 * out);
          heroInner.style.translate = `0 ${(e * (phone ? 14 : 22)).toFixed(2)}vh`;
          heroInner.style.scale = (1 - e * 0.08).toFixed(4);
          heroInner.style.opacity = (1 - e * 0.85).toFixed(3);
        }
      });
    }

    // b. Ghost words
    const ghosts = [
      ['#about', 'About'],
      ['#skills', 'Skills'],
      ['#achievements', 'Wins'],
      ['#contact', 'Hello'],
    ];
    ghosts.forEach(([sel, word], i) => {
      const section = document.querySelector(sel);
      if (!section) return;
      const ghost = document.createElement('div');
      ghost.className = 'sx-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = `${word} — ${word} — ${word}`;
      section.classList.add('sx-has-ghost');
      section.insertBefore(ghost, section.firstChild);
      const dir = i % 2 ? 1 : -1; // alternate sections slide opposite ways
      items.push({
        host: section,
        apply(p) {
          ghost.style.translate = `${(dir * (p - 0.5) * 40).toFixed(2)}vw 0`;
        }
      });
    });

    // c. Staggered card depth
    const depth = (selector, amounts) => {
      document.querySelectorAll(selector).forEach((el, i) => {
        const amt = amounts[i % amounts.length] * (phone ? 0.5 : 1);
        if (!amt) return;
        items.push({
          host: el,
          apply(p) { el.style.translate = `0 ${((0.5 - p) * amt).toFixed(2)}px`; }
        });
      });
    };
    depth('.skill-group', [0, 50, 20, 70]);
    depth('.achievement-list li', [0, 60]);
    depth('.contact-card', [0, 30, 60, 30]);
    depth('.about-block', [0, 60]);

    if (!items.length) return;

    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight;
      for (const item of items) {
        const rect = item.host.getBoundingClientRect();
        if (rect.bottom < -vh * 0.25 || rect.top > vh * 1.25) continue; // off screen: leave as is
        const p = clamp01((vh - rect.top) / Math.max(1, vh + rect.height));
        item.apply(p, rect);
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  document.addEventListener('DOMContentLoaded', () => {
    initSmoothScroll();
    initScrollEffects();
    initScrollMotion();
  });
})();
