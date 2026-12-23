const catalog = require('../public/catalog-categories');
const {arabicText, arabicAttributes} = require('../public/i18n');
const seo = require('./seo');
const esc = seo.escapeHtml;
const root = seo.SITE_URL;
const ar = (s) => Object.hasOwn(arabicText,s) ? arabicText[s] : s;
const home = lang => lang === 'ar' ? '/ar' : '/';
const alternate = (path,lang) => path==='/' || path==='/ar' ? home(lang) : path.replace(/^\/(ar|en)\//,'/'+lang+'/');
const advice = {
 laptop:['Check the exact processor and GPU, then compare display resolution, memory and the warranty for each configuration.','راجع موديل البروسيسور وكارت الشاشة، وقارن دقة الشاشة والرامات والضمان لكل نسخة.'],
 monitor:['Match the screen size and resolution to your desk. Check that your device supports the refresh rate through the listed ports.','اختار مقاس ودقة يناسبوا مكتبك، واتأكد إن مخارج جهازك بتدعم معدل التحديث اللي محتاجه.'],
 gpu:['Compare video memory and check power connectors, power supply requirements and clearance inside your case.','قارن ذاكرة الكارت واتأكد من وصلات الباور والمساحة المتاحة جوه الكيسة.'],
 storage:['Check the interface first. A 2.5-inch SATA drive, an M.2 NVMe drive and a portable USB SSD use different connections.','راجع نوع التوصيل الأول. هارد SATA مقاس 2.5 بوصة مختلف عن M.2 NVMe وعن SSD خارجي بيو إس بي.'],
 hdd:['For backups, compare portable USB drives. For internal storage, check drive size, interface and intended workload.','للنسخ الاحتياطي قارن الهاردات الخارجية. لو هتركب الهارد جوه الجهاز راجع المقاس والتوصيل ونوع الاستخدام.']
};
const guides = [
 ['laptops-under-50000','Laptops under EGP 50,000','لابات بأقل من ٥٠ ألف جنيه','laptop',p=>p.price>0&&p.price<50000,
 'For everyday study, compare RAM and SSD capacity first. For CAD or gaming, check the GPU against the software requirements before paying extra for a faster screen. Check whether Windows is included in the listed price.',
 'للدراسة قارن الرامات ومساحة الـ SSD الأول. لو بتستخدم برامج رسم هندسي أو بتلعب، راجع متطلبات كارت الشاشة قبل ما تدفع زيادة في شاشة أسرع. اتأكد كمان إن السعر شامل ويندوز لو محتاجه.'],
 ['lenovo-loq-vs-legion','Lenovo LOQ vs Legion','مقارنة بين Lenovo LOQ وLegion','laptop',p=>/\b(LOQ|Legion)\b/i.test(p.title),
 'Start with two configurations using the same GPU. Compare GPU power limits when listed, then screen brightness, colour coverage and warranty. If a cheaper LOQ meets your needs, check whether extra storage closes the price gap before choosing a Legion.',
 'ابدأ بنسختين بنفس كارت الشاشة. قارن قدرة الكارت لو مذكورة، وسطوع الشاشة وتغطية الألوان والضمان. لو الـ LOQ مناسب ليك، احسب تكلفة أي ترقية للتخزين قبل ما تقارن سعره بالـ Legion.'],
 ['rtx-5050-vs-5060','RTX 5050 vs RTX 5060 laptops','لابات RTX 5050 وRTX 5060','laptop',p=>/RTX[^0-9]{0,8}50[56]0/i.test(p.title),
 'Compare at the resolution you actually play at. Look up benchmarks for the exact laptop and GPU power limit. A higher-resolution panel can demand more from the GPU, so compare frame rates at matching settings.',
 'قارن على الدقة اللي بتلعب عليها فعلاً. دور على اختبارات لنفس موديل اللاب وقدرة الكارت، وقارن عدد الفريمات على نفس الإعدادات عشان فرق دقة الشاشة ما يغيّرش النتيجة.'],
 ['engineering-laptops','Laptops for engineering and CAD','لابات للهندسة والرسم المعماري','laptop',p=>/RTX/i.test(p.title),
 'For 2D drawings, prioritise a responsive CPU and readable display. For large 3D projects, check your renderer’s GPU support, video memory and RAM requirements. These RTX models are candidates to compare, not software certifications.',
 'لو شغلك رسومات ثنائية الأبعاد ركّز على البروسيسور ووضوح الشاشة. للمشاريع ثلاثية الأبعاد راجع دعم برنامج الرندر للكارت والذاكرة المطلوبة. دي موديلات RTX للمقارنة، واتأكد من توافق البرنامج مع النسخة اللي هتشتريها.'],
 ['ssd-upgrade','Choosing an SSD upgrade','إزاي تختار SSD لجهازك؟','storage',()=>true,
 'Find your computer’s model number and check its service manual for the supported slot, protocol and drive length. If the only slot is occupied, plan a backup and migration. For external storage, compare the drive and USB port speeds together.',
 'هات رقم موديل جهازك وراجع دليل الصيانة عشان تعرف نوع المدخل والبروتوكول والطول المناسب. لو المدخل الوحيد مشغول، اعمل نسخة احتياطية قبل النقل. للهارد الخارجي قارن سرعة الهارد بسرعة مدخل USB عندك.']
];
function directory(products,lang) {
 const a=lang==='ar', pages=new Map();
 function add(path,type,name,items,kind,tip) {
   if(!items.length)return;
   const prices=items.map(p=>Number(p.price)).filter(n=>n>0);
   const low=prices.length?Math.min(...prices).toLocaleString('en-US'):'';
   const intro=low?(a?'الأسعار بتبدأ من '+low+' جنيه. ':'Prices start at EGP '+low+'. '):'';
   pages.set(path,{path,type,name,items,kind,description:intro+(tip||advice[type]?.[+a]||(a?'قارن المواصفات والأسعار والضمان قبل ما تختار.':'Compare specifications, prices and warranty before ordering.'))});
 }
 for(const type of ['', 'components', ...Object.keys(catalog.labels)]){
   const items=products.filter(p=>catalog.matchesCategory(p.type,type));
   const label=a?ar(catalog.heading(type)):catalog.heading(type);
   const path=catalog.url(type,lang);
   add(path,type,label,items,'category');
   if(!type||type==='components')continue;
   const brands=new Set(items.map(p=>p.company?.name?.trim()).filter(Boolean));
   for(const brand of brands){
     const group=items.filter(p=>p.company?.name?.trim()===brand);
     const base=path+'/'+catalog.slug(brand);
     const title=name=>a?label+' '+name:name+' '+label;
     if(group.length>=2 && group.length<items.length)add(base,type,title(brand),group,'brand');
     if(type==='laptop')for(const family of ['Legion','LOQ','IdeaPad','ROG','TUF','Victus','ProBook','Alienware']){
       const subset=group.filter(p=>new RegExp('\\b'+family+'\\b','i').test(p.title));
       if(subset.length>=2 && subset.length<group.length)add(base+'/'+catalog.slug(family),type,title(brand+' '+family),subset,'family');
     }
   }
   if(type==='storage'){
     const nvme=items.filter(p=>/nvme/i.test(p.title));
     if(nvme.length>=2&&nvme.length<items.length)add(path+'/nvme-ssd',type,a?'هاردات NVMe SSD':'NVMe SSDs',nvme,'family');
   }
 }
 for(const [slug,en,arabic,type,match,englishTip,arabicTip] of guides){
   const group=products.filter(p=>p.type===type&&match(p)).sort((x,y)=>x.price-y.price);
   if(group.length>=2)add('/'+lang+'/guides/'+slug,type,a?arabic:en,group,'guide',a?arabicTip:englishTip);
 }
 return pages;
}
function guideLinks(pages){
 return [...pages.values()].filter(p=>p.kind==='guide').map(p=>'<a href="'+esc(p.path)+'">'+esc(p.name)+'</a>').join('');
}
function links(pages,lang,type='',current=''){
 const group=[...pages.values()].filter(p=>p.path!==current && p.kind!=='category'&&(!type||p.type===type));
 const section=(name,items)=>items.length?'<section class="nt-discovery"><h2>'+name+'</h2>'+items.map(p=>'<a href="'+esc(p.path)+'">'+esc(p.name)+'</a>').join('')+'</section>':'';
 return section(lang==='ar'?'دليل الشراء':'Buying guides',group.filter(p=>p.kind==='guide'))+
   section(lang==='ar'?'الماركات والموديلات':'Brands and ranges',group.filter(p=>p.kind!=='guide'));
}
function localize(html,lang,path,type='',id=''){
 const a=lang==='ar';
 const tags=[['ar-EG','ar'],['en-EG','en'],['x-default','en']].map(([code,l])=>'<link rel="alternate" hreflang="'+code+'" href="'+root+alternate(path,l)+'">').join('\n');
 html=html.replace('<html lang="en">','<html lang="'+(a?'ar-EG':'en')+'" dir="'+(a?'rtl':'ltr')+'" data-locale="'+lang+'" data-category="'+type+'" data-product="'+id+'">')
 .replace('</head>',tags+'</head>')
 .replace(/(href|action)="\/category\.html(?:\?type=([a-z]+))?"/g,(_,attr,key)=>attr+'="'+catalog.url(key,lang)+'"')
 .replaceAll('href="/"','href="'+home(lang)+'"')
 .replaceAll('href="/#','href="'+home(lang)+'#')
 .replaceAll('href="/en/', 'href="/'+lang+'/')
 .replaceAll('href="'+root+'/en/product/','href="/'+lang+'/product/');
 if(!a)return html;
 return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<[^>]+>|[^<]+/gi,token=>{
   if(token.startsWith('<script'))return token;
   if(token.startsWith('<'))return token.replace(/(placeholder|aria-label)="([^"]+)"/g,(m,key,value)=>Object.hasOwn(arabicAttributes,value)?key+'="'+esc(arabicAttributes[value])+'"':m);
   const key=token.trim().replaceAll('&amp;','&');
   if(/^View all \d+$/.test(key))return 'شوف الكل ('+key.split(' ').pop()+')';
   return Object.hasOwn(arabicText,key)?esc(ar(key)):token;
 });
}
module.exports={home,guideLinks,alternate,directory,links,localize};
