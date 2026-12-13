(() => {
  if (!window.crypto?.randomUUID || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const key='nt-visitor-v1', checkoutKey='nt-checkout-v1';
  let visitor=crypto.randomUUID(), product=null, attempt=null;
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved?.expires>Date.now()) visitor=saved.id;
    else localStorage.setItem(key,JSON.stringify({id:visitor,expires:Date.now()+90*86400000}));
  } catch { /* Private browsing can limit storage. */ }
  function send(kind,fields={}) {
    try {
      fetch('/api/analytics',{method:'POST',credentials:'same-origin',keepalive:true,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({visitor,kind,...fields})}).catch(()=>{});
    } catch { /* Tracking must never interrupt shopping. */ }
  }
  window.ntStats={
    view(id){ product=id; send('view',{product}); },
    cart(id){ send('cart',{product:id}); },
    search(term,matches){ if(term && term.length<=80) send('search',{term,matches}); },
    begin(items){
      const basket=items.map(i=>i.id+'x'+i.quantity).sort().join(',');
      attempt=crypto.randomUUID();
      try {
        const saved=JSON.parse(sessionStorage.getItem(checkoutKey));
        if(saved?.basket===basket && saved.until>Date.now()) attempt=saved.attempt;
        sessionStorage.setItem(checkoutKey,JSON.stringify({basket,attempt,until:Date.now()+1800000}));
      } catch {}
      send('checkout',{attempt});
    },
    order(){ return attempt ? {visitor,attempt} : undefined; },
    finish(){ attempt=null; try { sessionStorage.removeItem(checkoutKey); } catch {} }
  };
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');
    if(link && /^https:\/\/(wa\.me|(?:api\.|web\.)?whatsapp\.com)\//i.test(link.href))
      send('whatsapp',{product});
  },true);
  if(!document.querySelector('script[src^="/laptop.js"]'))send('visit');
})();
