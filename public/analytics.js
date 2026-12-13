(() => {
  const byId=id=>document.getElementById(id);
  const output=byId('ins-output'), status=byId('ins-state'), days=byId('ins-days');
  const fmt=value=>Number(value).toLocaleString('en-EG',{maximumFractionDigits:2});
  const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
  function el(tag,text,cls){
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function panel(title){
    const section=el('section',null,'admin-surface');
    section.append(el('h2',title));
    output.append(section);
    return section;
  }
  function metrics(parent,list){
    const dl=el('dl',null,'ins-metrics');
    for(const [label,value] of list){
      const item=el('div'); item.append(el('dt',label),el('dd',value)); dl.append(item);
    }
    parent.append(dl);
  }
  function table(parent,columns,rows){
    if(!rows.length){parent.append(el('p','No activity in this period.'));return;}
    const wrap=el('div',null,'ins-scroll'), t=el('table'), head=t.createTHead().insertRow(),body=t.createTBody();
    for(const name of columns)head.append(el('th',name));
    for(const row of rows){
      const tr=body.insertRow();
      for(const value of row){const cell=tr.insertCell();cell.dir='auto';cell.textContent=value;}
    }
    wrap.append(t);parent.append(wrap);
  }
  function ranked(items,key){
    const groups=new Map();
    for(const p of items){
      const name=p[key]||'Other';
      const g=groups.get(name)||{name,views:0,adds:0,units:0,revenue:0,clicks:0};
      for(const field of ['views','adds','units','revenue','clicks'])g[field]+=p[field];
      groups.set(name,g);
    }
    return [...groups.values()].sort((a,b)=>b.revenue-a.revenue||b.units-a.units||b.views-a.views)
      .map(g=>[g.name,fmt(g.units),fmt(g.revenue),fmt(g.views),fmt(g.adds),fmt(g.clicks)]);
  }
  function render(r){
    output.replaceChildren();
    const summary=panel('Store performance');
    metrics(summary,[['Unique browsers',fmt(r.visitors)],['Product views',fmt(r.views)],['Add to cart',fmt(r.adds)],
      ['View to cart',pct(r.converted,r.viewers)],['WhatsApp clicks',fmt(r.clicks)],['Completed orders',fmt(r.orders)],['Sales · EGP',fmt(r.revenue)]]);
    summary.append(el('p',fmt(r.converted)+' of '+fmt(r.viewers)+' product viewers added a product after viewing it. Card-only adds count towards total adds. Sales use completed orders placed in this period, excluding shipping.'));
    const checkouts=panel('Checkout outcomes');
    metrics(checkouts,[['Started',r.starts],['Submitted',r.submitted],['Still open',r.starts-r.submitted-r.abandoned],['Abandoned',r.abandoned],['Abandonment',pct(r.abandoned,r.starts)]]);
    checkouts.append(el('p','After 30 minutes without an order, a checkout counts as abandoned. A later submission in that checkout updates the result.'));
    for(const [title,key] of [['Brands by sales','brand'],['Categories by sales','category']]){
      table(panel(title),[key==='brand'?'Brand':'Category','Units','EGP','Views','Adds','WhatsApp'],ranked(r.products||[],key));
    }
    for(const [title,key] of [['Top searches','popular'],['Searches with no results','missed']]){
      table(panel(title),['Search term','Searches','No results'],(r[key]||[]).map(x=>[x.term,fmt(x.hits),fmt(x.misses)]));
    }
    const products=panel('Product performance'), controls=el('div',null,'ins-tools');
    const input=el('input'), sort=el('select'), results=el('div');
    input.type='search'; input.placeholder='Filter products';input.setAttribute('aria-label','Filter products');
    sort.setAttribute('aria-label','Rank products by');
    for(const [field,label] of Object.entries({revenue:'Sales',units:'Units sold',views:'Views',viewers:'Unique viewers',adds:'Adds',rate:'View to cart',clicks:'WhatsApp clicks'}))sort.add(new Option(label,field));
    controls.append(input,sort);products.append(controls,results);
    function redraw(){
      const score=p=>sort.value==='rate'?(p.viewers?p.converted/p.viewers:-1):p[sort.value];
      const rows=(r.products||[]).filter(p=>p.title.toLowerCase().includes(input.value.toLowerCase().trim()))
        .sort((a,b)=>score(b)-score(a)).map(p=>[p.title,fmt(p.views),fmt(p.viewers),fmt(p.adds),pct(p.converted,p.viewers),fmt(p.clicks),fmt(p.units),fmt(p.revenue)]);
      results.replaceChildren();
      table(results,['Product','Views','Unique','Adds','View to cart','WhatsApp','Units','EGP'],rows);
    }
    input.oninput=sort.onchange=redraw;redraw();
    products.append(el('p','Traffic starts when tracking goes live. Counts exclude signed-in admins. Unique visitors are estimated by browser. WhatsApp counts clicks, not messages.'));
  }
  let request=0;
  window.loadStoreReport=async()=>{
    const id=++request;
    status.textContent='Loading…';output.replaceChildren();
    try {
      const response=await fetch('/api/analytics?days='+days.value,{cache:'no-store'});
      if(!response.ok)throw Error();
      const report=await response.json();
      if(id!==request)return;
      render(report);
      status.textContent='Updated '+new Date().toLocaleTimeString();
    } catch {
      if(id===request)status.textContent='Report unavailable. Refresh to retry.';
    }
  };
  days.onchange=byId('ins-refresh').onclick=window.loadStoreReport;
})();