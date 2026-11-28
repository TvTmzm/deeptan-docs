(() => {
  const root = document.querySelector('[data-gene-network]');
  if (!root || root.hasAttribute('data-nx-ready')) return;
  const svg = root.querySelector('.nx-map');
  const controls = root.querySelector('.nx-controls');
  const picker = root.querySelector('[data-nx-select]');
  const reset = root.querySelector('[data-nx-reset]');
  const name = root.querySelector('[data-nx-name]');
  const detail = root.querySelector('[data-nx-detail]');
  const announcement = root.querySelector('[data-nx-announcement]');
  const particles = root.querySelector('.nx-particles');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const bounds = svg.viewBox.baseVal;
  const nodes = new Map();

  for (const element of root.querySelectorAll('[data-node]')) {
    const id = Number(element.dataset.node);
    const x = Number(element.dataset.x);
    const y = Number(element.dataset.y);
    const label = element.querySelector('.nx-label');
    nodes.set(id, {
      id, element, x, y, label, name: label.textContent, startX: x, startY: y,
      labelX: Number(label.getAttribute('x')), labelY: Number(label.getAttribute('y')),
      anchor: label.getAttribute('text-anchor'),
      radius: Number(element.querySelector('.nx-dot').getAttribute('r')),
      neighbors: [], edges: [], faces: []
    });
  }
  const ordered = Array.from(nodes.values());
  for (const line of root.querySelectorAll('[data-edge]')) {
    const [a,b] = line.dataset.edge.split(' ').map(id => nodes.get(Number(id)));
    const edge = {line, a, b};
    a.edges.push(edge);
    b.edges.push(edge);
    a.neighbors.push(b);
    b.neighbors.push(a);
  }
  for (const polygon of root.querySelectorAll('[data-face]')) {
    const members = polygon.dataset.face.split(' ').map(id => nodes.get(Number(id)));
    for (const node of members) node.faces.push({polygon, members});
  }

  let selected = null;
  let preview = null;
  let painted = null;
  let tabStop = ordered[0];
  let drag = null;
  let dragFrame = 0;
  let pulseFrame = 0;
  let inView = true;
  const geneList = node => node.neighbors.map(n => n.name).sort().join(', ');
  const setTabStop = node => {
    tabStop.element.setAttribute('tabindex','-1');
    tabStop = node;
    node.element.setAttribute('tabindex','0');
  };

  function stopPulse() {
    if (pulseFrame) cancelAnimationFrame(pulseFrame);
    pulseFrame = 0;
    particles.replaceChildren();
  }

  // Paired particles move equally in both directions on an undirected edge.
  // A gesture starts one short-lived animation; no frame loop runs at rest.
  function pulse(node) {
    stopPulse();
    if (!node || reduceMotion.matches || document.hidden || !inView) return;
    const dots = [];
    for (const edge of node.edges.slice(0,6)) {
      for (const sign of [-1,1]) {
        const dot = document.createElementNS(svg.namespaceURI,'circle');
        dot.setAttribute('class',edge.line.classList.item(0));
        dot.setAttribute('r','2.35');
        dot.setAttribute('cx',String((edge.a.x+edge.b.x)/2));
        dot.setAttribute('cy',String((edge.a.y+edge.b.y)/2));
        particles.append(dot);
        dots.push({dot, edge, sign});
      }
    }
    const began = performance.now();
    function draw(now) {
      const progress = Math.min(1,(now-began)/620);
      if (progress >= 1 || !inView || document.hidden || reduceMotion.matches) {
        stopPulse();
        return;
      }
      const spread = .04 + .39 * progress;
      particles.style.opacity = String(Math.sin(Math.PI*progress));
      for (const {dot,edge,sign} of dots) {
        const t = .5 + sign * spread;
        dot.setAttribute('cx',String(edge.a.x+(edge.b.x-edge.a.x)*t));
        dot.setAttribute('cy',String(edge.a.y+(edge.b.y-edge.a.y)*t));
      }
      pulseFrame = requestAnimationFrame(draw);
    }
    particles.style.opacity = '0';
    pulseFrame = requestAnimationFrame(draw);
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
      name.textContent = 'Explore a gene';
      detail.textContent = 'Select a node or drag it to rearrange.';
    }
    reset.disabled = !selected && !ordered.some(n => n.x !== n.startX || n.y !== n.startY);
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

  function position(node,x,y) {
    node.x = x;
    node.y = y;
    node.element.setAttribute('transform',`translate(${x} ${y})`);
    placeLabel(node);
    for (const {line,a} of node.edges) {
      const side = a === node ? '1' : '2';
      line.setAttribute('x'+side,String(x));
      line.setAttribute('y'+side,String(y));
    }
    for (const {polygon,members} of node.faces) {
      polygon.setAttribute('points',members.map(p => `${p.x},${p.y}`).join(' '));
    }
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
    position(node,clamp(x,15,bounds.width-15),clamp(y,15,bounds.height-15));
    reset.disabled = false;
  }

  // Invert the full SVG viewport transform so drag works across breakpoints,
  // scrolling and browser zoom, including the SVG's letterboxed margins.
  function pointerLocation(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  }

  function applyDrag() {
    dragFrame = 0;
    if (!drag || !drag.moved) return;
    nudge(drag.node,drag.nextX,drag.nextY);
  }

  function finishDrag(cancelled) {
    if (!drag) return;
    const {node, pointerId, moved, originX, originY} = drag;
    if (dragFrame) cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    if (!cancelled) applyDrag();
    else if (moved) position(node,originX,originY);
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

  for (const [index,node] of ordered.entries()) {
    const el = node.element;
    el.setAttribute('role','button');
    el.setAttribute('aria-label',`Simulated gene ${node.name}, ${node.neighbors.length} neighbors`);
    el.setAttribute('aria-pressed','false');
    el.setAttribute('tabindex',index === 0 ? '0' : '-1');
    el.addEventListener('pointerenter', event => {
      if (!drag && event.pointerType === 'mouse') { preview = node; refresh(); }
    });
    el.addEventListener('pointerleave', () => {
      if (!drag && preview === node) { preview = null; refresh(); }
    });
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
        originX:node.x, originY:node.y,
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
      if (node.x !== node.startX || node.y !== node.startY) position(node,node.startX,node.startY);
    }
    select(null);
    setTabStop(ordered[0]);
    picker.focus({preventScroll:true});
    announcement.textContent = 'Network layout and selection reset.';
  });
  function pause() { finishDrag(true); stopPulse(); }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (!inView) pause();
    });
    observer.observe(root);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide',pause);
  reduceMotion.addEventListener('change',event => { if (event.matches) stopPulse(); });

  svg.setAttribute('role','group');
  svg.setAttribute('aria-describedby','nx-desc nx-keyboard');
  controls.hidden = false;
  root.setAttribute('data-nx-ready','');
  refresh();
})();
