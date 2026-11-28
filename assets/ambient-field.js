(() => {
  const canvas = document.querySelector('[data-ambient-field]');
  const ink = canvas?.getContext('2d');
  if (!ink) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const colors = ['#4f72bf', '#697fb8', '#8466bc'];
  const particles = [];
  const linkBands = Array.from({length: 6}, () => []);
  const margin = 26;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  let width = 0;
  let height = 0;
  let pixelWidth = 0;
  let pixelHeight = 0;
  let compact = false;
  let time = 0;
  let frame = 0;
  let nextPaint = 0;
  let lastPaint = 0;
  let leaving = false;
  let painted = false;
  let pointer;

  function makeParticle(x, y) {
    const heading = Math.random() * Math.PI * 2;
    const depth = Math.random();
    const drift = 7 + depth * 10;
    const tone = Math.floor(Math.random() * colors.length);
    return {
      x, y, tone, depth,
      radius: .9 + depth * 1.55,
      dx: Math.cos(heading) * drift,
      dy: Math.sin(heading) * drift,
      phase: Math.random() * Math.PI * 2,
      sway: 4 + Math.random() * 5,
      ring: depth > .88,
      fade: 1, reaction: 0
    };
  }

  function setDensity(count) {
    if (!particles.length) {
      const columns = Math.ceil(Math.sqrt(count * width / height));
      const rows = Math.ceil(count / columns);
      for (let i = 0; i < count; i++) {
        // Jitter the initial lattice to leave breathing room between points.
        const x = (i % columns + .14 + Math.random() * .72) * width / columns;
        const y = (Math.floor(i / columns) + .14 + Math.random() * .72) * height / rows;
        particles.push(makeParticle(x, y));
      }
    }
    particles.length = Math.min(particles.length, count);
    while (particles.length < count) {
      particles.push(makeParticle(Math.random() * width, Math.random() * height));
    }
  }

  function fit() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = Math.min(1.6, devicePixelRatio || 1, Math.sqrt(2400000 / (w * h)));
    const pw = Math.round(w * ratio);
    const ph = Math.round(h * ratio);
    if (w === width && h === height && pw === pixelWidth && ph === pixelHeight) return false;
    if (width && height && w && h) {
      for (const point of particles) {
        point.x *= w / width;
        point.y *= h / height;
      }
    }
    width = w;
    height = h;
    pixelWidth = pw;
    pixelHeight = ph;
    painted = false;
    if (!w || !h) return true;

    compact = width < 650;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    ink.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    setDensity(Math.round(clamp(31 + (width - 390) / 45, 28, 56)));
    pointer = null;
    return true;
  }

  function flow(seconds, pointerStrength) {
    const range = compact ? 122 : 153;
    for (const point of particles) {
      const px = pointer ? pointer.x - point.x : 0;
      const py = pointer ? pointer.y - point.y : 0;
      const distance = pointer ? Math.hypot(px, py) : 0;
      const proximity = pointer ? clamp(1 - distance / range, 0, 1) : 0;
      point.reaction = proximity * proximity * pointerStrength;
      const pull = point.reaction * 27 / Math.max(26, distance);
      const phase = point.phase;
      point.x += (point.dx + point.sway * Math.sin(time * .38 + phase) + px * pull) * seconds;
      point.y += (point.dy + point.sway * Math.cos(time * .31 + phase) + py * pull) * seconds;
      // Wrap past a faded margin so a point never blinks when crossing an edge.
      if (point.x < -margin) point.x += width + 2 * margin;
      else if (point.x > width + margin) point.x -= width + 2 * margin;
      if (point.y < -margin) point.y += height + 2 * margin;
      else if (point.y > height + margin) point.y -= height + 2 * margin;
      point.fade = clamp((Math.min(point.x, point.y, width - point.x, height - point.y) + margin) / (margin + 14), 0, 1);
    }
  }

  function drawLinks() {
    const range = compact ? 104 : 159;
    const limit = range * range;
    for (const bucket of linkBands) bucket.length = 0;
    function connect(a, b, squared) {
      const visibility = Math.min(a.fade, b.fade);
      const distanceGain = 1 - Math.sqrt(squared) / range;
      const highlight = Math.max(a.reaction, b.reaction);
      const strength = clamp((distanceGain * .9 + highlight * .63) * visibility, 0, 1);
      if (strength < .07) return;
      const band = Math.min(linkBands.length - 1, Math.floor(strength * linkBands.length));
      linkBands[band].push(a, b);
    }
    // The graph uses at most two nearest forward links per particle. With a
    // fixed budget of <=56 points the entire search is <=1540 comparisons.
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      if (a.fade < .08) continue;
      let first, second;
      let closest = limit;
      let next = limit;
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        if (b.fade < .08) continue;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const squared = dx * dx + dy * dy;
        if (squared < closest) {
          second = first;
          next = closest;
          first = b;
          closest = squared;
        } else if (squared < next) {
          second = b;
          next = squared;
        }
      }
      if (first) connect(a, first, closest);
      if (second && (a.depth > .58 || a.reaction > .36)) connect(a, second, next);
    }
    ink.strokeStyle = '#647abb';
    for (const [level, links] of linkBands.entries()) {
      if (!links.length) continue;
      ink.globalAlpha = .075 + level * .042;
      ink.lineWidth = level >= 4 ? .9 : .65;
      ink.beginPath();
      for (let i = 0; i < links.length; i += 2) {
        ink.moveTo(links[i].x, links[i].y);
        ink.lineTo(links[i + 1].x, links[i + 1].y);
      }
      ink.stroke();
    }
  }

  function draw(seconds, now) {
    time += seconds;
    const pointerStrength = pointer?.expires ? clamp((pointer.expires - now) / 520, 0, 1) : 1;
    if (pointerStrength === 0) pointer = null;
    flow(seconds, pointerStrength);
    ink.clearRect(0, 0, width, height);
    drawLinks();
    for (const point of particles) {
      if (point.fade < .02) continue;
      const color = colors[point.tone];
      const radius = point.radius + point.reaction * 1.25;
      ink.fillStyle = color;
      ink.globalAlpha = Math.min(.77, (.25 + point.depth * .28 + point.reaction * .35) * point.fade);
      ink.beginPath();
      ink.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ink.fill();
      if (point.ring || point.reaction > .42) {
        ink.strokeStyle = color;
        ink.lineWidth = .67;
        ink.globalAlpha = (.18 + point.reaction * .21) * point.fade;
        ink.beginPath();
        ink.arc(point.x, point.y, radius + 2.4, 0, Math.PI * 2);
        ink.stroke();
      }
    }
    ink.globalAlpha = 1;
    if (!painted) canvas.setAttribute('data-ambient-ready', '');
    painted = true;
  }

  function canDraw() {
    return width > 0 && height > 0 && !document.hidden && !leaving;
  }

  function tick(now) {
    frame = 0;
    if (!canDraw() || reducedMotion.matches) return;
    const interval = compact ? 1000 / 30 : 1000 / 40;
    if (now + 1 >= nextPaint) {
      const step = lastPaint ? Math.min(.07, (now - lastPaint) / 1000) : 0;
      lastPaint = now;
      // Keep the draw limit independent of the display's refresh rate.
      nextPaint = nextPaint ? nextPaint + interval * (1 + Math.floor((now + 1 - nextPaint) / interval)) : now + interval;
      draw(step, now);
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = 0;
    nextPaint = 0;
    pointer = null;
  }

  function update() {
    fit();
    if (!canDraw()) { stop(); return; }
    if (reducedMotion.matches) {
      const clearReaction = Boolean(pointer);
      stop();
      if (!painted || clearReaction) draw(0, performance.now());
      return;
    }
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function trackPointer(event) {
    if (reducedMotion.matches || !canDraw()) return;
    pointer = {x: event.clientX, y: event.clientY, expires: event.pointerType === 'touch' ? performance.now() + 520 : 0};
  }

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') trackPointer(event);
  }, {passive: true});
  window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') trackPointer(event);
  }, {passive: true});
  document.documentElement.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') pointer = null; });
  window.addEventListener('blur', () => { pointer = null; });
  window.addEventListener('resize', update, {passive: true});
  window.addEventListener('pagehide', () => { leaving = true; stop(); });
  window.addEventListener('pageshow', () => { leaving = false; update(); });
  document.addEventListener('visibilitychange', update);
  reducedMotion.addEventListener('change', update);
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(canvas);
  update();
})();
