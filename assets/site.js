(() => {
  const search = document.getElementById('search-dialog');
  const drawer = document.getElementById('mobile-drawer');
  const field = document.getElementById('doc-search');
  const results = document.getElementById('search-results');
  const status = document.getElementById('search-status');
  const menu = document.querySelector('.mobile-menu');
  const defaults = ['quickstart.html','installation.html','input-formats.html','prediction.html','api-reference.html'];
  const pageEntries = [...drawer.querySelectorAll('nav a')].map(a => ({
    page:a.textContent, title:a.textContent, url:a.getAttribute('href'), body:''
  }));
  const indexUrl = new URL('search-index.js',document.currentScript.src);
  indexUrl.search = new URL(document.currentScript.src).search;
  const normalize = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
  const prepare = entries => entries.map(e => ({...e, name:normalize(e.title), group:normalize(e.page), content:normalize(e.body)}));
  let catalog = prepare(pageEntries);
  let searchLoad;

  function loadIndex() {
    if (searchLoad) return;
    const script = document.createElement('script');
    searchLoad = script;
    script.src = indexUrl.href;
    script.onload = () => {
      if (Array.isArray(window.DEEPTAN_SEARCH)) catalog = prepare(window.DEEPTAN_SEARCH);
      if (search.open) renderSearch();
    };
    script.onerror = () => {
      searchLoad = undefined;
      script.remove();
      if (search.open) renderSearch('Showing page titles. The full text index could not be loaded.');
    };
    document.head.append(script);
  }

  function findEntries(query) {
    if (!query) return defaults.map(url => catalog.find(e => e.url === url)).filter(Boolean);
    const terms = query.split(/\s+/).filter(Boolean);
    const matches = [];
    for (const e of catalog) {
      let score = e.name === query ? 24 : 0;
      let complete = true;
      for (const term of terms) {
        if (e.name.includes(term)) score += 12;
        else if (e.group.includes(term)) score += 7;
        else if (e.content.includes(term)) score += 3;
        else { complete=false; break; }
      }
      if (complete) matches.push({entry:e,score:score+(e.url.includes('#')?0:1)});
    }
    return matches.sort((a,b) => b.score-a.score).slice(0,12).map(m => m.entry);
  }

  function renderSearch(message) {
    const query=normalize(field.value.trim());
    const matches=findEntries(query);
    status.textContent = typeof message === 'string' ? message : !query ? 'Common destinations' :
      matches.length ? 'Search results' : 'No matches. Try a command, parameter or page title.';
    results.replaceChildren(...matches.map(e => {
      const link=document.createElement('a'), title=document.createElement('strong');
      link.href=e.url; link.className='search-hit'; title.textContent=e.title; link.append(title);
      if(e.body){
        const snippet=document.createElement('span');
        const hit=query ? e.content.indexOf(query.split(/\s+/)[0]) : -1;
        const start=hit>64 ? Math.max(0,e.body.lastIndexOf(' ',hit-28)) : 0;
        const excerpt=e.body.slice(start,start+110).trim();
        snippet.textContent=(e.url.includes('#')?e.page+' · ':'')+(start?'…':'')+excerpt+(e.body.length>start+110?'…':'');
        link.append(snippet);
      }
      return link;
    }));
  }

  function openSearch() {
    if(drawer.open) drawer.close();
    if(!search.open) search.showModal();
    field.value=''; renderSearch(); field.focus(); loadIndex();
  }
  document.querySelector('.search-open').addEventListener('click',openSearch);
  field.addEventListener('input',()=>renderSearch());
  search.addEventListener('keydown',event=>{
    const links=[...results.querySelectorAll('a')];
    const pos=links.indexOf(document.activeElement);
    if(event.key==='ArrowDown'&&links.length){event.preventDefault(); links[(pos+1)%links.length].focus();}
    if(event.key==='ArrowUp'&&pos>=0){event.preventDefault(); (pos?links[pos-1]:field).focus();}
    if(event.key==='Enter'&&document.activeElement===field&&links.length){event.preventDefault(); links[0].click();}
  });
  document.addEventListener('keydown',event=>{
    const typing=event.target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName);
    if(document.querySelector('dialog[open]:not(#search-dialog)')) return;
    if(((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k')||(event.key==='/'&&!typing&&!event.altKey&&!event.ctrlKey&&!event.metaKey)){
      event.preventDefault(); openSearch();
    }
  });
  results.addEventListener('click',e=>{if(e.target.closest('a')) search.close();});
  menu.addEventListener('click',()=>{drawer.showModal();menu.setAttribute('aria-expanded','true');});
  drawer.addEventListener('close',()=>menu.setAttribute('aria-expanded','false'));
  matchMedia('(min-width: 901px)').addEventListener('change',e=>{if(e.matches&&drawer.open) drawer.close();});
  document.querySelector('.mobile-toc nav')?.addEventListener('click',e=>{
    if(e.target.closest('a')) e.currentTarget.closest('details').open=false;
  });
  document.querySelectorAll('[data-dismiss]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.dismiss).close()));
  document.querySelectorAll('dialog').forEach(modal=>modal.addEventListener('click',event=>{
    if(event.target!==modal) return;
    const r=modal.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) modal.close();
  }));

  for(const b of document.querySelectorAll('.copy-code')) b.addEventListener('click',async()=>{
    const code=b.closest('.code-block').querySelector('pre').textContent.replace(/\n$/,'');
    let copied=false;
    try {await navigator.clipboard.writeText(code);copied=true;} catch {
      const t=document.createElement('textarea');
      t.value=code;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();
      try {copied=document.execCommand('copy');} catch {copied=false;} finally {t.remove();b.focus();}
    }
    const label=b.querySelector('span');
    label.textContent=copied?'Copied':'Select and copy';
    setTimeout(()=>{label.textContent='Copy';},1500);
  });

  const viewer=document.getElementById('figure-dialog');
  if(viewer) {
    const container=viewer.querySelector('.viewer-image'), zoom=viewer.querySelector('.figure-zoom');
    function setZoom(on){
      container.classList.toggle('actual-size',on);
      zoom.setAttribute('aria-pressed',String(on));
      zoom.textContent=on?'Fit to window':'Actual size';
      if(!on){container.scrollTop=0;container.scrollLeft=0;}
    }
    document.querySelectorAll('[data-view-figure],.architecture-figure a[href="assets/framework.png"]').forEach(opener=>{
      opener.addEventListener('click',e=>{
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0) return;
        e.preventDefault();
        if(!container.firstElementChild) {
          const img=new Image(1180,828);
          img.alt='Full authors’ diagram of the DeepTAN guidance graph, encoder, pooling, prediction and network inference.';
          img.src=opener.href;container.append(img);
        }
        setZoom(false);viewer.showModal();
      });
    });
    zoom.addEventListener('click',()=>setZoom(zoom.getAttribute('aria-pressed')!=='true'));
  }

  const visibleToc=matchMedia('(min-width: 1151px)');
  const toc=[...document.querySelectorAll('.toc a')].map(link=>({link,heading:document.getElementById(link.hash.slice(1))})).filter(item=>item.heading);
  if(toc.length){
    let frame=0,last;
    function update(){
      frame=0;
      if(!visibleToc.matches) return;
      let active=toc[0];
      for(const item of toc){if(item.heading.getBoundingClientRect().top>140)break;active=item;}
      if(last===active) return;
      last?.link.removeAttribute('aria-current');
      active.link.setAttribute('aria-current','location');last=active;
    }
    addEventListener('scroll',()=>{if(visibleToc.matches&&!frame) frame=requestAnimationFrame(update);},{passive:true});
    visibleToc.addEventListener('change',update);
    update();
  }
})();
