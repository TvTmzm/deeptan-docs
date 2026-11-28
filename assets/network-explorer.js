(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.querySelector('[data-motion-toggle]');
  const motionKey = 'deeptan-motion';
  const scenes = new Map();
  let preference = null;
  let paused;
  let frame = 0;
  let previousTime = 0;
  let leaving = false;

  function readPreference() {
    try { preference = localStorage.getItem(motionKey); } catch { preference = null; }
  }

  function canAnimate() {
    return !paused && !leaving && !document.hidden;
  }

  function tick(now) {
    frame = 0;
    const step = previousTime ? Math.min(70, now - previousTime) : 16;
    previousTime = now;
    for (const scene of scenes.values()) {
      if (!scene.visible) continue;
      scene.time += step;
      scene.draw(scene.time, step);
    }
    schedule();
  }

  function schedule() {
    if (canAnimate() && [...scenes.values()].some(scene => scene.visible)) {
      if (!frame) frame = requestAnimationFrame(tick);
      return;
    }
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
  }

  function updateMotion() {
    paused = preference === 'paused' || (preference !== 'playing' && reducedMotion.matches);
    document.documentElement.toggleAttribute('data-motion-paused', paused);
    if (motionButton) {
      motionButton.hidden = false;
      motionButton.setAttribute('aria-pressed', String(paused));
      motionButton.title = paused ? 'Play background motion' : 'Pause background motion';
    }
    if (!canAnimate()) for (const scene of scenes.values()) scene.stop?.();
    schedule();
  }

  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      const scene = scenes.get(entry.target);
      scene.visible = entry.isIntersecting;
      if (!scene.visible) scene.stop?.();
    }
    schedule();
  }) : null;

  function animate(element, draw, stop) {
    scenes.set(element, {draw, stop, time: 0, visible: !observer});
    observer?.observe(element);
  }

  function animateAmbient(element, index) {
    const layers = [...element.querySelectorAll('[data-nx-ambient-layer]')];
    let paintedAt = 0;
    animate(element, time => {
      if (time - paintedAt < 39) return;
      paintedAt = time;
      for (const [layerIndex, layer] of layers.entries()) {
        const phase = 1.1 * (layerIndex + index);
        const x = 7.5 * (Math.sin(time / (2200 + 340 * layerIndex) + phase) - Math.sin(phase));
        const y = 5.5 * (Math.sin(time / (2780 + 240 * layerIndex) + phase) - Math.sin(phase));
        layer.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ')');
      }
    });
  }

  function initExplorer(root) {
    const svg = root.querySelector('.nx-map');
    const controls = root.querySelector('.nx-controls');
    const picker = root.querySelector('[data-nx-select]');
    const reset = root.querySelector('[data-nx-reset]');
    const name = root.querySelector('[data-nx-name]');
    const detail = root.querySelector('[data-nx-detail]');
    const announcement = root.querySelector('[data-nx-announcement]');
    const particles = root.querySelector('.nx-particles');
    const bounds = svg.viewBox.baseVal;
    const nodes = new Map();

    for (const element of root.querySelectorAll('[data-node]')) {
      const id = Number(element.dataset.node);
      const x = Number(element.dataset.x);
      const y = Number(element.dataset.y);
      const label = element.querySelector('.nx-label');
      nodes.set(id, {
        id, element, x, y, label, name: label.textContent, startX: x, startY: y, baseX: x, baseY: y,
        labelX: Number(label.getAttribute('x')), labelY: Number(label.getAttribute('y')),
        anchor: label.getAttribute('text-anchor'),
        radius: Number(element.querySelector('.nx-dot').getAttribute('r')),
        neighbors: [], edges: [], faces: []
      });
    }
    const ordered = Array.from(nodes.values());
    const edges = [];
    for (const line of root.querySelectorAll('[data-edge]')) {
      const [a,b] = line.dataset.edge.split(' ').map(id => nodes.get(Number(id)));
      const edge = {line, a, b};
      edges.push(edge);
      a.edges.push(edge);
      b.edges.push(edge);
      a.neighbors.push(b);
      b.neighbors.push(a);
    }
    const faces = [];
    for (const polygon of root.querySelectorAll('[data-face]')) {
      const members = polygon.dataset.face.split(' ').map(id => nodes.get(Number(id)));
      const face = {polygon, members};
      faces.push(face);
      for (const node of members) node.faces.push(face);
    }

    let selected = null;
    let preview = null;
    let painted = null;
    let tabStop = ordered[0];
    let drag = null;
    let dragFrame = 0;
    let inputPoint = null;
    let pointer = null;
    let near = null;
    let pulseNode = null;
    let pulseUntil = 0;
    let time = 0;
    let paintedAt = 0;
    const dots = Array.from({length: 14}, () => {
      const dot = document.createElementNS(svg.namespaceURI, 'circle');
      dot.setAttribute('r', '2');
      dot.setAttribute('visibility', 'hidden');
      dot.setAttribute('opacity', '0');
      return dot;
    });
    particles.append(...dots);
    const geneList = node => node.neighbors.map(n => n.name).sort().join(', ');
    const setTabStop = node => {
      tabStop.element.setAttribute('tabindex','-1');
      tabStop = node;
      node.element.setAttribute('tabindex','0');
    };

    function setNear(node) {
      if (near === node) return;
      near?.element.classList.remove('nx-near');
      if (near) for (const {line} of near.edges) line.classList.remove('nx-near');
      near = node;
      near?.element.classList.add('nx-near');
      if (near) for (const {line} of near.edges) line.classList.add('nx-near');
    }

    function pulse(node) {
      if (!node || !canAnimate()) return;
      pulseNode = node;
      pulseUntil = time + 800;
    }

    function clearParticles() {
      if (particles.getAttribute('visibility') === 'hidden') return;
      particles.setAttribute('visibility', 'hidden');
      for (const dot of dots) {
        dot.setAttribute('visibility', 'hidden');
        dot.setAttribute('opacity', '0');
      }
    }

    function drawParticles() {
      const node = near || (time < pulseUntil ? pulseNode : null);
      if (!node) { clearParticles(); return; }
      const gain = near ? Math.max(.16, 1 - near.distance / pointer.range) : (pulseUntil - time) / 800;
      const neighbors = node.edges.slice(0, 7);
      particles.removeAttribute('visibility');
      for (const [index, dot] of dots.entries()) {
        const edge = neighbors[index >> 1];
        if (!edge) {
          dot.setAttribute('visibility', 'hidden');
          dot.setAttribute('opacity', '0');
          continue;
        }
        // Balanced particles on an undirected association. They move in both directions.
        const phase = (time / 1150 + (index >> 1) * .18) % 1;
        const position = index % 2 ? 1 - phase : phase;
        dot.setAttribute('class', edge.line.classList.item(0));
        dot.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', String(edge.a.x + (edge.b.x - edge.a.x) * position));
        dot.setAttribute('cy', String(edge.a.y + (edge.b.y - edge.a.y) * position));
        dot.setAttribute('opacity', (Math.sin(Math.PI * phase) * (.22 + .78 * gain)).toFixed(2));
      }
    }

    function showNeighborhood(node, highlighted) {
      if (!node) return;
      node.element.classList.toggle('nx-chosen',highlighted);
      for (const neighbor of node.neighbors) neighbor.element.classList.toggle('nx-adjacent',highlighted);
      for (const {line} of node.edges) line.classList.toggle('nx-linked',highlighted);
    }

    function refresh() {
      const active = preview || selected;
      if (active !== painted) {
        showNeighborhood(painted,false);
        showNeighborhood(active,true);
        painted = active;
        pulse(active);
      }
      root.toggleAttribute('data-nx-active',Boolean(active));
      if (active) {
        name.textContent = `${active.name} · ${active.neighbors.length} neighbors`;
        detail.textContent = geneList(active);
      } else {
        name.textContent = '';
        detail.textContent = '';
      }
      reset.disabled = !selected && !ordered.some(n => n.baseX !== n.startX || n.baseY !== n.startY);
    }

    function select(node) {
      if (selected) selected.element.setAttribute('aria-pressed','false');
      selected = node;
      preview = null;
      if (node) {
        setTabStop(node);
        node.element.setAttribute('aria-pressed','true');
      }
      picker.value = node ? String(node.id) : '';
      announcement.textContent = node
        ? `Selected ${node.name}. Neighbors: ${geneList(node)}.`
        : 'Gene selection cleared.';
      refresh();
    }

    function placeLabel(node) {
      let dx = node.labelX;
      let dy = node.labelY;
      let anchor = node.anchor;
      if (node.x < 50 && anchor === 'end') { dx = 10; anchor = 'start'; }
      if (node.x > bounds.width - 50 && anchor === 'start') { dx = -10; anchor = 'end'; }
      if (node.y < 30 && dy < 0) dy = 18;
      if (node.y > bounds.height - 24 && dy > 0) dy = -13;
      node.label.setAttribute('x',String(dx));
      node.label.setAttribute('y',String(dy));
      node.label.setAttribute('text-anchor',anchor);
    }

    function drawNode(node) {
      node.element.setAttribute('transform', 'translate(' + node.x + ' ' + node.y + ')');
    }

    function drawEdge({line, a, b}) {
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x);
      line.setAttribute('y2', b.y);
    }

    function drawFace({polygon, members}) {
      polygon.setAttribute('points', members.map(node => node.x + ',' + node.y).join(' '));
    }

    function moveNode(node, x, y) {
      node.x = x;
      node.y = y;
      drawNode(node);
      placeLabel(node);
      for (const edge of node.edges) drawEdge(edge);
      for (const face of node.faces) drawFace(face);
    }

    function updatePointer() {
      if (!inputPoint) return;
      const {x, y, range} = pointerLocation(inputPoint) || {};
      pointer = Number.isFinite(x) ? {x, y, range} : null;
      inputPoint = null;
    }

    function draw(activeTime) {
      time = activeTime;
      updatePointer();
      const interval = pointer || drag ? 16 : 32;
      if (time - paintedAt < interval) return;
      const blend = 1 - Math.exp(-(time - paintedAt) / 125);
      paintedAt = time;
      const ramp = Math.min(1, time / 1000);
      const changed = new Set();
      let nearest = null;
      const range = pointer?.range || 0;
      let nearDistance = near ? range * 1.1 : range;
      for (const node of ordered) {
        if (node === drag?.node) continue;
        const dx = pointer ? node.x - pointer.x : 0;
        const dy = pointer ? node.y - pointer.y : 0;
        const distance = pointer ? Math.hypot(dx, dy) : 0;
        if (pointer && distance < nearDistance) {
          nearest = node;
          nearDistance = distance;
        }
        const phase = node.id * 2.3999;
        const depth = 5.4 + node.id % 5;
        const driftX = depth * (.72 * Math.sin(time / (1830 + node.id % 7 * 270) + phase) +
          .28 * Math.sin(time / 5800 + node.baseY * .022));
        const driftY = depth * (.68 * Math.sin(time / (2080 + node.id % 11 * 193) + phase * .72) +
          .52 * Math.sin(time / 4450 + node.baseX * .018));
        const proximity = pointer ? Math.max(0, 1 - distance / range) : 0;
        // Keep the center easy to hit and use a smooth, weak deformation nearby.
        const push = distance > .1 ? 23 * proximity * proximity * Math.min(1, distance / 25) / distance : 0;
        const targetX = node.baseX + ramp * driftX + dx * push;
        const targetY = node.baseY + ramp * driftY + dy * push;
        const x = Math.round((node.x + blend * (targetX - node.x)) * 100) / 100;
        const y = Math.round((node.y + blend * (targetY - node.y)) * 100) / 100;
        if (node.x === x && node.y === y) continue;
        node.x = x;
        node.y = y;
        changed.add(node);
        drawNode(node);
      }
      if (nearest) nearest.distance = nearDistance;
      setNear(nearest);
      for (const edge of edges) if (changed.has(edge.a) || changed.has(edge.b)) drawEdge(edge);
      for (const face of faces) if (face.members.some(node => changed.has(node))) drawFace(face);
      drawParticles();
    }

    const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
    function nudge(node,x,y) {
      // Keep the visible glyphs individually selectable when a gene is dragged.
      for (const other of ordered) {
        if (other === node) continue;
        const dx = x - other.x;
        const dy = y - other.y;
        const gap = Math.hypot(dx,dy);
        const distance = node.radius+other.radius+4;
        if (gap >= distance) continue;
        const angle = gap > .01 ? Math.atan2(dy,dx) : Math.atan2(node.y-other.y,node.x-other.x);
        x = other.x + Math.cos(angle)*distance;
        y = other.y + Math.sin(angle)*distance;
      }
      node.baseX = clamp(x, bounds.x + 15, bounds.x + bounds.width - 15);
      node.baseY = clamp(y, bounds.y + 15, bounds.y + bounds.height - 15);
      moveNode(node, node.baseX, node.baseY);
      reset.disabled = false;
    }

    // Invert the full SVG viewport transform so drag works across breakpoints,
    // scrolling and browser zoom, including the SVG's letterboxed margins.
    function pointerLocation(event) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return null;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return {x: point.x, y: point.y, range: clamp(59 / Math.hypot(matrix.a, matrix.b), 40, 108)};
    }

    function applyDrag() {
      dragFrame = 0;
      if (!drag || !drag.moved) return;
      nudge(drag.node,drag.nextX,drag.nextY);
    }

    function finishDrag(cancelled) {
      if (!drag) return;
      const {node, pointerId, moved, originX, originY, baseX, baseY} = drag;
      if (dragFrame) cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      if (!cancelled) applyDrag();
      else if (moved) {
        node.baseX = baseX;
        node.baseY = baseY;
        moveNode(node, originX, originY);
      }
      drag = null;
      root.removeAttribute('data-nx-drag');
      if (node.element.hasPointerCapture(pointerId)) node.element.releasePointerCapture(pointerId);
      if (cancelled) {
        preview = null;
        refresh();
      } else {
        select(!moved && selected === node ? null : node);
        if (moved) pulse(node);
      }
    }

    // SVG child elements do not consistently participate in touch-action on
    // mobile browsers. Claim a single touch on a gene while leaving the
    // surrounding graph surface available for normal page scrolling.
    svg.addEventListener('touchstart',event => {
      if (event.touches.length === 1 && event.target.closest('[data-node]')) event.preventDefault();
    }, {passive:false});

    svg.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        inputPoint = {clientX: event.clientX, clientY: event.clientY};
      }
    }, {passive: true});
    function releasePointer() {
      pointer = inputPoint = null;
      setNear(null);
    }
    for (const event of ['pointerleave', 'pointercancel']) svg.addEventListener(event, releasePointer);
    window.addEventListener('scroll', releasePointer, {passive: true});

    for (const [index,node] of ordered.entries()) {
      const el = node.element;
      el.setAttribute('role','button');
      el.setAttribute('aria-label',`Simulated gene ${node.name}, ${node.neighbors.length} neighbors`);
      el.setAttribute('aria-pressed','false');
      el.setAttribute('tabindex',index === 0 ? '0' : '-1');
      el.addEventListener('focus', () => {
        setTabStop(node);
        if (el.matches(':focus-visible')) { preview = node; refresh(); }
      });
      el.addEventListener('blur', () => {
        if (!drag && preview === node) { preview = null; refresh(); }
      });
      el.addEventListener('keydown', event => {
        const indexDelta = {ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
        if (indexDelta && event.shiftKey) {
          event.preventDefault();
          const dx = event.key === 'ArrowRight' ? 8 : event.key === 'ArrowLeft' ? -8 : 0;
          const dy = event.key === 'ArrowDown' ? 8 : event.key === 'ArrowUp' ? -8 : 0;
          if (selected !== node) select(node);
          nudge(node,node.x+dx,node.y+dy);
        } else if (indexDelta || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          let next = (index + indexDelta + ordered.length) % ordered.length;
          if (event.key === 'Home') next = 0;
          if (event.key === 'End') next = ordered.length - 1;
          ordered[next].element.focus({preventScroll:true});
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select(selected === node ? null : node);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          select(null);
        }
      });
      // Synthetic activation (e.g. assistive technology) has no pointer stream.
      el.addEventListener('click',event => { if (event.detail === 0) select(selected === node ? null : node); });
      el.addEventListener('pointerdown',event => {
        if (drag || event.button !== 0 || !event.isPrimary) return;
        const p = pointerLocation(event);
        if (!p) return;
        drag = {node, pointerId:event.pointerId, screenX:event.clientX, screenY:event.clientY,
          originX:node.x, originY:node.y, baseX:node.baseX, baseY:node.baseY,
          offsetX:node.x-p.x, offsetY:node.y-p.y, nextX:node.x, nextY:node.y, moved:false};
        el.setPointerCapture(event.pointerId);
        preview = node;
        refresh();
      });
      el.addEventListener('pointermove',event => {
        if (!drag || event.pointerId !== drag.pointerId || drag.node !== node) return;
        if (!drag.moved && Math.hypot(event.clientX-drag.screenX,event.clientY-drag.screenY) < 3.5) return;
        const p = pointerLocation(event);
        if (!p) return;
        drag.moved = true;
        drag.nextX = p.x + drag.offsetX;
        drag.nextY = p.y + drag.offsetY;
        root.setAttribute('data-nx-drag','');
        if (!dragFrame) dragFrame = requestAnimationFrame(applyDrag);
      });
      el.addEventListener('pointerup',event => {
        if (drag && event.pointerId === drag.pointerId) finishDrag(false);
      });
      for (const type of ['pointercancel','lostpointercapture']) el.addEventListener(type,event => {
        if (drag && event.pointerId === drag.pointerId) finishDrag(true);
      });
    }

    picker.addEventListener('change', () => select(nodes.get(Number(picker.value)) || null));
    reset.addEventListener('click', () => {
      finishDrag(true);
      for (const node of ordered) {
        node.baseX = node.startX;
        node.baseY = node.startY;
        moveNode(node, node.startX, node.startY);
      }
      select(null);
      setTabStop(ordered[0]);
      picker.focus({preventScroll:true});
      announcement.textContent = 'Network layout and selection reset.';
    });
    animate(svg, draw, () => {
      finishDrag(true);
      releasePointer();
      pulseNode = null;
      pulseUntil = 0;
      clearParticles();
    });

    svg.setAttribute('role','group');
    svg.setAttribute('aria-describedby','nx-desc nx-keyboard');
    controls.hidden = false;
    root.setAttribute('data-nx-ready','');
    refresh();
  }

  readPreference();
  const explorer = document.querySelector('[data-gene-network]');
  if (explorer && !explorer.hasAttribute('data-nx-ready')) initExplorer(explorer);
  document.querySelectorAll('[data-nx-ambient]').forEach(animateAmbient);
  if (motionButton) motionButton.addEventListener('click', () => {
    preference = paused ? 'playing' : 'paused';
    try { localStorage.setItem(motionKey, preference); } catch {}
    updateMotion();
  });
  reducedMotion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', updateMotion);
  window.addEventListener('pagehide', () => { leaving = true; updateMotion(); });
  window.addEventListener('pageshow', () => { leaving = false; readPreference(); updateMotion(); });
  window.addEventListener('storage', event => { if (event.key === motionKey || event.key === null) {
    readPreference();
    updateMotion();
  } });
  updateMotion();
})();
