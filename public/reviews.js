(() => {
 const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text||'';return node};
 const tr=(en,ar)=>document.documentElement.dir==='rtl'?ar:en;
 const api='/api/reviews/';
 const send=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const showScore=text=>{const link=document.querySelector('.detail-score');if(link&&text&&/\/ 5/.test(text)){link.textContent=text;link.hidden=false}};
 window.ntReviews=async p=>{
   const existing=document.getElementById('nt-reviews');
   const section=existing||el('section');section.id='nt-reviews';section.className='panel';
   const list=el('div'),status=el('p');status.role='status';
   const form=el('form');
   form.innerHTML='<label><span>Public name (optional, shown with your review)</span><input type="text" name="publicName" maxlength="99" autocomplete="off" pattern="[^@&lt;&gt;]*"></label><label><span>Rating</span><select required name="rating"><option value="">—</option>'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+n+' / 5 ★</option>').join('')+'</select></label><label><span>Tell us about this product</span><textarea name="comment" required minlength="3" maxlength="1000" rows="3"></textarea></label><button class="btn btn-primary">Submit review</button>';
   if(!existing)section.append(el('h2','Customer reviews'),list);
   const signIn=el('p');signIn.className='review-signin';
   const link=el('a','Sign in to review');link.className='btn btn-outline';
   link.href='/login.html?next='+encodeURIComponent(location.pathname+'#nt-reviews');signIn.append(link);
   section.append(signIn,form,status);
   // Ask for sign-in before the customer writes anything, not after.
   const gate=user=>{signIn.hidden=!!user;form.hidden=!user||form.dataset.done==='1'};
   gate(window.appUser);document.addEventListener('app:user',e=>gate(e.detail));
   document.querySelector('.store-detail-page').append(section);
   const url=api+encodeURIComponent(p.id);
   form.onsubmit=async e=>{
     e.preventDefault();
     const button=form.querySelector('button');button.disabled=true;
     try{
       const response=await fetch(url,send('POST',{publicName:form.elements.publicName.value,rating:Number(form.elements.rating.value),comment:form.elements.comment.value}));
       if(response.status===401){const a=el('a','Sign in to review');a.href='/login.html';status.replaceChildren(a);return}
       if(response.status===409){status.textContent='You already reviewed this product.';return}
       if(!response.ok)throw Error();
       form.dataset.done='1';form.hidden=true;status.textContent='Thanks! Your review is waiting for approval.';
     }catch{status.textContent='Could not submit review. Please try again.'}
     finally{button.disabled=false}
   };
   if(existing){
     showScore(existing.querySelector('strong')?.textContent);
     return;
   }
   try{
     const response=await fetch(url);if(!response.ok)throw Error();
     const rows=await response.json();
     if(!rows.length){list.append(el('p','No reviews yet. Be the first to review this product.'));return}
     const avg=rows.reduce((sum,r)=>sum+r.rating,0)/rows.length;
     const score=el('strong',avg.toFixed(1)+' / 5 ★ ('+rows.length+')');list.append(score);
     showScore(score.textContent);
     rows.forEach(r=>{
       const item=el('article'),comment=el('p',r.comment);comment.dir='auto';comment.dataset.i18nIgnore='';
       item.append(el('strong','★'.repeat(r.rating)+' · '+new Date(r.created_at).toLocaleDateString('en-GB')+(r.public_name?' · '+r.public_name:'')),comment);list.append(item)
     });
   }catch{form.dataset.done='1';form.hidden=true;signIn.hidden=true;list.textContent='Reviews are temporarily unavailable.'}
 };
 async function moderate(user){
   if(user?.role!=='admin'||!document.querySelector('.admin-content')||document.querySelector('#review-queue'))return;
   const box=el('details'),title=el('summary','Review moderation');box.id='review-queue';box.className='admin-surface';box.append(title);
   document.querySelector('#admin-status').after(box);
   try{
     const response=await fetch(api+'pending');if(!response.ok)throw Error();
     const rows=await response.json();
     const count=()=>title.textContent='Reviews awaiting approval ('+box.querySelectorAll('article').length+')';
     for(const r of rows){
       const item=el('article'),a=el('a','View product ↗');a.href='/laptop.html?id='+encodeURIComponent(r.product_id);a.target='_blank';a.rel='noopener';
       const comment=el('p',r.comment);comment.dir='auto';comment.dataset.i18nIgnore='';
       item.append(a,el('strong',' · '+r.rating+'/5'+(r.public_name?' · '+r.public_name:'')),comment);
       for(const status of ['approved','rejected']){
         const b=el('button',status==='approved'?'Approve':'Reject');b.className='admin-button';b.type='button';
         b.onclick=async()=>{
           try{const res=await fetch(api+r.id,send('PATCH',{status}));if(!res.ok)throw Error();item.remove();count()}
           catch{b.textContent='Retry '+status}
         };item.append(b)
       }
       box.append(item)
     }
     count()
   }catch{title.textContent='Review queue unavailable'}
 }
 document.addEventListener('app:user',e=>moderate(e.detail));moderate(window.appUser);
})();