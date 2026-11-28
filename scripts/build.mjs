import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {groups, release, revision} from './catalog.mjs';
import {esc, icon, head, header, nav, commonEnd, homepage} from './ui.mjs';

const require = createRequire(import.meta.url);
const {marked} = await import(pathToFileURL(require.resolve('marked')).href);
const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'dist');
const pages = groups.flatMap(group => group.pages.map(([id,title]) => ({id,title,group:group.title})));
const index = [];
const clean = html => html.replace(/<[^>]+>/g,' ').replace(/&(?:amp|quot|#39|lt|gt|nbsp);/g, x => ({'&amp;':'&','&quot;':'"','&#39;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '})[x]).replace(/\s+/g,' ').trim();
const slug = title => title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const codeLanguages = {bash:'Shell',sh:'Shell',python:'Python',text:'Text',json:'JSON',yaml:'YAML',console:'Terminal'};
const save = (name,body) => writeFile(path.join(out,name),body);
const htmlPage = (id,title,desc,body) => head(title,desc)+'<body>'+header(id)+body+commonEnd(id)+'</body></html>\n';

await mkdir(out,{recursive:true});
await Promise.all(['assets','examples'].map(dir => cp(path.join(root,dir),path.join(out,dir),{recursive:true})));
await save('.nojekyll','');
const heroDescription = 'Scientific software for trait-aware gene network modeling. Install DeepTAN, prepare inputs, train the model, predict phenotypes and analyze networks.';
await save('index.html',htmlPage('index','Trait-aware gene networks',heroDescription,homepage()));
index.push({page:'Overview',title:'DeepTAN documentation',url:'index.html',body:heroDescription});
for(const [i,page] of pages.entries()){
  if(page.id==='index') continue;
  const md = (await readFile(path.join(root,'content',page.id+'.md'),'utf8')).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
  let html = marked.parse(md,{gfm:true});
  const first = html.match(/^<h1>([\s\S]+?)<\/h1>\s*<p>([\s\S]+?)<\/p>\s*/);
  if(!first) throw Error('Expected an h1 and lead paragraph in '+page.id);
  html = html.slice(first[0].length);
  const title = clean(first[1]), description=clean(first[2]);
  const headings=[], seen=new Map();
  html=html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g,(_,level,fragment)=>{
    const name=clean(fragment), base=slug(name)||'section', n=seen.get(base)||0;
    seen.set(base,n+1);
    const id=n?base+'-'+n:base;
    headings.push({id,title:name,level});
    return `<h${level} id="${id}">${fragment}</h${level}>`;
  });
  index.push({page:page.title,title,url:page.id+'.html',body:description});
  const blocks=html.split(/<h[23] id="([^"]+)">[^]*?<\/h[23]>/);
  for(let j=1;j<blocks.length;j+=2){
    const h=headings.find(x=>x.id===blocks[j]);
    index.push({page:page.title,title:h.title,url:page.id+'.html#'+h.id,body:clean(blocks[j+1])});
  }
  html=html.replace(/<pre><code(?: class="language-([^"]*)")?>([\s\S]*?)<\/code><\/pre>/g,(_,language='text',code)=>`<div class="code-block"><div class="code-tools"><span>${esc(codeLanguages[language]||language)}</span><button class="copy-code" type="button" aria-label="Copy code">${icon('copy',14)}<span>Copy</span></button></div><pre><code>${code}</code></pre></div>`).replace(/<table>[\s\S]*?<\/table>/g,table=>`<div class="table-wrap" tabindex="0" role="region" aria-label="Scrollable table">${table}</div>`);
  const pagerLink=(other,word)=>other?`<a href="${other.id}.html"><span>${word}</span>${esc(other.title)}</a>`:'';
  const body=`<div class="doc-shell"><aside class="aside-nav"><nav aria-label="Documentation">${nav(page.id)}</nav></aside><main id="main" class="doc-body"><div class="breadcrumbs"><a href="index.html">Docs</a><span class="sep">/</span><span>${esc(page.group)}</span></div><h1>${esc(title)}</h1><p class="doc-lead">${first[2]}</p><div class="doc-meta">PyPI ${release} &nbsp;·&nbsp; Source ${revision.slice(0,7)}</div><article class="prose">${html}</article><nav class="page-pager" aria-label="Adjacent guides">${pagerLink(pages[i-1],'Previous')}${pagerLink(pages[i+1],'Next')}</nav></main><aside class="toc" aria-label="On this page"><p>On this page</p>${headings.filter(h=>h.level==='2').map(h=>`<a href="#${h.id}">${esc(h.title)}</a>`).join('')}</aside></div>`;
  await save(page.id+'.html',htmlPage(page.id,title,description,body));
}
await save('assets/search-index.js','window.DEEPTAN_SEARCH='+JSON.stringify(index).replaceAll('<','\\u003c')+';\n');
const siteHome = new URL(process.env.DEEPTAN_SITE_URL || 'https://tvtmzm.github.io/deeptan-docs/');
if (!['https:', 'http:'].includes(siteHome.protocol)) throw Error('DEEPTAN_SITE_URL must be an HTTP(S) URL.');
if (!siteHome.pathname.endsWith('/')) siteHome.pathname += '/';
await save('404.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page unavailable · DeepTAN Docs</title><main style="max-width:36em;margin:12vh auto;padding:1.5em;font:1.1em/1.6 system-ui;color:#173e34"><h1>Page unavailable</h1><p>This documentation page could not be found.</p><p><a style="color:#166653" href="${esc(siteHome.href)}">Open the DeepTAN documentation</a></p></main></html>`);
console.log(`Built ${pages.length} documentation pages and ${index.length} searchable entries.`);
