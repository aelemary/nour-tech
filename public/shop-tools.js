(() => {
 const $=s=>document.querySelector(s);
 const tr=(en,ar)=>document.documentElement.dir==='rtl'?ar:en;
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
 const button=(label,fn)=>{const n=el('button',label);n.type='button';n.onclick=fn;return n};
 const key='nt-compare-v1';
 let ids=[];
 try {ids=JSON.parse(localStorage.getItem(key)||'[]').filter(x=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x)).slice(0,3)}catch{}
 const bar=el('div',null,'nt-tray'), modal=el('dialog',null,'nt-dialog');
 for(const n of [bar,modal])n.dataset.i18nIgnore='';
 document.body.append(bar,modal);
 const cmp=()=>tr('Compare','قارن');
 const remove=()=>tr('Remove','شيل');
 function refresh(){
   bar.hidden=!ids.length;
   bar.replaceChildren(button(cmp()+' ('+ids.length+'/3)',show),button(tr('Clear','امسح الكل'),()=>{ids=[];save()}));
   document.querySelectorAll('[data-compare]').forEach(n=>{
     const active=ids.includes(n.dataset.compare);
     n.textContent=active?'✓ '+tr('Selected','تم الاختيار'):'+ '+cmp();
     n.setAttribute('aria-pressed',String(active));
   });
   document.body.classList.toggle('nt-comparing',!!ids.length);
 }
 function save(){try{localStorage.setItem(key,JSON.stringify(ids))}catch{}refresh()}
 function compareButton(p){
   const n=button('',()=>{
     if(ids.includes(p.id))ids=ids.filter(x=>x!==p.id);
     else if(ids.length===3){show();return}
     else ids.push(p.id);
     save();
   });
   n.dataset.compare=p.id;n.dataset.i18nIgnore='';return n;
 }
 let version=0;
 async function show(){
   const v=++version;
   const head=el('div',null,'nt-line'),box=el('div',tr('Loading…','بنحمّل…'),'nt-scroll');
   head.append(el('h2',tr('Compare products','قارن المنتجات')),button(tr('Close','اقفل'),()=>modal.close()));
   modal.replaceChildren(head,box);if(!modal.open)modal.showModal();
   try{
     const r=await fetch('/api/products?ids='+encodeURIComponent(ids.join(',')));
     if(!r.ok)throw Error();
     const list=await r.json();if(v!==version)return;
     const table=el('table'),row=el('tr');row.append(el('th',tr('Product','المنتج')));
     const data=ids.map(id=>{
       const p=list.find(x=>x.id===id),cell=el('th');
       if(p){const a=el('a',p.shortName||p.title);a.href=window.NourCatalog.productPath(p);
         if(p.images?.[0]){const img=el('img');img.alt='';img.src=p.images[0];a.prepend(img)}cell.append(a)}
       else cell.append(tr('Unavailable','مش متاح'));
       cell.append(button(remove(),()=>{ids=ids.filter(x=>x!==id);save();if(ids.length)show();else modal.close()}));row.append(cell);
       if(!p)return {};
       return {[tr('Price','السعر')]:p.price>0?Number(p.price).toLocaleString('en-EG')+' EGP':tr('Contact us','كلّمنا'),
        [tr('Warranty (years)','الضمان بالسنين')]:p.warranty||'—',
        [tr('Brand','الماركة')]:p.company?.name,Processor:p.cpu,Graphics:p.gpu,Memory:p.ram,Storage:p.storage,Display:p.display,
        ...Object.fromEntries(p.componentSpecs||[]),...Object.fromEntries(Object.entries(p.specsRaw?.manual||{}).filter(([,val])=>['number','string'].includes(typeof val)))};
     });
     table.append(row);
     for(const field of new Set(data.flatMap(Object.keys))){
       const vals=data.map(x=>x[field]||'—');if(vals.every(x=>x==='—'))continue;
       const line=el('tr');if(new Set(vals).size>1)line.className='nt-diff';
       line.append(el('th',field),...vals.map(x=>el('td',x)));table.append(line);
     }
     box.replaceChildren(table);
     if(ids.length<2)head.after(el('p',tr('Choose another product to compare.','اختار منتج تاني عشان تقارن.')));
   }catch{box.textContent=tr('Could not load products. Try again.','المنتجات محمّلتش. جرّب تاني.')}
 }
 window.ntCard=(card,p)=>{
   const actions=el('div',null,'nt-card-tools');
   const compare=compareButton(p);
   actions.append(compare);
   if(p.price>0&&window.Cart){
     const add=button('Add to Cart',()=>{
       window.Cart.add(p.id);const badge=$('#cart-count');if(badge)badge.textContent=window.Cart.count();
       add.disabled=true;add.textContent=tr('Added ✓','اتضاف ✓');
       setTimeout(()=>{add.disabled=false;add.textContent=tr('Add to Cart','ضيف للسلة')},1200);
     });actions.append(add);
   }
   const body=card.querySelector('.product-body');body.querySelector('.product-card-action')?.remove();
   if(p.warranty>0){const w=el('span',p.warranty+' yr warranty','nt-warranty');w.dataset.i18nIgnore='';w.dataset.years=p.warranty;body.querySelector('.product-price').before(w)}
   body.append(actions);const w=body.querySelector('[data-years]');if(w&&document.documentElement.dir==='rtl')w.textContent=Number(p.warranty)===1?'ضمان سنة':Number(p.warranty)===2?'ضمان سنتين':'ضمان '+p.warranty+' سنين';
   compare.textContent=ids.includes(p.id)?'✓ '+tr('Selected','تم الاختيار'):'+ '+cmp();
   compare.setAttribute('aria-pressed',String(ids.includes(p.id)));
 };
 function localize(){
   refresh();
   document.querySelectorAll('[data-years]').forEach(n=>{const y=Number(n.dataset.years);n.textContent=tr(y+' yr warranty',y===1?'ضمان سنة':y===2?'ضمان سنتين':'ضمان '+y+' سنين')});
 }
 window.ntDetail=p=>{
   const aside=$('.detail-purchase');if(!aside)return;
   aside.append(compareButton(p));refresh();
   const specs=$('.detail-specs');if(specs)specs.id='nt-specs';
   const links=el('div',null,'nt-jump');
   for(const [href,label] of [['#nt-specs','Specifications'],['#nt-reviews','Customer reviews']]){
     const link=el('a',label);link.href=href;links.append(link)
   }
   $('.detail-heading')?.append(links);
   window.ntReviews?.(p);
 };
 new MutationObserver(localize).observe(document.documentElement,{attributes:true,attributeFilter:['dir']});
 document.addEventListener('DOMContentLoaded',localize);
 refresh();
})();
// Keep the existing logo, language toggle and account controls.
document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('.header-action-icon').forEach(icon=>{
    const cart=icon.closest('.cart-link');
    icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(cart?'M2 3h3l3 13h11l3-10H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m10 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0':'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2')+'"/></svg>';
    if(cart)cart.setAttribute('aria-label','Cart');
  });
  const search=document.querySelector('#header-search input');
  if(search){
    const choices=document.createElement('datalist');choices.id='nt-suggestions';
    search.setAttribute('list',choices.id);search.after(choices);
    search.addEventListener('input',()=>{
      const q=search.value.trim().toLowerCase();choices.replaceChildren();
      if(q.length<2)return;
      const titles=new Set();
      for(const item of document.querySelectorAll('.product-title a')){
        if(item.textContent.toLowerCase().includes(q))titles.add(item.textContent);
        if(titles.size===6)break;
      }
      for(const title of titles){const option=document.createElement('option');option.value=title;choices.append(option)}
    });
  }
});