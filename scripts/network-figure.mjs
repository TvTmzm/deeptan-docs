// Positions and associations are invented specifically for this interactive figure.
const groups = [
  {
    tone: 'blue',
    points: [[38,145],[74,107],[85,167],[103,64],[116,127],[115,197],
      [149,153],[173,97],[193,177],[155,219],[207,125],[54,216]],
    pairs: [[1,2],[1,3],[2,4],[2,5],[3,5],[3,6],[3,12],[4,5],[4,8],
      [5,7],[5,8],[6,7],[6,10],[6,12],[7,8],[7,9],[7,10],[7,11],
      [3,7],[6,9],[8,11],[9,10],[9,11]]
  },
  {
    tone: 'sky',
    points: [[253,67],[278,36],[273,108],[307,69],[314,142],[344,90],
      [350,28],[388,49],[388,118],[430,76],[365,154]],
    pairs: [[13,14],[13,15],[13,16],[14,16],[14,19],[15,16],[15,17],
      [15,18],[16,18],[16,19],[17,18],[17,23],[18,20],[18,21],[18,23],
      [14,18],[18,22],[19,20],[20,22],[21,22],[21,23]]
  },
  {
    tone: 'violet',
    points: [[424,212],[451,166],[456,257],[484,207],[497,131],[529,179],
      [537,256],[561,211],[583,151],[612,231],[554,104]],
    pairs: [[24,25],[24,26],[24,27],[25,27],[25,28],[26,27],[26,30],
      [27,29],[27,30],[28,29],[28,34],[29,30],[29,31],[29,32],[29,34],
      [24,29],[27,31],[30,31],[31,32],[31,33],[32,33],[32,34]]
  },
  {
    tone: 'rose',
    points: [[231,240],[257,198],[272,272],[298,219],[319,255],[353,208],[369,259]],
    pairs: [[35,36],[35,37],[36,38],[37,38],[37,39],[38,39],[38,40],
      [39,40],[39,41],[40,41]]
  }
];
const satellites = [
  ['blue',30,116,1], ['blue',84,76,2], ['blue',140,177,7], ['blue',183,232,10],
  ['sky',237,39,13], ['sky',319,41,16], ['sky',323,108,18],
  ['violet',605,123,32], ['violet',498,231,27], ['violet',578,257,31],
  ['rose',235,270,35], ['rose',284,249,38]
];
const bridges = [[8,13],[9,36],[10,35],[11,15],[17,36],[17,38],[21,25],
  [22,28],[23,25],[23,40],[24,40],[26,41]];
const height = y => Math.round(1.22 * y + 17);
const nodes = groups.flatMap(({tone,points}) => points.map(([x,y]) => ({x,y:height(y),tone})));
const edges = [...groups.flatMap(group => group.pairs), ...bridges];
for (const [tone,x,y,linkedTo] of satellites) {
  nodes.push({x,y:height(y),tone});
  edges.push([linkedTo,nodes.length]);
}
const neighbors = nodes.map(() => new Set());
const gene = id => 'G' + String(id).padStart(2,'0');

for (const [a,b] of edges) {
  neighbors[a-1].add(b);
  neighbors[b-1].add(a);
}

// Shaded faces sit only between three mutually connected genes of one group.
function renderFaces() {
  const faces = [];
  for (const [a,b] of edges) {
    const first = nodes[a-1];
    const second = nodes[b-1];
    if (first.tone !== second.tone) continue;
    for (const c of neighbors[a-1]) {
      const third = nodes[c-1];
      if (c <= b || first.tone !== third.tone || !neighbors[b-1].has(c)) continue;
      const coords = [first,second,third].map(p => `${p.x},${p.y}`).join(' ');
      faces.push(`<polygon class="nx-${first.tone}" data-face="${a} ${b} ${c}" points="${coords}"/>`);
    }
  }
  return faces.join('');
}

function renderEdges() {
  return edges.map(([a,b]) => {
    const start = nodes[a-1];
    const end = nodes[b-1];
    const tone = start.tone === end.tone ? start.tone : 'bridge';
    return `<line class="nx-${tone}" data-edge="${a} ${b}" x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}"/>`;
  }).join('');
}

const labelOffsets = new Map([
  [4,[-5,-14,'end']], [20,[8,-12,'start']], [34,[10,-10,'start']], [37,[-8,17,'end']]
]);

function renderNode(node, index) {
  const id = index + 1;
  const name = gene(id);
  const degree = neighbors[index].size;
  const r = (1.8 + 1.38 * degree**.7).toFixed(1);
  const ring = degree >= 7
    ? `<circle class="nx-hub" r="${Number(r)+3.8}"/><circle class="nx-hub nx-hub-outer" r="${Number(r)+7.8}"/>`
    : '';
  const [dx,dy,anchor] = labelOffsets.get(id) || [10,-10,'start'];

  return `<g class="nx-node nx-${node.tone}" data-node="${id}" data-x="${node.x}" data-y="${node.y}" transform="translate(${node.x} ${node.y})">
    <title>${name}, ${degree} neighbors</title>
    <circle class="nx-hit" r="13.5"/>
    ${ring}<circle class="nx-dot" r="${r}"/><circle class="nx-focus-ring" r="${Number(r)+5.5}"/>
    <text class="nx-label" x="${dx}" y="${dy}" text-anchor="${anchor}" aria-hidden="true">${name}</text>
  </g>`;
}

export function renderNetworkFigure() {
  const options = nodes.map((_,i) => `<option value="${i+1}">${gene(i+1)}</option>`).join('');
  return `<figure class="gene-network" data-gene-network aria-labelledby="nx-title">
    <figcaption class="nx-visually-hidden" id="nx-title">Illustration of gene associations using simulated data</figcaption>
    <div class="nx-surface">
      <svg class="nx-map" viewBox="0 0 650 377" width="650" height="377" role="img" aria-labelledby="nx-svg-title nx-desc">
        <title id="nx-svg-title">Simulated undirected associations among genes</title>
        <desc id="nx-desc">Nodes represent simulated genes and colors identify four illustrative groups. An edge joins an associated pair. More connected genes have larger nodes.</desc>
        <g class="nx-guide" aria-hidden="true">
          <path class="nx-orbit" d="M7 281Q151 38 386 18T639 177M58 329q198 63 397-24t167-243"/>
          <path d="M11 297v-27m-12 13h24m564 47v-23m-11 12h22M522 52v-22m-11 11h22M208 132v-15m-7 7h14"/>
          <circle class="nx-marker" cx="208" cy="124" r="5"/><circle class="nx-marker" cx="522" cy="41" r="7"/>
        </g>
        <g class="nx-faces" aria-hidden="true">${renderFaces()}</g>
        <g class="nx-edges" aria-hidden="true">${renderEdges()}</g>
        <g class="nx-particles" aria-hidden="true"></g>
        <g class="nx-genes">${nodes.map(renderNode).join('')}</g>
      </svg>
    </div>
    <div class="nx-footer">
      <div class="nx-readout"><strong data-nx-name>Simulated gene associations</strong><span data-nx-detail>Larger nodes have more connections.</span></div>
      <div class="nx-controls" hidden>
        <label class="nx-picker"><span class="nx-visually-hidden">Inspect a simulated gene</span><select data-nx-select><option value="">Choose gene</option>${options}</select><svg width="11" height="8" viewBox="0 0 11 8" fill="none" aria-hidden="true"><path d="m1.5 2 4 4 4-4" stroke="currentColor" stroke-width="1.4"/></svg></label>
        <button class="nx-reset" data-nx-reset type="button" title="Reset network" aria-label="Reset network" disabled><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.3 8a6 6 0 1 1 0 4 M4 3.8v4.5h4.5" stroke-width="1.5"/></svg></button>
      </div>
      <span id="nx-keyboard" class="nx-visually-hidden">Use the arrow keys to move between genes. Shift and an arrow key move the focused gene. Press Enter to select it and Escape to clear the selection.</span>
      <span class="nx-visually-hidden" data-nx-announcement role="status" aria-live="polite"></span>
    </div>
  </figure>`;
}

// Smaller motifs repeat the homepage's visual syntax in reading spaces.
const ambientGroups = [
  {
    coordinates: [[26,89],[58,54],[103,68],[91,109],[143,38],[154,93]],
    links: 'M26 89 58 54 103 68 91 109 26 89m77-21 40-30 11 55-51-25'
  },
  {
    coordinates: [[128,64],[163,23],[217,48],[222,84],[182,111],[240,122]],
    links: 'M128 64 163 23 217 48 222 84 182 111 128 64m54 47 58 11-18-38m-94-20 89-16'
  },
  {
    coordinates: [[212,105],[245,54],[285,24],[317,60],[284,90],[315,113]],
    links: 'M212 105 245 54 285 24 317 60 284 90 212 105m72-15 31 23 2-53m-72-6 39 36'
  }
];

export function renderAmbientNetwork(location) {
  const layers = ambientGroups.map(({coordinates,links}) =>
    `<g data-nx-ambient-layer><path d="${links}"/>${coordinates.map(([x,y],index) =>
      `<circle cx="${x}" cy="${y}" r="${index === 2 ? 3.2 : 1.85}"/>${index === 2 ? `<circle class="ambient-ring" cx="${x}" cy="${y}" r="7"/>` : ''}`
    ).join('')}</g>`
  ).join('');
  return `<svg class="ambient-network ${location}-ambient" data-nx-ambient viewBox="0 0 336 138" width="336" height="138" aria-hidden="true" focusable="false">${layers}</svg>`;
}
