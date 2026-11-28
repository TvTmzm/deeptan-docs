import {groups, repository, release} from './catalog.mjs';
export const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const paths = {
 book:'M3 4.5c3.5-.9 6-.4 9 1.4 3-1.8 5.5-2.3 9-1.4v14c-3.8-.7-6.1-.3-9 1.5-2.9-1.8-5.2-2.2-9-1.5z M12 6v14',
 search:'M20.5 20.5l-4.8-4.8 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 copy:'M9 8h11v13H9z M16 8V3H4v13h5',
 close:'M5 5l14 14 M19 5L5 19', menu:'M3 6h18 M3 12h18 M3 18h18',
 terminal:'M3 4h18v16H3z M6 9l3 3-3 3 M12 15h5',
 database:'M3 6c0-4.3 18-4.3 18 0s-18 4.3-18 0z M3 6v6c0 4.3 18 4.3 18 0V6 M3 12v6c0 4.3 18 4.3 18 0v-6',
 layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 network:'M5 12l6-7m2 0 6 9M7 13l9 2M10 19l2-11 M4 13a2.2 2.2 0 1 0 .01 0 M11 3a2.2 2.2 0 1 0 .01 0 M18 13a2.2 2.2 0 1 0 .01 0 M9 18a2 2 0 1 0 .01 0',
 braces:'M9 3H7c-3 0 0 7-4 9 4 2 1 9 4 9h2 M15 3h2c3 0 0 7 4 9-4 2-1 9-4 9h-2',
 leaf:'M19 3C11 3 3 5 3 13c0 4 3 7 7 7 7 0 10-8 9-17z M5 19l10-11',
 sliders:'M3 6h11m4 0h3M3 12h3m5 0h10M3 18h9m5 0h4 M15 4v4M8 10v4m6 2v4',
 compass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z',
 branch:'M5 5v12c0 3 2 3 4 3h2 M5 11h5c5 0 8-1 8-5 M5 2a2 2 0 1 0 .01 0 M18 2a2 2 0 1 0 .01 0',
 check:'M4 12l5 5L20 6',
};
export function icon(key,size=20){
 return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
}
export function brand(){
 return `<a class="brand" href="index.html" aria-label="DeepTAN documentation home"><svg aria-hidden="true" viewBox="0 0 34 34" width="35" height="35"><rect width="34" height="34" rx="9" fill="#164f48"/><g fill="none" stroke="#bde3c6" stroke-width="1.5"><path d="M8 21l6-12 11 5-3 10-14-3 17-7"/></g><g fill="#d8edbe"><circle cx="8" cy="21" r="2.7"/><circle cx="14" cy="9" r="2.9"/><circle cx="25" cy="14" r="2.8"/><circle cx="22" cy="24" r="2.4"/></g></svg><b>DeepTAN</b><span class="brand-divider"></span><span class="brand-docs">Docs</span></a>`;
}
export function header(id){
 return `<a class="skip-link" href="#main">Skip to content</a><header class="site-header"><div class="header-inner">${brand()}<nav class="toplinks" aria-label="Shortcuts"><a href="index.html" ${id==='index'?'aria-current="page"':''}>Overview</a><a href="workflow.html">User guides</a><a href="case-studies.html">Case studies</a><a href="api-reference.html">Reference</a></nav><div class="header-actions"><button class="search-open" type="button" aria-label="Search documentation">${icon('search',17)}<span>Search docs</span><kbd>/</kbd></button><a class="source-nav" href="${repository}" aria-label="DeepTAN on GitHub"><svg width="21" height="21" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 .2a7.9 7.9 0 0 0-2.5 15.4c.4.07.54-.17.54-.38v-1.47c-2.2.48-2.67-.94-2.67-.94-.36-.92-.88-1.16-.88-1.16-.72-.49.05-.48.05-.48.8.05 1.21.81 1.21.81.7 1.2 1.84.86 2.29.65.07-.51.28-.86.5-1.05-1.76-.2-3.61-.88-3.61-3.91 0-.86.31-1.56.82-2.11-.08-.2-.36-1 .08-2.09 0 0 .67-.21 2.17.81A7.5 7.5 0 0 1 8 4.03c.67 0 1.34.09 1.98.26 1.51-1.02 2.17-.81 2.17-.81.44 1.09.16 1.89.08 2.09.51.55.82 1.25.82 2.11 0 3.04-1.85 3.71-3.62 3.91.29.24.54.73.54 1.47v2.16c0 .21.14.46.54.38A7.9 7.9 0 0 0 8 .2Z"/></svg></a><button class="mobile-menu" type="button" aria-label="Open documentation menu" aria-expanded="false" aria-controls="mobile-drawer">${icon('menu')}</button></div></div></header>`;
}
export function nav(id){return groups.map(g=>`<div class="nav-group"><p>${g.title}</p>${g.pages.map(([key,title])=>`<a href="${key}.html" ${id===key?'aria-current="page"':''}>${esc(title)}</a>`).join('')}</div>`).join('');}
export function commonEnd(id){
 return `<footer class="footer"><div><strong>DeepTAN</strong><span>Scientific software documentation</span></div><nav aria-label="Project links"><a href="https://pypi.org/project/deeptan-network/">PyPI</a><a href="${repository}">Source code</a><a href="${repository}/issues">Report an issue</a></nav></footer>
<dialog id="search-dialog" aria-label="Search documentation"><div class="search-input-row">${icon('search')}<input type="search" id="doc-search" aria-label="Search pages, commands and parameters" placeholder="Search pages, commands and parameters" autocomplete="off"><button type="button" data-dismiss="search-dialog" aria-label="Close search">${icon('close',18)}</button></div><div class="search-body"><p id="search-status" aria-live="polite"></p><div id="search-results"></div></div></dialog>
<dialog id="mobile-drawer" aria-label="Documentation menu"><div class="drawer-header"><strong>Documentation</strong><button type="button" data-dismiss="mobile-drawer" aria-label="Close menu">${icon('close',18)}</button></div><nav aria-label="All documentation pages">${nav(id)}</nav></dialog>
<script src="assets/search-index.js" defer></script><script src="assets/site.js" defer></script>`;
}
export function head(title,description){
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · DeepTAN Docs</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#154a43"><link rel="icon" href="assets/favicon.svg" type="image/svg+xml"><link rel="preload" as="font" href="assets/inter-latin.woff2" type="font/woff2" crossorigin><link rel="stylesheet" href="assets/styles.css"></head>`;
}
export function homepage(){
 const cards=[['database','Prepare your data','Set up expression matrices, sample IDs, labels and train-only guidance graphs.','input-formats','sage'],['layers','Train a model','Fit a baseline or adapt a checkpoint to a tissue, cell population or quantitative trait.','training','clay'],['network','Infer gene networks','Extract gene associations and investigate functional modules and candidate hubs.','networks','lilac']];
 const steps=[['Input formats','input-formats'],['Guidance graph','guidance-graph'],['LitData','litdata'],['Training','training'],['Prediction','prediction'],['Networks','networks']];
 return `<main class="home shell" id="main"><section class="hero" aria-labelledby="hero-heading"><div class="hero-copy"><div class="release-chip"><span class="package-mark">${icon('layers',14)}</span> Python package <span class="chip-version">v${release}</span></div><h1 id="hero-heading">Trait-aware<br>gene networks</h1><p>Learn to use DeepTAN to model molecular profiles, predict phenotypes and infer context-specific gene associations.</p><div class="hero-actions"><a class="button primary" href="quickstart.html">${icon('terminal',18)} Quick start</a><a class="button secondary" href="installation.html">Installation</a></div></div><figure class="hero-figure"><img src="assets/seedling-network.svg" width="550" height="308" alt="Gene co-detection graph derived from Arabidopsis seedling nuclei. Four colours indicate the populations used to select genes."><figcaption><a href="case-studies.html#seedling-co-detection-graph">Seedling co-detection graph</a><span>9,013 nuclei <i>·</i> 48 genes</span></figcaption></figure></section>
<section class="guide-section" id="guides"><div class="section-heading"><h2>Explore the guides</h2><a href="workflow.html">Workflow overview</a></div><div class="guide-cards">${cards.map(([ic,t,desc,url,theme])=>`<a class="guide-card ${theme}" href="${url}.html"><span class="card-icon">${icon(ic,23)}</span><h3>${t}</h3><p>${desc}</p></a>`).join('')}</div></section>
<div class="home-lower"><section class="workflow-panel"><div class="small-header">${icon('branch',21)}<h2>The software workflow</h2></div><ol class="step-links">${steps.map(([t,key])=>`<li><a href="${key}.html">${t}</a></li>`).join('')}</ol></section><section class="reference-panel"><div class="small-header">${icon('braces',21)}<h2>Developer reference</h2></div><a href="cli-reference.html">Command-line interface <span>Commands &amp; flags</span></a><a href="api-reference.html">Python API <span>Imports &amp; outputs</span></a></section></div>
<section class="resource-band"><h2>Working with your own data?</h2><p>Compare your inputs with the Arabidopsis tissue, cell-population and flowering-time cases.</p><a class="button plain" href="case-studies.html">Browse case studies</a></section></main>`;
}

