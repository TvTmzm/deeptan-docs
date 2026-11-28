import {groups, repository, docsRepository, release, revision, packageUrl, softwareDoi} from './catalog.mjs';
import {renderAmbientNetwork, renderNetworkFigure} from './network-figure.mjs';

export const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

const symbols = {
  search: '<circle cx="10" cy="10" r="6.6"/><path d="m15 15 5.5 5.5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="1.8"/><path d="M16 8V3H4v13h4"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  right: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  external: '<path d="M6 18 18 6M7 6h11v11"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  book: '<path d="M3 5c3.3-.9 6 .1 9 1.6C15 5 17.7 4.1 21 5v13c-3.7-.6-6.2.3-9 2-2.8-1.7-5.3-2.6-9-2zM12 7v12"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".65"/><circle cx="4" cy="12" r=".65"/><circle cx="4" cy="18" r=".65"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  terminal: '<path d="m4 7 5 5-5 5m8 0h7"/>',
  archive: '<path d="M4 8h16v12H4zM3 4.5h18v4H3zM9 12h6"/>',
};
export function icon(name,size=18) {
  return `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg>`;
}

export function head(title,description,id,canonical) {
  const documentationStyles = id === 'index' ? '' : '<link rel="stylesheet" href="assets/documentation.css">';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · DeepTAN Docs</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}"><meta name="theme-color" content="#f9faff"><link rel="icon" href="assets/favicon.svg" type="image/svg+xml"><link rel="preload" as="font" type="font/woff2" href="assets/stix-two-normal.woff2" crossorigin><link rel="stylesheet" href="assets/styles.css"><link rel="stylesheet" href="assets/network-explorer.css">${documentationStyles}<noscript><style>.header-actions,.copy-code{display:none}</style></noscript></head>`;
}

export function brand() {
  return `<a href="index.html" class="brand" aria-label="DeepTAN documentation home"><img src="assets/favicon.svg" width="34" height="34" alt=""><span>DeepTAN</span></a>`;
}

function siteSections(id) {
  const links = [
    ['Guides','workflow.html',!['index','case-studies','api-reference','cli-reference'].includes(id)],
    ['Applications','case-studies.html',id === 'case-studies'],
    ['Reference','api-reference.html', ['cli-reference','api-reference'].includes(id)]
  ];
  return links.map(([label,href,current])=>`<a href="${href}"${current ? ' class="current-section"' : ''}>${label}</a>`).join('');
}

export function header(id) {
  return `<a href="#main" class="skip-link">Skip to content</a>
<header class="site-header"><div class="header-inner">${brand()}<a href="index.html" class="docs-word">Documentation</a>
<nav class="toplinks" aria-label="Main navigation">${siteSections(id)}</nav>
<div class="header-actions"><button class="search-open" type="button" aria-label="Search documentation">${icon('search')}<span>Search docs</span><kbd>/</kbd></button>
<button class="motion-toggle" type="button" data-motion-toggle hidden aria-label="Pause decorative motion" aria-pressed="false" title="Pause motion"><svg class="motion-pause" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M7.5 5v10m5-10v10"/></svg><svg class="motion-play" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m7 5 8 5-8 5z"/></svg></button>
<button class="mobile-menu" type="button" aria-label="Open documentation menu" aria-expanded="false" aria-controls="mobile-drawer">${icon('menu',21)}</button></div></div></header><noscript><details class="offline-nav"><summary>Browse the documentation</summary><nav aria-label="Documentation pages">${nav(id)}</nav></details></noscript>`;
}

export function nav(id) {
  return groups.map(group=>`<section class="nav-group"><h2>${esc(group.title)}</h2>${group.pages.map(([key,title])=>`<a href="${key}.html"${id === key ? ' aria-current="page"' : ''}>${esc(title)}</a>`).join('')}</section>`).join('');
}

const resources = [
  {name:'GitHub', detail:'Source code', href:repository, symbol:'<img src="assets/github-mark.svg" alt="" width="26" height="26">'},
  {name:'PyPI', detail:'Python package', href:packageUrl, symbol:'<img src="assets/pypi-mark.png" alt="" width="28" height="28">'},
  {name:'Zenodo', detail:'Software DOI', href:'https://doi.org/'+softwareDoi, symbol:'<span class="doi-symbol" aria-hidden="true">doi</span>'}
];

function resourceLinks(compact=false) {
  return resources.map(({name,detail,href,symbol})=>`<a class="resource-link" href="${href}" aria-label="${name} · ${detail}"><span class="resource-mark">${symbol}</span><span class="resource-label"><b>${name}</b>${compact ? '' : `<small>${detail}</small>`}</span>${icon('external',16)}</a>`).join('');
}

export function figureViewer() {
  return `<dialog id="figure-dialog" aria-labelledby="viewer-title"><div class="viewer-head"><strong id="viewer-title">DeepTAN architecture</strong><div><button type="button" class="figure-zoom" aria-pressed="false">Actual size</button><button type="button" data-dismiss="figure-dialog" aria-label="Close figure">${icon('close')}</button></div></div><div class="viewer-image" tabindex="0" role="region" aria-label="Framework image"></div><div class="viewer-foot"><a href="assets/framework.png">Original PNG ${icon('external',14)}</a></div></dialog>`;
}

export function commonEnd(id) {
  const hasViewer=id==='index' || id==='workflow';
  return `<footer class="site-footer">${renderAmbientNetwork('footer')}<div class="footer-inner"><div>${brand()}<span class="footer-edition">Documentation · v${release}</span></div><nav class="footer-resources" aria-label="Software resources">${resourceLinks(true)}</nav><a class="issue-link" href="${docsRepository}/issues">Documentation issues ${icon('external',14)}</a></div></footer>
<dialog id="search-dialog" aria-label="Search documentation"><div class="search-input-row">${icon('search',20)}<input type="search" id="doc-search" aria-label="Search pages, commands and parameters" placeholder="Search pages, commands and parameters" autocomplete="off"><button type="button" data-dismiss="search-dialog" aria-label="Close search">${icon('close')}</button></div><div class="search-body"><p id="search-status" role="status"></p><div id="search-results"></div></div></dialog>
<dialog id="mobile-drawer" aria-label="Documentation menu"><div class="drawer-header"><strong>Documentation</strong><button type="button" data-dismiss="mobile-drawer" aria-label="Close menu">${icon('close')}</button></div><nav aria-label="All documentation pages">${nav(id)}</nav></dialog>
${hasViewer ? figureViewer() : ''}<script defer src="assets/site.js"></script><script defer src="assets/network-explorer.js"></script>`;
}

const method = [
  ['Guidance graph','Use variation across training samples and pairwise dependence to select features and define candidate edges.','guidance-graph'],
  ['Graph representation','Combine feature identities with measured values. Graph attention and multi-scale pooling produce a sample embedding.','training'],
  ['Prediction and inference','Reconstruct molecular profiles and predict phenotypes. Compare learned gene representations to infer context-specific associations.','prediction']
];

function frameworkSection() {
  return `<section class="framework-section shell" aria-labelledby="framework-heading" id="framework">
<div class="method-copy"><h2 id="framework-heading">Inside <em>DeepTAN</em></h2><p class="section-intro">From an omics matrix to a trait-associated network.</p>
<ul class="method-list">${method.map(([title,desc,link])=>`<li><a href="${link}.html">${title} ${icon('right',16)}</a><p>${desc}</p></li>`).join('')}</ul>
<a class="text-action" href="workflow.html">Read the workflow ${icon('right')}</a></div>
<figure class="framework-plate"><div class="plate-bar"><span>Algorithm architecture</span><a class="expand-figure" href="assets/framework.png" data-view-figure aria-label="Enlarge the DeepTAN framework">${icon('expand',15)} Enlarge</a></div>
<a class="framework-art" href="assets/framework.png" data-view-figure aria-label="View the full DeepTAN framework"><img src="assets/framework-preview.webp" width="720" height="505" loading="lazy" decoding="async" alt="DeepTAN framework showing guidance-graph construction, feature embedding, adaptive graph pooling and the multitask prediction and network outputs."></a>
<figcaption>Authors’ framework diagram <span aria-hidden="true">·</span> <a href="${repository}/blob/${revision}/assets/deeptan_framework.png">Source figure ${icon('external',13)}</a></figcaption></figure></section>`;
}

function guideShelf() {
  const sections = [
    ['Prepare data',[['Input formats','input-formats'],['Guidance graph','guidance-graph'],['LitData preparation','litdata']]],
    ['Train and adapt',[['Model training','training'],['Context-specific fine-tuning','finetuning'],['Prediction and embeddings','prediction']]],
    ['Explore results',[['Gene network inference','networks'],['Biological case studies','case-studies'],['API and outputs','api-reference']]]
  ];
  return `<section class="guide-shelf shell" id="guides" aria-labelledby="guide-heading">${renderAmbientNetwork('shelf')}<div class="section-head"><h2 id="guide-heading">User guides</h2><a class="text-action" href="troubleshooting.html">Troubleshooting ${icon('right',17)}</a></div>
<div class="shelf-columns">${sections.map(([title,links],i)=>`<div class="shelf-group tone-${i}"><h3>${title}</h3><ul>${links.map(([label,href])=>`<li><a href="${href}.html">${label} ${icon('right',16)}</a></li>`).join('')}</ul></div>`).join('')}</div></section>`;
}

export function homepage() {
  return `<main id="main"><section class="hero" aria-labelledby="hero-heading"><div class="hero-inner shell"><div class="hero-copy">
<a class="release-line" href="${packageUrl}${release}/" aria-label="DeepTAN release ${release} on PyPI">DeepTAN v${release}</a>
<h1 id="hero-heading">Trait-associated<br><em>gene networks</em></h1>
<p>DeepTAN learns from multi-omics data to reconstruct molecular profiles, predict phenotypes and infer context-specific gene associations.</p>
<div class="hero-actions"><a class="button primary" href="quickstart.html">Quick start ${icon('right')}</a><a class="button secondary" href="installation.html">Installation</a></div></div>
<div class="hero-network">${renderNetworkFigure()}</div></div></section>
<div class="resource-strip" id="resources"><nav class="resource-inner shell" aria-label="Research resources"><span class="resource-heading">Research resources</span>${resourceLinks()}</nav></div>
${frameworkSection()}${guideShelf()}</main>`;
}
