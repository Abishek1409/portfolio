// about.js: reveals in the About section.
//   Stats count up, the work doc types its lines in, the time bar and the score rings fill.
// Each piece plays once, the first time it scrolls into view. Without IntersectionObserver or with
// prefers-reduced-motion nothing is hidden and the numbers simply show their final values.
'use strict';

/** Text for a stat at progress t (0..1): counts from 0 to `target`, padded or with fixed decimals. */
function statText(target, t, pad, decimals) {
  const v = target * Math.min(1, Math.max(0, t));
  if (decimals > 0) return v.toFixed(decimals);
  return String(Math.round(v)).padStart(pad || 0, '0');
}

if (typeof module !== 'undefined' && module.exports) module.exports = { statText };

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  function init() {
    const section = document.getElementById('about');
    if (!section) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof IntersectionObserver !== 'function') return;

    section.classList.add('about--anim');

    const countUp = (el) => {
      const target = parseFloat(el.dataset.count);
      if (!isFinite(target)) return;
      const pad = parseInt(el.dataset.pad || '0', 10);
      const decimals = parseInt(el.dataset.decimals || '0', 10);
      const start = performance.now();
      const dur = 1200;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        el.textContent = statText(target, 1 - Math.pow(1 - t, 3), pad, decimals);
        if (t < 1) requestAnimationFrame(tick);
      };
      el.textContent = statText(target, 0, pad, decimals);
      requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add('is-in');
        if (el.classList.contains('about-stats')) el.querySelectorAll('.stat-num').forEach(countUp);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });

    section.querySelectorAll('.about-stats, .work-card, .edu-item').forEach((el) => io.observe(el));
  }

  document.addEventListener('DOMContentLoaded', init);
})();
