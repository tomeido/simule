/* =============================================================
 * SIMULE — simulation.js
 *
 *  (1) NESTED UNIVERSES — fractal zoom with labels + narrative.
 *      The visual is a recursive "Russian doll" of glowing circles.
 *      Each visible universe is LABELED (기저 현실 / 시뮬레이션 / 당신).
 *      A narrative caption + depth-chain breadcrumb explain what
 *      depth means in plain Korean and update in real time.
 *
 *  (2) PROBABILITY — P(real) = 1 / (1 + N).
 * ============================================================= */

(function () {
  'use strict';

  /* ====================================================
   * 1) NESTED UNIVERSES
   * ==================================================== */
  const canvas = document.getElementById('nested-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d', { alpha: false });

  const depthEl       = document.getElementById('depth-readout');
  const depthSubEl    = document.getElementById('depth-sub');
  const probEl        = document.getElementById('prob-readout');
  const probSubEl     = document.getElementById('prob-sub');
  const narrativeText = document.getElementById('narrative-text');
  const narrativeBadge= document.getElementById('narrative-badge');
  const chainTrack    = document.getElementById('chain-track');

  const speedBtns = {
    slow:   document.getElementById('speed-slow'),
    normal: document.getElementById('speed-normal'),
    fast:   document.getElementById('speed-fast'),
    pause:  document.getElementById('speed-pause'),
  };
  const stepInBtn = document.getElementById('step-in');

  /* ----- Tuning ----- */
  const CHILD_R_REL  = 0.22;
  const RING_DIST    = 0.56;
  const ROOT_FRAC    = 0.42;
  const RESET_AT     = 1 / CHILD_R_REL;        // ≈ 4.55
  const VISIBLE_DEPTH= 4;
  const SPRITE_SIZE  = 512;
  const ZOOM_RATES   = { slow: 1.18, normal: 1.45, fast: 2.20, pause: 1.0 };

  /* ----- State ----- */
  let dpr = 1, W = 0, H = 0;
  let depth = 0;
  let zoom = 1;
  let camX = 0, camY = 0;
  let targetX = 0, targetY = 0;
  let zoomRateKey = 'pause';  // start paused so users can read LV 0 before things move
  let lastT = performance.now();
  let stars = [];
  let isVisible = true;
  let rafId = 0;

  /* ----- 7-child slot pattern (1 center + 6 hex ring) ----- */
  const CHILD_SLOTS = (() => {
    const arr = [{ x: 0, y: 0 }];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      arr.push({ x: Math.cos(a) * RING_DIST, y: Math.sin(a) * RING_DIST });
    }
    return arr;
  })();

  function rotForPath(pathDepth, level) {
    let h = (pathDepth * 2654435761 + level * 40503) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return (h / 0xffffffff) * Math.PI * 2;
  }

  /* ====== Offscreen sprite — cool blue universe ====== */
  function buildSprite(palette) {
    const c = document.createElement('canvas');
    c.width = c.height = SPRITE_SIZE;
    const g = c.getContext('2d');
    const cx = SPRITE_SIZE / 2, cy = SPRITE_SIZE / 2;
    const R = SPRITE_SIZE / 2 - 4;

    const fill = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    palette.fill.forEach(([s, color]) => fill.addColorStop(s, color));
    g.fillStyle = fill;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();

    const edge = g.createRadialGradient(cx, cy, R * 0.85, cx, cy, R);
    palette.edge.forEach(([s, color]) => edge.addColorStop(s, color));
    g.fillStyle = edge;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();

    g.strokeStyle = palette.stroke;
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();

    const pull = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.13);
    palette.pull.forEach(([s, color]) => pull.addColorStop(s, color));
    g.fillStyle = pull;
    g.beginPath(); g.arc(cx, cy, R * 0.13, 0, Math.PI * 2); g.fill();
    return c;
  }

  // Cool blue universe (the simulation look) — used for depth > 0 roots and all children.
  const SIM_SPRITE = buildSprite({
    fill:  [[0.00,'rgba(80,150,230,0.16)'],[0.40,'rgba(40,110,200,0.07)'],[0.85,'rgba(20,60,140,0.02)'],[1.00,'rgba(0,30,90,0)']],
    edge:  [[0.00,'rgba(180,215,255,0)'],[0.70,'rgba(180,215,255,0.18)'],[0.95,'rgba(220,235,255,0.60)'],[1.00,'rgba(220,235,255,0)']],
    pull:  [[0.00,'rgba(220,240,255,0.45)'],[0.50,'rgba(120,180,255,0.10)'],[1.00,'rgba(80,140,220,0)']],
    stroke:'rgba(230,240,255,0.55)',
  });
  // Warm cream universe (the "base reality" look) — only used as root when depth === 0.
  const BASE_SPRITE = buildSprite({
    fill:  [[0.00,'rgba(255,210,140,0.20)'],[0.40,'rgba(230,180,100,0.09)'],[0.85,'rgba(180,130,70,0.02)'],[1.00,'rgba(120,80,40,0)']],
    edge:  [[0.00,'rgba(255,235,200,0)'],[0.70,'rgba(255,235,200,0.20)'],[0.95,'rgba(255,245,225,0.70)'],[1.00,'rgba(255,245,225,0)']],
    pull:  [[0.00,'rgba(255,245,220,0.55)'],[0.50,'rgba(255,210,140,0.12)'],[1.00,'rgba(200,150,80,0)']],
    stroke:'rgba(255,240,210,0.65)',
  });

  /* ----- Resize / DPR ----- */
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height;
    canvas.width  = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initStars();
  }

  /* ----- Stars ----- */
  function initStars() {
    stars = [];
    const count = Math.floor(W * H / 7000);
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.1 + 0.25,
        a: Math.random() * 0.55 + 0.12,
        tw: Math.random() * Math.PI * 2,
        tone: Math.random() < 0.18 ? 1 : 0,
      });
    }
  }
  function drawStars(t) {
    const tt = t * 0.0014;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const f = 0.75 + 0.25 * Math.sin(tt + s.tw);
      ctx.fillStyle = s.tone
        ? `rgba(140,180,240,${s.a * f})`
        : `rgba(220,230,250,${s.a * f})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ====== Recursive draw ======
   * We render with globalAlpha for depth fade. The single offscreen sprite
   * is drawn once per universe (drawImage). The root uses a warm sprite
   * iff depth === 0 (= the very first base reality); otherwise blue. */
  function drawUniverse(cx, cy, r, level, pathDepth, alpha) {
    if (r < 0.6) return;
    if (cx + r < 0 || cx - r > W || cy + r < 0 || cy - r > H) return;

    const isRoot = (level === VISIBLE_DEPTH);
    const sprite = (isRoot && depth === 0) ? BASE_SPRITE : SIM_SPRITE;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, cx - r, cy - r, r * 2, r * 2);

    if (level <= 0) return;

    const rot = rotForPath(pathDepth, level);
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const childR = r * CHILD_R_REL;

    if (r > 110) {
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = 'rgba(110,150,210,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 7; i++) {
        const s = CHILD_SLOTS[i];
        const sx = s.x * cosR - s.y * sinR;
        const sy = s.x * sinR + s.y * cosR;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + sx * r, cy + sy * r);
      }
      ctx.stroke();
    }

    const childAlpha = alpha * 0.78;
    for (let i = 0; i < 7; i++) {
      const slot = CHILD_SLOTS[i];
      const sx = i === 0 ? 0 : (slot.x * cosR - slot.y * sinR);
      const sy = i === 0 ? 0 : (slot.x * sinR + slot.y * cosR);
      drawUniverse(cx + sx * r, cy + sy * r, childR, level - 1, pathDepth * 7 + i, childAlpha);
    }
  }

  /* ----- LABELS on top of the universes ----- */
  function drawLabels(rootCx, rootCy, rootR, rootPath) {
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // ROOT label — top of the universe
    if (rootR > 60) {
      const rootIsBase = depth === 0;
      const rootMain  = rootIsBase ? '기저 현실' : '시뮬레이션';
      const rootSub   = rootIsBase ? 'BASE REALITY · LV 0' : `LV ${depth}`;
      const rootColor = rootIsBase ? '#ffd9a0' : '#dfeaff';
      const fontMain = Math.max(13, Math.min(28, rootR / 11));

      ctx.fillStyle = rootColor;
      ctx.font = `600 ${fontMain}px Inter, sans-serif`;
      ctx.fillText(rootMain, rootCx, rootCy - rootR * 0.85);

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = `500 ${Math.max(9, fontMain * 0.42)}px "JetBrains Mono", monospace`;
      ctx.fillText(rootSub, rootCx, rootCy - rootR * 0.85 + fontMain * 0.85);
    }

    // CHILD labels — only when they're big enough to be readable.
    const rot = rotForPath(rootPath, VISIBLE_DEPTH);
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    const childR = rootR * CHILD_R_REL;
    if (childR < 28) return;

    ctx.font = `500 ${Math.max(10, Math.min(13, childR / 4))}px Inter, sans-serif`;
    for (let i = 0; i < 7; i++) {
      const slot = CHILD_SLOTS[i];
      const sx = i === 0 ? 0 : (slot.x * cosR - slot.y * sinR);
      const sy = i === 0 ? 0 : (slot.x * sinR + slot.y * cosR);
      const ccx = rootCx + sx * rootR;
      const ccy = rootCy + sy * rootR;

      // central child is special — it's where the camera is heading by default
      const isTargeted = (Math.abs(targetX) < 0.001 && Math.abs(targetY) < 0.001 && i === 0) ||
                         (i > 0 && Math.abs(sx * rootR / Math.max(1, zoom) - targetX) < 1 &&
                                   Math.abs(sy * rootR / Math.max(1, zoom) - targetY) < 1);

      ctx.fillStyle = isTargeted ? 'rgba(220,235,255,0.95)' : 'rgba(180,200,235,0.65)';
      ctx.fillText('시뮬레이션', ccx, ccy);
      if (childR > 50) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.font = `500 ${Math.max(8, childR / 7)}px "JetBrains Mono", monospace`;
        ctx.fillText(`LV ${depth + 1}`, ccx, ccy + childR * 0.28);
        ctx.font = `500 ${Math.max(10, Math.min(13, childR / 4))}px Inter, sans-serif`;
      }
    }
  }

  /* ----- Reticle ----- */
  function drawReticle() {
    const cx = W / 2, cy = H / 2;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#2997ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy); ctx.lineTo(cx - 4, cy);
    ctx.moveTo(cx + 4, cy);  ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy - 4);
    ctx.moveTo(cx, cy + 4);  ctx.lineTo(cx, cy + 14);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ====== READOUTS & NARRATIVE ====== */
  // Cumulative simulations along the chain at depth d: sum_{k=0..d} 7^k = (7^(d+1)-1)/6.
  // We use BigInt up to a safe depth, then switch to scientific notation.
  function totalAtDepth(d) {
    if (d <= 11) {
      let total = 0n, term = 1n;
      for (let k = 0; k <= d; k++) { total += term; term *= 7n; }
      return Number(total);
    }
    // approximate, only used for display
    const log10 = (d + 1) * Math.log10(7) - Math.log10(6);
    return { sci: true, mant: Math.pow(10, log10 - Math.floor(log10)), exp: Math.floor(log10) };
  }
  function fmtNumber(n) {
    if (typeof n === 'number') return n.toLocaleString();
    return n.mant.toFixed(2) + ' × 10^' + n.exp;
  }
  // Probability you're in the base reality if there are `total` realities including base
  // and you're randomly assigned to one. = 1 / total.
  function fmtProb(d) {
    // For the storytelling, "realities above you" = depth, so total realities at this layer
    // = depth + 1 (you + all your ancestors). But the philosophical argument compares
    // 1 base reality vs the *total simulations* generated. So we use 1 / totalAtDepth.
    const t = totalAtDepth(d);
    if (typeof t === 'number') {
      const p = 1 / t;
      if (p >= 0.0001) return (p * 100).toFixed(p < 0.01 ? 4 : 2) + '%';
      if (p >= 1e-9)   return (p * 100).toFixed(8) + '%';
      return (p * 100).toExponential(1) + '%';
    }
    return '~10⁻' + t.exp + ' %';
  }

  const NARRATIVES = [
    // depth 0
    {
      badge: 'LV 0 · 기저 현실',
      text: '당신이 ‘기저 현실’에 있다고 가정해 봅시다. 안의 7개 작은 원은 이 현실이 곧 돌릴 시뮬레이션들입니다. 캔버스를 클릭하면 그중 하나로 들어갑니다.'
    },
    // 1
    {
      badge: 'LV 1 · 첫 시뮬레이션',
      text: '당신은 한 층 내려왔습니다. 이제 당신 위에는 1개의 ‘진짜’ 현실이 있습니다. 당신이 그 진짜 현실일 확률은 이미 50% 미만으로 떨어졌습니다.'
    },
    // 2-3
    {
      badge: '깊어진다',
      text: '당신 위에 여러 개의 현실이 쌓여 있습니다. 그중 단 하나만 ‘진짜’ — 나머지는 모두 시뮬레이션입니다.'
    },
    // 4-9
    {
      badge: '확률 붕괴',
      text: '당신이 기저 현실일 확률은 점점 0에 가까워지고 있습니다. 사실, 위쪽 어딘가의 한 문명이 수많은 시뮬레이션을 굴리고 있을 뿐일지도 모릅니다.'
    },
    // 10+
    {
      badge: '거의 확실히',
      text: '당신은 거의 확실히 시뮬레이션 안에 있습니다. 보스트롬의 주장은 바로 이 지점에 도달합니다 — 시뮬레이션을 만들 수 있는 문명이 존재한다면, 우리는 통계적으로 그 안에 있을 가능성이 압도적입니다.'
    },
  ];
  function pickNarrative(d) {
    if (d <= 0) return NARRATIVES[0];
    if (d === 1) return NARRATIVES[1];
    if (d <= 3) return NARRATIVES[2];
    if (d <= 9) return NARRATIVES[3];
    return NARRATIVES[4];
  }

  function renderChain(d) {
    if (!chainTrack) return;
    // Build: [기저 현실] → [시뮬레이션] × min(d, 5) → [당신]
    // If d > 5, collapse middle with "···"
    let html = '<span class="chain-node base" title="기저 현실">기저 현실</span>';
    if (d <= 0) {
      html += '<span class="chain-arrow">→</span><span class="chain-you here">당신 (LV 0)</span>';
    } else if (d <= 5) {
      for (let i = 1; i <= d; i++) {
        html += '<span class="chain-arrow">→</span>';
        html += `<span class="chain-node">시뮬레이션 LV ${i}</span>`;
      }
      html += '<span class="chain-arrow">→</span><span class="chain-you here">당신</span>';
    } else {
      html += '<span class="chain-arrow">→</span><span class="chain-node">시뮬레이션 LV 1</span>';
      html += '<span class="chain-arrow">→</span><span class="chain-node">시뮬레이션 LV 2</span>';
      html += '<span class="chain-arrow">···</span>';
      html += `<span class="chain-node">시뮬레이션 LV ${d - 1}</span>`;
      html += '<span class="chain-arrow">→</span>';
      html += `<span class="chain-node">시뮬레이션 LV ${d}</span>`;
      html += '<span class="chain-arrow">→</span><span class="chain-you here">당신</span>';
    }
    chainTrack.innerHTML = html;
  }

  function updateReadouts() {
    depthEl.textContent = depth.toLocaleString();
    const t = totalAtDepth(depth);
    probEl.innerHTML = fmtProb(depth).replace('%', '<span class="unit">%</span>');
    probSubEl.textContent = '1 / ' + fmtNumber(t);

    depthSubEl.textContent = depth === 0 ? '기저 현실 가정' : `당신 위에 ${depth}개의 현실`;

    const n = pickNarrative(depth);
    if (narrativeText) narrativeText.textContent = n.text;
    if (narrativeBadge) narrativeBadge.textContent = n.badge;
    renderChain(depth);
  }

  /* ----- Frame ----- */
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const rate = ZOOM_RATES[zoomRateKey];

    if (rate > 1.001) zoom *= Math.pow(rate, dt);

    const k = 1 - Math.pow(0.0008, dt);
    camX += (targetX - camX) * k;
    camY += (targetY - camY) * k;

    while (zoom > RESET_AT) {
      zoom /= RESET_AT;
      depth++;
      camX = 0; camY = 0;
      targetX = 0; targetY = 0;
      updateReadouts();
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,2,8,0.45)';
    ctx.fillRect(0, 0, W, H);

    drawStars(now);

    const baseR = Math.min(W, H) * ROOT_FRAC;
    const rootR  = baseR * zoom;
    const rootCx = W / 2 - camX * zoom;
    const rootCy = H / 2 - camY * zoom;
    const rootPath = 1 + depth * 1009;

    drawUniverse(rootCx, rootCy, rootR, VISIBLE_DEPTH, rootPath, 1);
    drawLabels(rootCx, rootCy, rootR, rootPath);
    drawReticle();

    rafId = requestAnimationFrame(frame);
  }

  /* ----- Click → redirect ----- */
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const baseR  = Math.min(W, H) * ROOT_FRAC;
    const rootR  = baseR * zoom;
    const rootCx = W / 2 - camX * zoom;
    const rootCy = H / 2 - camY * zoom;

    const rot = rotForPath(1 + depth * 1009, VISIBLE_DEPTH);
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    let bestD = Infinity, bestSx = 0, bestSy = 0;
    for (let i = 0; i < 7; i++) {
      const s = CHILD_SLOTS[i];
      const sx = i === 0 ? 0 : (s.x * cosR - s.y * sinR);
      const sy = i === 0 ? 0 : (s.x * sinR + s.y * cosR);
      const ccx = rootCx + sx * rootR;
      const ccy = rootCy + sy * rootR;
      const d = Math.hypot(px - ccx, py - ccy);
      if (d < bestD) { bestD = d; bestSx = sx; bestSy = sy; }
    }
    targetX = bestSx * baseR;
    targetY = bestSy * baseR;
  });

  /* ----- Manual "step in" button — discrete one-level zoom ----- */
  let stepping = false;
  if (stepInBtn) {
    stepInBtn.addEventListener('click', () => {
      if (stepping) return;
      animateStep();
    });
  }
  function animateStep() {
    stepping = true;
    const prevSpeed = zoomRateKey;
    setSpeed('pause');                       // suspend auto-zoom for the duration
    const startZoom = zoom;
    const endZoom = zoom * RESET_AT;         // exactly one promotion
    const start = performance.now();
    const dur = 900;
    function step(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);  // ease-out cubic
      zoom = startZoom + (endZoom - startZoom) * eased;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        stepping = false;
        setSpeed(prevSpeed);                 // restore prior speed (usually still pause)
      }
    }
    requestAnimationFrame(step);
  }

  /* ----- Speed control ----- */
  function setSpeed(key) {
    zoomRateKey = key;
    Object.entries(speedBtns).forEach(([k, btn]) => {
      if (btn) btn.classList.toggle('is-active', k === key);
    });
  }
  speedBtns.slow?.addEventListener('click', () => setSpeed('slow'));
  speedBtns.normal?.addEventListener('click', () => setSpeed('normal'));
  speedBtns.fast?.addEventListener('click', () => setSpeed('fast'));
  speedBtns.pause?.addEventListener('click', () => setSpeed('pause'));

  /* ----- Pause when off-screen ----- */
  function start() { if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(frame); } }
  function stop()  { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
      if (isVisible) start(); else stop();
    }, { threshold: 0, rootMargin: '120px' });
    io.observe(canvas);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (isVisible) start();
  });

  /* ----- Boot ----- */
  resize();
  updateReadouts();
  window.addEventListener('resize', resize);
  start();


  /* ====================================================
   * 2) PROBABILITY — slider widget
   * ==================================================== */
  const slider = document.getElementById('sim-count');
  const out    = document.getElementById('sim-count-out');
  const pReal  = document.getElementById('p-real');
  const pSim   = document.getElementById('p-sim');
  const barReal= document.getElementById('bar-real');
  const barSim = document.getElementById('bar-sim');
  if (!slider) return;

  function fmtCount(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(0) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
    return n.toLocaleString();
  }
  function fmtPct(p) {
    if (p === 0) return '0%';
    if (p < 1e-6) return p.toExponential(2) + '%';
    if (p < 0.01) return p.toFixed(6) + '%';
    if (p < 1) return p.toFixed(4) + '%';
    if (p > 99.99 && p < 100) return p.toFixed(4) + '%';
    return p.toFixed(2) + '%';
  }
  function recalc() {
    const exp = parseInt(slider.value, 10);
    const N = Math.pow(10, exp);
    const real = 1 / (1 + N);
    const sim = 1 - real;
    out.textContent = fmtCount(N);
    pReal.textContent = fmtPct(real * 100);
    pSim.textContent  = fmtPct(sim * 100);
    const t = Math.log10(1 + N) / Math.log10(1 + 1e9);
    barSim.style.width  = (t * 100) + '%';
    barReal.style.width = ((1 - t) * 100) + '%';
    slider.style.setProperty('--p', ((exp / 9) * 100) + '%');
  }
  slider.addEventListener('input', recalc);
  recalc();
})();
