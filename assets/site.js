(() => {
  const search = document.querySelector('#search-dialog');
  const drawer = document.querySelector('#mobile-drawer');
  const field = document.querySelector('#doc-search');
  const results = document.querySelector('#search-results');
  const status = document.querySelector('#search-status');
  const menu = document.querySelector('.mobile-menu');
  const entries = window.DEEPTAN_SEARCH || [];
  const lowercase = s => s.toLowerCase();
  const catalog = entries.map(entry => ({...entry, name:lowercase(entry.title), group:lowercase(entry.page), content:lowercase(entry.body)}));
  const anchors = () => [...results.querySelectorAll('a')];
  function renderSearch(){
    const query = lowercase(field.value.trim());
    const terms = query.split(/\s+/).filter(Boolean);
    const popular = ['quickstart.html','installation.html','input-formats.html','prediction.html','api-reference.html'];
    const ranked = !terms.length ? popular.map(u=>catalog.find(e=>e.url===u)).filter(Boolean) : catalog.map(e=>{
      let score = 0;
      for(const term of terms){
        if(e.name.includes(term)) score+=10;
        else if(e.group.includes(term)) score+=6;
        else if(e.content.includes(term)) score+=2;
        else return {e,score:0};
      }
      if(e.name===query) score+=16;
      if(!e.url.includes('#')) score+=1;
      return {e,score};
    }).filter(v=>v.score>0).sort((a,b)=>b.score-a.score).slice(0,12).map(v=>v.e);
    status.textContent=terms.length?(ranked.length?'Search results':'No matches. Try a command, parameter or page title.'):'Common destinations';
    results.replaceChildren(...ranked.map(e=>{
      const a=document.createElement('a'), title=document.createElement('strong'), snippet=document.createElement('span');
      a.href=e.url; a.className='search-hit';
      title.textContent=e.title;
      const at=terms.length?e.content.indexOf(terms[0]):-1;
      const start=at>60?Math.max(0,e.body.lastIndexOf(' ',at-30)):0;
      const detail=e.body.slice(start,start+110).trim();
      snippet.textContent=(e.url.includes('#')?e.page+' · ':'')+(start?'…':'')+detail+(e.body.length>start+110?'…':'');
      a.append(title,snippet); return a;
    }));
  }
  function openSearch(){
    if(drawer.open) drawer.close();
    if(!search.open) search.showModal();
    field.value=''; renderSearch(); field.focus();
  }
  document.querySelectorAll('.search-open').forEach(b=>b.addEventListener('click',openSearch));
  field.addEventListener('input',renderSearch);
  search.addEventListener('keydown',e=>{
    const links=anchors(), pos=links.indexOf(document.activeElement);
    if(e.key==='ArrowDown'&&links.length){e.preventDefault(); links[(pos+1)%links.length].focus();}
    if(e.key==='ArrowUp'&&pos>=0){e.preventDefault(); (pos?links[pos-1]:field).focus();}
    if(e.key==='Enter'&&document.activeElement===field&&links.length){e.preventDefault(); links[0].click();}
  });
  document.addEventListener('keydown',e=>{
    const typing=e.target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName);
    if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!typing&&!e.altKey&&!e.ctrlKey&&!e.metaKey)){e.preventDefault();openSearch();}
  });
  results.addEventListener('click',e=>{if(e.target.closest('a'))search.close();});
  menu.addEventListener('click',()=>{drawer.showModal();menu.setAttribute('aria-expanded','true');});
  drawer.addEventListener('close',()=>menu.setAttribute('aria-expanded','false'));
  matchMedia('(min-width: 1050px)').addEventListener('change',e=>{if(e.matches&&drawer.open)drawer.close();});
  document.querySelectorAll('[data-dismiss]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.dismiss).close()));
  for(const modal of [drawer,search])modal.addEventListener('click',e=>{
    if(e.target!==modal)return;
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
  });
  for(const b of document.querySelectorAll('.copy-code'))b.addEventListener('click',async()=>{
    const code=b.closest('.code-block').querySelector('pre').textContent.replace(/\n$/,'');
    let copied=false;
    try{await navigator.clipboard.writeText(code);copied=true;}catch{
      const t=document.createElement('textarea');t.value=code;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();
      try{copied=document.execCommand('copy');}finally{t.remove();b.focus();}
    }
    const label=b.querySelector('span');label.textContent=copied?'Copied':'Select and copy';
    setTimeout(()=>{label.textContent='Copy';},1500);
  });
  const toc=[...document.querySelectorAll('.toc a')];
  function activeHeading(){
    let active=toc[0];
    for(const a of toc){if(document.getElementById(a.hash.slice(1)).getBoundingClientRect().top<125)active=a;}
    for(const a of toc){a.classList.toggle('active',a===active);if(a===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}
  }
  if(toc.length){let frame=0;activeHeading();addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(()=>{activeHeading();frame=0;});},{passive:true});}
})();
