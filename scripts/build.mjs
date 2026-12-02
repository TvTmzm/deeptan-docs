import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {groups, packageUrl, release, repository, revision} from './catalog.mjs';
import {citationMarkdown, publication, publicationBibtex} from './publication.mjs';
import {esc, icon, head, header, nav, commonEnd, homepage} from './ui.mjs';

const require = createRequire(import.meta.url);
const {marked} = await import(pathToFileURL(require.resolve('marked')).href);
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'dist');
const pages = groups.flatMap(group => group.pages.map(([id,title]) => ({id,title,group:group.title})));
const searchIndex = [];
const siteHome = new URL(process.env.DEEPTAN_SITE_URL || 'https://tvtmzm.github.io/deeptan-docs/');
if (!['https:', 'http:'].includes(siteHome.protocol)) throw Error('DEEPTAN_SITE_URL must be an HTTP(S) URL.');
if (!siteHome.pathname.endsWith('/')) siteHome.pathname += '/';
const clean = html => html.replace(/<[^>]+>/g,' ').replace(/&(?:amp|quot|#39|lt|gt|nbsp);/g, x => ({'&amp;':'&','&quot;':'"','&#39;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '})[x]).replace(/\s+/g,' ').trim();
const slug = title => title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const languages = {bash:'Shell',sh:'Shell',python:'Python',text:'Text',json:'JSON',yaml:'YAML',console:'Terminal',bibtex:'BibTeX'};
const save = (name,body) => writeFile(path.join(out,name),body);

function pageHtml(id,title,description,body) {
  const canonical = new URL(id === 'index' ? './' : id + '.html',siteHome);
  return head(title,description,id,canonical.href) + `<body class="${id==='index'?'home-page':'article-page'}">` +
    '<canvas class="ambient-field" data-ambient-field width="1" height="1" aria-hidden="true"></canvas>' +
    header(id) + body + commonEnd(id) + '</body></html>\n';
}

function pagerLink(other,label) {
  if (!other) return '';
  return `<a href="${other.id}.html"><span>${label}</span>${esc(other.title)} ${icon('right',16)}</a>`;
}

function article(id, title, lead, content, headings, position, group) {
  const links = headings.filter(h=>h.level==='2').map(h=>`<a href="#${h.id}">${esc(h.title)}</a>`).join('');
  return `<div class="doc-shell">
<aside class="aside-nav"><nav aria-label="Documentation chapters">${nav(id)}</nav></aside>
<main id="main" class="doc-body"><header class="doc-intro"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="index.html">Docs</a><span aria-hidden="true">/</span><span>${esc(group)}</span></nav>
<h1>${esc(title)}</h1><p class="doc-lead">${lead}</p><div class="doc-meta"><a href="${packageUrl}${release}/">Package v${release}</a><span aria-hidden="true">·</span><a href="${repository}/tree/${revision}">Source ${revision.slice(0,7)}</a></div></header>
${links ? `<details class="mobile-toc"><summary>${icon('list',16)} On this page ${icon('chevron',15)}</summary><nav aria-label="Jump to section">${links}</nav></details>`:''}
<article class="prose">${content}</article><nav class="page-pager" aria-label="Adjacent guides">${pagerLink(pages[position-1],'Previous guide')}${pagerLink(pages[position+1],'Next guide')}</nav></main>
<aside class="toc" aria-label="On this page"><p>On this page</p>${links}</aside></div>`;
}

await mkdir(out,{recursive:true});
// Copy the public figures, fonts and reproducible examples by name.
const publicFiles = {
  assets: [
    'styles.css','documentation.css','site.js','network-explorer.css','network-explorer.js','ambient-field.js',
    'field-lines.svg','favicon.svg','framework.png','framework-preview.webp','seedling-network.svg',
    'github-mark.svg','pypi-mark.png','inter-latin.woff2','stix-two-normal.woff2','stix-two-italic.woff2',
    'DeepTAN-LICENSE.txt','Inter-OFL.txt','STIX-OFL.txt','Octicons-LICENSE.txt','Warehouse-LICENSE.txt'
  ],
  examples: ['deeptan-demo-inputs.zip','make_demo_inputs.py','seedling_graph.py']
};
for (const [dir, names] of Object.entries(publicFiles)) {
  await mkdir(path.join(out,dir),{recursive:true});
  await Promise.all(names.map(name=>copyFile(path.join(root,dir,name), path.join(out,dir,name))));
}
const documents = new Map();
await save('.nojekyll','');
await save('deeptan.bib',publicationBibtex);
const heroDescription = 'DeepTAN documentation. Prepare omics data, learn trait-associated gene networks, predict phenotypes and explore gene associations.';
documents.set('index.html',pageHtml('index','Trait-associated gene networks',heroDescription,homepage()));
searchIndex.push({page:'Overview',title:'DeepTAN documentation',url:'index.html',body:heroDescription});
searchIndex.push({page:'Overview',title:'Research resources',url:'index.html#resources',body:'GitHub source code, PyPI Python package, Zenodo software DOI and the '+publication.journal+' paper.'});
searchIndex.push({page:'Overview',title:'DeepTAN architecture',url:'index.html#framework',body:'Original framework diagram, guidance graphs, graph representation, reconstruction and inference.'});
for (const [position,page] of pages.entries()) {
  if (page.id==='index') continue;
  const source = page.id==='citation' ? citationMarkdown : await readFile(path.join(root,'content',page.id+'.md'),'utf8');
  const md = source.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  let html = marked.parse(md,{gfm:true});
  const first = html.match(/^<h1>([\s\S]+?)<\/h1>\s*<p>([\s\S]+?)<\/p>\s*/);
  if (!first) throw Error('Expected an h1 and lead paragraph in '+page.id);
  html = html.slice(first[0].length);
  const title=clean(first[1]), description=clean(first[2]);
  const headings=[], seen=new Map();
  html=html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g,(_,level,fragment)=>{
    const name=clean(fragment), base=slug(name)||'section', n=seen.get(base)||0;
    seen.set(base,n+1);
    const id=n?base+'-'+n:base;
    headings.push({id,title:name,level});
    return `<h${level} id="${id}">${fragment}</h${level}>`;
  });
  searchIndex.push({page:page.title,title,url:page.id+'.html',body:description});
  const blocks=html.split(/<h[23] id="([^"]+)">[^]*?<\/h[23]>/);
  for(let j=1;j<blocks.length;j+=2){
    const h=headings.find(x=>x.id===blocks[j]);
    searchIndex.push({page:page.title,title:h.title,url:page.id+'.html#'+h.id,body:clean(blocks[j+1])});
  }
  html=html.replace(/<pre><code(?: class="language-([^"]*)")?>([\s\S]*?)<\/code><\/pre>/g,
    (_,language='text',code)=>`<div class="code-block"><div class="code-tools"><span>${esc(languages[language]||language)}</span><button class="copy-code" type="button" aria-label="Copy code">${icon('copy',14)}<span aria-live="polite">Copy</span></button></div><pre><code>${code}</code></pre></div>`
  ).replace(/<table>[\s\S]*?<\/table>/g,table=>`<div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table">${table}</div>`);
  const body=article(page.id,title,first[2],html,headings,position,page.group);
  documents.set(page.id+'.html',pageHtml(page.id,title,description,body));
}
await save('assets/search-index.js','window.DEEPTAN_SEARCH='+JSON.stringify(searchIndex).replaceAll('<','\\u003c')+';\n');
documents.set('404.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page unavailable · DeepTAN Docs</title><link rel="stylesheet" href="${esc(new URL('assets/styles.css',siteHome).href)}"></head><body><main class="error-page"><h1>Page unavailable</h1><p>This documentation page could not be found.</p><a class="button primary" href="${esc(siteHome.href)}">Open the DeepTAN documentation ${icon('right')}</a></main></body></html>`);
// Version the shell and lazy index together so returning readers receive a matching set.
const hash = createHash('sha256').update(JSON.stringify(searchIndex));
for (const name of ['styles.css','documentation.css','site.js','network-explorer.css','network-explorer.js','ambient-field.js']) {
  hash.update((await readFile(path.join(root,'assets',name),'utf8')).replace(/\r\n/g,'\n'));
}
const version = hash.digest('hex').slice(0,12);
await Promise.all([...documents].map(([filename,html])=>save(filename,
  html.replace(/(assets\/(?:(?:styles|documentation)\.css|(?:site|ambient-field)\.js|network-explorer\.(?:css|js)))(?=")/g, path=>path+'?v='+version)
)));
console.log(`Built ${pages.length} documentation pages and ${searchIndex.length} searchable entries.`);
