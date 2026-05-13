/* =============================================================
 * SIMULE — main.js
 *
 * Hero-only ambient rain (subtle, low-density, blue-only),
 * scroll-reveal, smooth-scroll, seed id, sub-nav shadow on scroll.
 * ============================================================= */

(function () {
  'use strict';

  /* ---------- HERO AMBIENT RAIN (contained to .hero) ---------- */
  const canvas = document.getElementById('hero-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d', { alpha: true });
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    let cols = 0;
    let drops = [];
    let acc = 0;                   // time accumulator for sub-60fps update
    const STEP_MS = 1000 / 24;     // 24 fps for the rain (decouples from screen 60/120 hz)
    const GLYPHS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789{}<>[]()=∂∑Ωθλμπφψ현실시뮬레이션의식';
    const COL_WIDTH = 22;          // wider spacing → premium, less "matrix kitsch"
    const FONT_PX = 13;
    let rafId = 0;
    let isVisible = true;

    function size() {
      const r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `300 ${FONT_PX}px "JetBrains Mono", "Inter", monospace`;
      cols = Math.floor(W / COL_WIDTH);
      drops = new Array(cols).fill(0).map(() => Math.random() * -60);
    }

    function tick() {
      // gentle fade-trail
      ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < cols; i++) {
        // vignette: dim the rain near the center so the title area stays clean
        const xCenter = (i * COL_WIDTH + COL_WIDTH / 2) / W;
        const distFromCenter = Math.abs(xCenter - 0.5) * 2; // 0..1
        const vignette = Math.max(0, distFromCenter - 0.15) / 0.85; // 0..1, dim middle 30%
        if (vignette < 0.05 && Math.random() < 0.7) continue;

        const ch = GLYPHS[(Math.random() * GLYPHS.length) | 0];
        const x = i * COL_WIDTH;
        const y = drops[i] * FONT_PX;
        // pure cool blue, no white flashes — keeps it elegant
        const a = 0.18 + 0.20 * vignette;
        ctx.fillStyle = `rgba(120, 170, 230, ${a})`;
        ctx.fillText(ch, x, y);

        drops[i]++;
        if (y > H && Math.random() > 0.965) drops[i] = -2;
      }
    }

    function loop(now) {
      const t = now || performance.now();
      acc += t - (loop._last || t);
      loop._last = t;
      if (acc >= STEP_MS) {
        acc = acc % STEP_MS;
        tick();
      }
      rafId = requestAnimationFrame(loop);
    }
    function start() { if (!rafId) { loop._last = 0; rafId = requestAnimationFrame(loop); } }
    function stop()  { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

    size();
    start();
    window.addEventListener('resize', () => { stop(); size(); start(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (isVisible) start(); });

    // pause when hero out of view
    const hero = document.querySelector('.hero');
    if (hero && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(([e]) => {
        isVisible = e.isIntersecting;
        if (isVisible) start(); else stop();
      }, { threshold: 0 });
      io.observe(hero);
    }
  }

  /* ---------- SEED ID ---------- */
  const seedEl = document.getElementById('seed');
  if (seedEl) {
    const s = Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    seedEl.textContent = '0x' + s.toUpperCase();
  }

  /* ---------- SCROLL REVEAL ---------- */
  const targets = document.querySelectorAll(
    '.tile-inner, .header-row, .util-card, .odds-shell, blockquote, .references, .nested-canvas-wrap'
  );
  targets.forEach(el => el.classList.add('reveal'));
  const io2 = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io2.unobserve(e.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
  targets.forEach(el => io2.observe(el));

  /* ---------- STAGGERED CARD REVEAL + POINTER GLOW ---------- */
  document.querySelectorAll('.trilemma-grid .util-card').forEach((card, i) => {
    card.style.transitionDelay = (i * 0.12) + 's';
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  });

  /* ---------- SUB-NAV SHADOW ON SCROLL ---------- */
  const subNav = document.querySelector('.sub-nav');
  if (subNav) {
    const onScroll = () => {
      subNav.classList.toggle('is-scrolled', window.scrollY > 4);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- SMOOTH-SCROLL ---------- */
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id && id.length > 1) {
        const target = document.querySelector(id);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  });
})();
