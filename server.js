const http = require("http");
const { parse } = require("url");
const fs = require("fs").promises;
const fsSync = require("fs");
const path = require("path");
const crypto = require("crypto");
const seo = require("./lib/seo");
const discovery = require("./lib/discovery");
const { catalogCardText, componentSpecs } = require("./lib/catalog-card");
const catalog = require("./public/catalog-categories");
const home = require("./lib/home");
const { applyShell } = require("./lib/shell");
const shop = require("./public/shop-config");

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const PORT = process.env.PORT || 3000;
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 12;

const envPath = path.join(ROOT_DIR, ".env");
if (process.env.NODE_ENV !== "test" && fsSync.existsSync(envPath)) {
  const envRaw = fsSync.readFileSync(envPath, "utf8");
  envRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .forEach((line) => {
      const eqIndex = line.indexOf("=");
      if (eqIndex === -1) return;
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim();
      if (!process.env[key]) {
        process.env[key] = value;
      }
    });
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const SUPABASE_STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || "";
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_KEY in environment variables.");
  process.exit(1);
}
const SUPABASE_REST_URL = `${SUPABASE_URL}/rest/v1`;
const OLD_SUPABASE_URL = process.env.OLD_SUPABASE_URL || "";
const OLD_SUPABASE_KEY = process.env.OLD_SUPABASE_SERVICE_KEY || "";
const OLD_SUPABASE_REST_URL = OLD_SUPABASE_URL ? `${OLD_SUPABASE_URL}/rest/v1` : "";
const SESSION_SECRET = process.env.SESSION_SECRET || SUPABASE_KEY;
const ICECAT_API_URL = process.env.ICECAT_API_URL || "https://live.icecat.biz/api";
const ICECAT_API_TOKEN = process.env.ICECAT_API_TOKEN || process.env.OPEN_ICECAT_API_TOKEN || "";
const ICECAT_CONTENT_TOKEN = process.env.ICECAT_CONTENT_TOKEN || "";
const ICECAT_SHOPNAME =
  process.env.ICECAT_SHOPNAME || process.env.ICECAT_USERNAME || "openIcecat-live";
const ICECAT_LANG = process.env.ICECAT_LANG || "EN";
const ICECAT_CONTENT_QUERY = process.env.ICECAT_CONTENT_QUERY ?? "";
const RESEND_API_KEY = process.env.RESEND_API_KEY || "";
const ORDER_EMAIL_FROM = process.env.ORDER_EMAIL_FROM || "Nour Tech <orders@nourtecheg.com>";
const ORDER_EMAIL_REPLY_TO = process.env.ORDER_EMAIL_REPLY_TO || "nourelemary28@gmail.com";
const ORDER_NOTIFICATION_EMAILS = (process.env.ORDER_NOTIFICATION_EMAILS ||
  "amrobadrcm@hotmail.com,nourelemary28@gmail.com")
  .split(",")
  .map((email) => email.trim())
  .filter(Boolean);
const SITE_URL = "https://nourtecheg.com";
const PRODUCT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRODUCT_VIEW_COOKIE = "nourProductViewer";

function sanitizeFilename(name) {
  return name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9_.-]/g, "")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

function sendJSON(res, status, payload, extraHeaders = {}, req = null) {
  const origin = req?.headers?.origin;
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...extraHeaders,
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
    headers["Vary"] = "Origin";
  } else {
    headers["Access-Control-Allow-Origin"] = "*";
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}

function sendText(res, status, text, contentType = "text/plain") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
  });
  res.end(text);
}

function escapeXml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function serveSitemap(res) {
  const products = (await fetchProducts()).filter(p=>catalog.type(p.type));
  const urls = new Map([['/contact.html',[]],['/shipping-returns.html',[]]]);
  for(const lang of ['en','ar']){
    urls.set(discovery.home(lang),[]);
    for(const path of discovery.directory(products,lang).keys())urls.set(path,[]);
    for(const p of products)urls.set(catalog.productPath(p,lang),seo.productImageUrls(p).slice(0,10));
  }
  const entries = Array.from(urls,([path,images])=>'<url><loc>'+escapeXml(SITE_URL+path)+'</loc>'+
    images.map(src=>'<image:image><image:loc>'+escapeXml(src)+'</image:loc></image:image>').join('')+'</url>').join('');
  sendText(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+entries+'</urlset>',"application/xml; charset=utf-8");
}

async function approvedReviews(productId) {
  const rows = [];
  const limit = 100;
  for (;;) {
    const page = await sb("nt_preview_reviews", { params: {
      select: "rating,comment,created_at,public_name", product_id: "eq." + productId,
      status: "eq.approved", order: "created_at.desc,id.desc", offset: rows.length, limit,
    } });
    rows.push(...page);
    if (page.length < limit) return rows;
  }
}

async function serveProductPage(res, productId, lang='en', requested='', query='') {
  const id = String(productId || "").trim();
  if (!PRODUCT_ID_PATTERN.test(id)) {
    sendText(res, 404, "Product not found");
    return;
  }
  const record = (await fetchProducts({ ids: [id], includeViews: true }))[0];
  if (!record) {
    sendText(res, 404, "Product not found");
    return;
  }
  const correct = catalog.productPath(record,lang);
  if(requested!==correct){
    const params=new URLSearchParams(query);params.delete('id');params.delete('lang');
    res.writeHead(301,{Location:correct+(params.size?'?'+params:'')});res.end();return;
  }
  const { actualViews, ...product } = record;
  product.views = calculatePublicViews(product.id, actualViews);
  product.componentSpecs = componentSpecs(product);
  Object.assign(product, catalogCardText(product));

  // Keep product pages available during review storage outages.
  const [reviews,related] = await Promise.all([
    approvedReviews(product.id).catch(()=>null),
    sb("products",{params:{select:"id,type,title,short_name,price,images,brands(name)",type:"eq."+product.type,id:"neq."+product.id,order:"price.asc,id.asc",limit:200}})
      .then(rows=>rows.filter(r=>r.price>0).sort((x,y)=>Math.abs(x.price-product.price)-Math.abs(y.price-product.price)).slice(0,4)
        .map(r=>({...r,company:r.brands,shortName:r.short_name,cardTitle:r.short_name||r.title}))).catch(()=>[])
  ]);
  const a=lang==='ar';
  const name=truncateText(product.shortName||product.title,85);
  const title=(a?'سعر ومواصفات '+name+' | نور تك':name+' | Nour Tech Egypt');
  const price=seo.hasPrice(product.price)?Number(product.price).toLocaleString('en-US')+(a?' جنيه':' EGP'):'';
  const specs=catalogCardText(product).cardSpecs||product.description||product.title;
  const description=truncateText([name,price,a?'المواصفات والضمان والتوصيل لكل محافظات مصر':'Specifications, warranty and delivery across Egypt',specs].filter(Boolean).join(' · '),175);
  const canonical=SITE_URL+correct;
  const image = seo.productImageUrls(product)[0];
  const structuredData = { "@context": "https://schema.org", "@graph": [
    seo.productSchema(product, reviews || [],lang),
    seo.breadcrumbs([[a?'الرئيسية':'Home', SITE_URL+discovery.home(lang)], [catalog.heading(product.type), SITE_URL+catalog.url(product.type,lang)], [product.title, canonical]]),
  ].filter(Boolean) };
  const template = (await readPage("laptop.html"))
    .replace('</main>',()=> (related.length?'<section class="nt-discovery"><h2>'+(a?'منتجات قريبة في السعر':'Similar products by price')+'</h2><div class="store-product-grid">'+seo.renderCards(related,lang)+'</div></section>':'')+'</main>')
    .replace("<!-- approved-reviews -->", () => reviews ? seo.renderReviews(reviews) : "")
    .replace('<div id="detail-layout" class="detail-layout"></div>', () => `<div id="detail-layout" class="detail-layout">${seo.renderProduct(product,lang)}</div>`);
  sendText(res, 200, seo.bootstrap(discovery.localize(seo.injectSeoHead(template, { title, description, canonical, image, structuredData }),lang,correct,product.type,product.id), product), "text/html; charset=utf-8");
}

// "All products" and "Components" lead, then the biggest categories.
const chipOrder = (page) => page.type === '' ? Infinity : page.type === 'components' ? Number.MAX_VALUE : page.items.length;

async function serveCategoryPage(res, searchParams, lang, pathName) {
  const all=await fetchCatalogCards();
  const pages=discovery.directory(all,lang), page=pages.get(pathName);
  if(!page)return sendText(res,404,'Category not found');
  const {type,name,description,items}=page;
  const a=lang==='ar', canonical=SITE_URL+pathName;
  const title=name+(a?' | أسعار ومواصفات من نور تك':' | Nour Tech Egypt');
  const filters=new URLSearchParams(searchParams);filters.set('type',type);
  const facets=seo.readCatalogFacets(filters);
  const hasFacet=Boolean(facets.search||facets.brands.length||facets.specs.length||facets.minPrice!==null||facets.maxPrice!==null);
  const defaultSort=page.kind==='guide'?'price-asc':'popular';
  if(!catalog.sorts.includes(filters.get('sort')))filters.set('sort',defaultSort);
  const filtered=seo.filterCatalog(items,filters);
  const links=[...pages.values()].filter(p=>p.kind==='category').sort((x,y)=>chipOrder(y)-chipOrder(x)).map(p=>'<a href="'+p.path+'"'+(p.path===page.path?' aria-current="page"':'')+'>'+seo.escapeHtml(p.name)+'</a>').join('');
  const template=(await readPage("category.html"))
    .replace('<h1 id="category-title">Catalog Search</h1>',()=>'<h1 id="category-title">'+seo.escapeHtml(name)+'</h1>')
    .replace(/id="category-subtitle">[\s\S]*?<\/p>/,()=>'id="category-subtitle">'+seo.escapeHtml(description)+'</p>')
    .replace('data-default-sort="popular"',()=>'data-default-sort="'+defaultSort+'"')
    .replace('id="catalog-categories"></nav>',()=>'id="catalog-categories">'+links+'</nav>')
    .replace('<div id="category-results" class="catalog-grid category-results-grid"></div>',()=>'<div id="category-results" class="catalog-grid category-results-grid">'+seo.renderCards(filtered,lang)+'</div>')
    .replace('</main>',()=>discovery.links(pages,lang,type,page.path)+'</main>');
  const head=seo.injectSeoHead(template,{title,description,canonical,image:seo.productImageUrls(items[0])[0]||SITE_URL+'/hero-hardware-studio.webp',
    robots:hasFacet?'noindex, follow':'index, follow, max-image-preview:large',
    structuredData:{'@context':'https://schema.org','@type':'CollectionPage',name,url:canonical,inLanguage:lang+'-EG',
      mainEntity:{'@type':'ItemList',itemListElement:filtered.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.title,url:seo.productUrl(p,lang)}))}}});
  sendText(res,200,seo.bootstrap(discovery.localize(head,lang,page.path,type),items.map(({signal,...item})=>item)),'text/html; charset=utf-8');
}

async function serveHomePage(res,lang) {
  const products = await fetchCatalogCards();
  const sections = home.build(products, lang, seo.renderCards);
  const guides = discovery.guideLinks(discovery.directory(products,lang));
  const page = (await readPage("index.html"))
    .replace("<!-- home-top -->", () => sections.top)
    .replace("<!-- home-products -->", () => sections.products)
    .replace("<!-- home-guides -->", () => guides);
  const localized=lang==='ar'?seo.injectSeoHead(page,{title:'نور تك مصر | لابات وقطع كمبيوتر وشاشات',description:'قارن أسعار اللابات وكروت الشاشة والهاردات والشاشات بالجنيه المصري وشوف المواصفات والضمان. توصيل لكل محافظات مصر.',canonical:SITE_URL+'/ar',image:SITE_URL+'/hero-hardware-studio.webp'}):page;
  sendText(res,200,discovery.localize(localized,lang,discovery.home(lang)),'text/html; charset=utf-8');
}

async function serveMerchantFeed(res) {
  const products = await fetchProducts();
  const items = products
    .filter((product) => catalog.type(product.type))
    .filter((product) => seo.hasPrice(product.price))
    .flatMap((product) => {
      const [primaryImage, ...additionalImages] = seo.productImageUrls(product);
      if (!primaryImage) return [];
      const brand = product.company?.name?.trim();
      const taxonomy={laptop:328,gpu:297,monitor:305,hdd:380,storage:380}[product.type];
      const identifiers=seo.identifiers(product);
      const extra=Object.entries({product_type:'Computers > '+catalog.heading(product.type),google_product_category:taxonomy,...identifiers})
        .filter(([,value])=>value).map(([key,value])=>'<g:'+key+'>'+escapeXml(String(value))+'</g:'+key+'>').join('');
      const gallery = additionalImages.slice(0, 10)
        .map((url) => `<g:additional_image_link>${escapeXml(url)}</g:additional_image_link>`).join("");
      return `<item><g:id>${escapeXml(product.id)}</g:id><g:title>${escapeXml(product.title)}</g:title><g:description>${escapeXml(seo.productFeedDescription(product))}</g:description><g:link>${escapeXml(seo.productUrl(product))}</g:link><g:image_link>${escapeXml(primaryImage)}</g:image_link>${gallery}${extra}<g:availability>${seo.available(product)?"in_stock":"out_of_stock"}</g:availability><g:price>${escapeXml(`${Number(product.price).toFixed(2)} EGP`)}</g:price><g:condition>new</g:condition>${brand ? `<g:brand>${escapeXml(brand)}</g:brand>` : ""}</item>`;
    })
    .join("");
  const feed = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Nour Tech Egypt product feed</title><link>${SITE_URL}/</link><description>Laptops and computer hardware from Nour Tech Egypt</description>${items}</channel></rss>`;
  sendText(res, 200, feed, "application/xml; charset=utf-8");
}

const readPage = async (name) => applyShell(await fs.readFile(path.join(PUBLIC_DIR, name), "utf8"));

function parseCookies(header = "") {
  return header
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const eqIndex = part.indexOf("=");
      if (eqIndex === -1) return acc;
      const key = part.slice(0, eqIndex);
      const value = part.slice(eqIndex + 1);
      try {
        acc[key] = decodeURIComponent(value);
      } catch (error) {
        acc[key] = value;
      }
      return acc;
    }, {});
}

function serializeCookie(name, value, options = {}) {
  let cookie = `${name}=${encodeURIComponent(value)}`;
  cookie += `; Path=${options.path || "/"}`;
  if (options.maxAge != null) cookie += `; Max-Age=${options.maxAge}`;
  if (options.httpOnly) cookie += "; HttpOnly";
  if (options.sameSite) cookie += `; SameSite=${options.sameSite}`;
  if (options.secure) cookie += "; Secure";
  return cookie;
}

function calculatePublicViews(productId, count) {
  if (!Number.isSafeInteger(count) || count < 0) return undefined;
  const hash = crypto.createHash("sha256").update(productId.toLowerCase()).digest();
  const seed = 1000 + (hash.readUInt32BE(0) % 4001);
  return seed + 7 * count;
}

async function recordProductView(req, reply, productId, cookies, session) {
  const headers = { "Cache-Control": "no-store" };
  if (!PRODUCT_ID_PATTERN.test(productId)) {
    reply(404, { error: "Product not found" }, headers);
    return;
  }
  const fetchSite = req.headers["sec-fetch-site"];
  const origin = req.headers.origin;
  if ((fetchSite && fetchSite !== "same-origin") ||
      (origin && ![`https://${req.headers.host}`, `http://${req.headers.host}`].includes(origin))) {
    reply(403, { error: "Product views must come from the storefront." }, headers);
    return;
  }

  const shouldRecord = session?.role !== "admin";
  const previousVisitor = cookies[PRODUCT_VIEW_COOKIE];
  const hasVisitor = PRODUCT_ID_PATTERN.test(previousVisitor || "");
  const visitor = hasVisitor ? previousVisitor : crypto.randomUUID();
  const visitorHash = shouldRecord ? crypto.createHash("sha256").update(visitor.toLowerCase()).digest("hex") : null;
  let recordedViews;
  try {
    recordedViews = await sb("rpc/record_product_view", {
      method: "POST",
      body: { p_product_id: productId, p_visitor_hash: visitorHash },
    });
  } catch (error) {
    console.error("Product views unavailable", { code: error.code, status: error.status });
    reply(503, { error: "Product views are temporarily unavailable." }, headers);
    return;
  }
  if (recordedViews == null) {
    reply(404, { error: "Product not found" }, headers);
    return;
  }
  const views = calculatePublicViews(productId, Number(recordedViews));
  if (!Number.isSafeInteger(views)) {
    reply(503, { error: "Product views are temporarily unavailable." }, headers);
    return;
  }
  if (shouldRecord && !hasVisitor) {
    headers["Set-Cookie"] = serializeCookie(PRODUCT_VIEW_COOKIE, visitor, {
      path: "/api/product-views",
      maxAge: 60 * 60 * 24 * 30,
      sameSite: "Strict",
      httpOnly: true,
      secure: Boolean(req.socket?.encrypted || req.headers["x-forwarded-proto"] === "https"),
    });
  }
  reply(200, { value: views, mode: "boosted" }, headers);
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Buffer.from(padded, "base64").toString("utf8");
}

function signSession(payload) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `${header}.${body}.${signature}`;
}

function parseSessionToken(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  if (signature !== expected) return null;
  let payload = null;
  try {
    payload = JSON.parse(base64UrlDecode(body));
  } catch (error) {
    return null;
  }
  if (!payload || !payload.exp || Number(payload.exp) * 1000 < Date.now()) {
    return null;
  }
  return payload;
}

function createSession(user) {
  const now = Math.floor(Date.now() / 1000);
  return signSession({
    sub: user.id,
    username: user.username,
    role: user.role,
    fullName: user.fullName || "",
    iat: now,
    exp: now + Math.floor(SESSION_MAX_AGE_MS / 1000),
  });
}

function destroySession() {
  // Stateless sessions are cleared by expiring the cookie on the client.
}

function destroySessionsForUser() {
  // Stateless sessions cannot be revoked server-side without a backing store.
}

// Reset links use their own signing key, so one can never be used as a login session.
const RESET_MAX_AGE_SECONDS = 60 * 60;
const resetSignature = (body) => crypto.createHmac("sha256", `password-reset:${SESSION_SECRET}`).update(body).digest("base64url");
const passwordStamp = (user) => crypto.createHash("sha256").update(`${user.id}:${user.hashed_password}`).digest("base64url").slice(0, 22);

function createResetToken(user) {
  const body = Buffer.from(JSON.stringify({
    sub: user.id, stamp: passwordStamp(user), exp: Math.floor(Date.now() / 1000) + RESET_MAX_AGE_SECONDS,
  })).toString("base64url");
  return `${body}.${resetSignature(body)}`;
}

function readResetToken(token) {
  const [body, signature, extra] = String(token || "").split(".");
  if (!body || !signature || extra !== undefined) return null;
  const expected = Buffer.from(resetSignature(body)), given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch { return null; }
}

const resetLink = (user) => `${SITE_URL}/reset-password.html#${createResetToken(user)}`;
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Phone numbers and emails are stored one way, however they are typed. Older usernames still work.
function loginNames(value) {
  const raw = String(value || "").trim().toLowerCase();
  return [...new Set([raw, shop.egyptianMobile(raw)].filter(Boolean))];
}

async function findUserByLogin(value) {
  for (const username of loginNames(value)) {
    const users = await sb("users", { params: { select: "id,username,full_name,admin,hashed_password", username: `eq.${username}` } });
    if (users?.[0]) return users[0];
  }
  return null;
}

const resetRequests = new Map();
async function sendResetEmail(user) {
  const last = resetRequests.get(user.id) || 0;
  if (!RESEND_API_KEY || Date.now() - last < 2 * 60 * 1000) return;
  resetRequests.set(user.id, Date.now());
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: ORDER_EMAIL_FROM, to: [user.username], reply_to: ORDER_EMAIL_REPLY_TO,
      subject: "Reset your Nour Tech password",
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#163a5c;line-height:1.6"><h1 style="font-size:22px">Choose a new password</h1><p>We got a request to reset the password for this Nour Tech account. The link works once and expires in one hour.</p><p><a href="${resetLink(user)}" style="display:inline-block;padding:12px 20px;border-radius:9px;background:#123d64;color:#fff;text-decoration:none;font-weight:bold">Choose a new password</a></p><p>If you didn’t ask for this, ignore this email. Your password stays the same.</p></div>`,
    }),
  });
  if (!response.ok) throw new Error(`Reset email failed with status ${response.status}`);
}

// Salted scrypt. The stored value is 62 characters: "s1$", a 16-character salt, a 43-character key.
const PASSWORD_PREFIX = "s1$";
const derivePasswordKey = (password, salt) => new Promise((resolve, reject) => {
  crypto.scrypt(String(password), salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
    (error, key) => (error ? reject(error) : resolve(key.toString("base64url"))));
});

async function hashPassword(password) {
  const salt = crypto.randomBytes(12).toString("base64url");
  return PASSWORD_PREFIX + salt + await derivePasswordKey(password, salt);
}

const sameText = (a, b) => {
  const left = Buffer.from(String(a)), right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
const isLegacyPassword = (stored) => /^[0-9a-f]{64}$/i.test(String(stored || ""));

async function verifyPassword(password, stored) {
  if (String(stored || "").startsWith(PASSWORD_PREFIX)) {
    const salt = stored.slice(3, 19);
    return sameText(await derivePasswordKey(password, salt), stored.slice(19));
  }
  // Accounts from before scrypt hold a plain SHA-256. Signing in replaces it.
  const legacy = crypto.createHash("sha256").update(String(password)).digest("hex");
  // Unknown accounts take as long as real ones, so timing does not reveal who has an account.
  await derivePasswordKey(password, "unused-salt-0000");
  return isLegacyPassword(stored) && sameText(legacy, String(stored).toLowerCase());
}

async function upgradePassword(user, password) {
  if (!isLegacyPassword(user.hashed_password)) return;
  try {
    await sb("users", {
      method: "PATCH", headers: { Prefer: "return=minimal" },
      params: { id: `eq.${user.id}`, hashed_password: `eq.${user.hashed_password}` },
      body: { hashed_password: await hashPassword(password) },
    });
  } catch (error) {
    console.error("Password upgrade failed", error.code || error.status || error.name);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function truncateText(value, maxLength) {
  const normalized = String(value || "").replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const clipped = normalized.slice(0, Math.max(1, maxLength - 1));
  return `${clipped.replace(/\s+\S*$/, "").trim()}…`;
}

function formatOrderCurrency(value) {
  if (value == null || !Number.isFinite(Number(value))) return "Price on request";
  return `EGP ${new Intl.NumberFormat("en-EG", { maximumFractionDigits: 0 }).format(Number(value))}`;
}

function formatOrderReference(orderId) {
  return orderId ? `NT-${String(orderId).slice(-8).toUpperCase()}` : "Nour Tech order";
}

function orderConfirmationHtml(order) {
  const orderItems = Array.isArray(order?.items) ? order.items : [];
  const total = orderItems.reduce((sum, item) => {
    const unitPrice = Number(item.unitPrice);
    return Number.isFinite(unitPrice) ? sum + unitPrice * Math.max(1, Number(item.quantity) || 1) : sum;
  }, Number(order?.deliveryFee) || 0);
  const rows = orderItems
    .map((item) => {
      const quantity = Math.max(1, Number(item.quantity) || 1);
      const unitPrice = item.unitPrice;
      const itemTitle = item.product?.shortName || item.productTitle || item.product?.title || "Nour Tech item";
      return `<tr>
        <td style="padding:14px 0;border-bottom:1px solid #dce7ef;color:#163a5c;font-weight:700;line-height:1.45;">${escapeHtml(itemTitle)}</td>
        <td style="padding:14px 0 14px 14px;border-bottom:1px solid #dce7ef;color:#5d738a;text-align:center;white-space:nowrap;">${quantity}</td>
        <td style="padding:14px 0 14px 14px;border-bottom:1px solid #dce7ef;color:#163a5c;font-weight:700;text-align:right;white-space:nowrap;">${escapeHtml(formatOrderCurrency(Number(unitPrice) * quantity))}</td>
      </tr>`;
    })
    .join("");
  const details = [
    ["Delivery fee", order.deliveryFee == null ? "" : formatOrderCurrency(order.deliveryFee)],
    ["Payment", shop.payment(order.paymentMethod)?.en],
    ["Delivery address", order.address],
    ["Phone / WhatsApp", order.phone],
    ["Order notes", order.notes],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `<p style="margin:0 0 8px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">${label}:</strong> ${escapeHtml(value)}</p>`)
    .join("");

  return `<!doctype html>
  <html lang="en"><body style="margin:0;background:#f3f7fb;font-family:Arial,Helvetica,sans-serif;color:#163a5c;">
    <div style="max-width:680px;margin:0 auto;padding:30px 16px;">
      <div style="overflow:hidden;border-radius:20px;background:#ffffff;box-shadow:0 12px 32px rgba(20,58,92,.12);">
        <div style="padding:30px 34px;background:linear-gradient(135deg,#092a46,#155689);color:#ffffff;">
          <div style="font-size:13px;font-weight:800;letter-spacing:1.5px;color:#77d0f2;">NOUR TECH</div>
          <h1 style="margin:12px 0 8px;font-size:27px;line-height:1.2;">We received your order.</h1>
          <p style="margin:0;color:#d7eafa;font-size:15px;line-height:1.6;">Thanks for choosing Nour Tech. Our team is now reviewing your request.</p>
        </div>
        <div style="padding:30px 34px;">
          <div style="padding:16px 18px;border-radius:12px;background:#eaf6fb;margin-bottom:26px;">
            <div style="font-size:12px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:#44708c;">Order reference</div>
            <div style="margin-top:4px;font-size:20px;font-weight:800;color:#126fc2;">${formatOrderReference(order.id)}</div>
          </div>
          <p style="margin:0 0 20px;color:#526f89;line-height:1.6;">Hi ${escapeHtml(order.customerName)}, we’ll contact you to confirm delivery and payment within <strong style="color:#163a5c;">12 working hours</strong>.</p>
          <h2 style="margin:0 0 8px;font-size:18px;color:#163a5c;">Your order</h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:14px;">
            <thead><tr><th align="left" style="padding:9px 0;color:#6a8095;font-size:12px;text-transform:uppercase;letter-spacing:.5px;">Item</th><th style="padding:9px 0 9px 14px;color:#6a8095;font-size:12px;text-transform:uppercase;letter-spacing:.5px;">Qty</th><th align="right" style="padding:9px 0 9px 14px;color:#6a8095;font-size:12px;text-transform:uppercase;letter-spacing:.5px;">Total</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div style="display:flex;justify-content:space-between;padding:18px 0 24px;font-size:18px;"><strong>Order total</strong><strong style="color:#126fc2;">${formatOrderCurrency(total)}</strong></div>
          <div style="padding:20px;border-radius:12px;background:#f7f9fb;">${details}</div>
        </div>
        <div style="padding:20px 34px;background:#f7f9fb;border-top:1px solid #dce7ef;color:#60788f;font-size:13px;line-height:1.55;">Need help with your order? Reply to this email or contact Nour Tech at <a href="mailto:${escapeHtml(ORDER_EMAIL_REPLY_TO)}" style="color:#126fc2;">${escapeHtml(ORDER_EMAIL_REPLY_TO)}</a>.</div>
      </div>
    </div>
  </body></html>`;
}

async function sendOrderConfirmationEmail(order) {
  if (!RESEND_API_KEY || !order.email) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: ORDER_EMAIL_FROM,
      to: [order.email],
      reply_to: ORDER_EMAIL_REPLY_TO,
      subject: `Order received — ${formatOrderReference(order.id)}`,
      html: orderConfirmationHtml(order),
    }),
  });
  if (!response.ok) {
    throw new Error(`Confirmation email failed: ${await response.text()}`);
  }
  return true;
}

function orderNotificationHtml(order) {
  const orderItems = Array.isArray(order?.items) ? order.items : [];
  const total = orderItems.reduce((sum, item) => {
    const unitPrice = Number(item.unitPrice);
    return Number.isFinite(unitPrice) ? sum + unitPrice * Math.max(1, Number(item.quantity) || 1) : sum;
  }, Number(order?.deliveryFee) || 0);
  const items = orderItems
    .map((item) => {
      const quantity = Math.max(1, Number(item.quantity) || 1);
      const title = item.product?.shortName || item.productTitle || item.product?.title || "Nour Tech item";
      return `<li style="margin:0 0 8px;line-height:1.5;"><strong>${escapeHtml(title)}</strong> &times; ${quantity} — ${escapeHtml(formatOrderCurrency(Number(item.unitPrice) * quantity))}</li>`;
    })
    .join("");

  return `<!doctype html>
  <html lang="en"><body style="margin:0;background:#f3f7fb;font-family:Arial,Helvetica,sans-serif;color:#163a5c;">
    <div style="max-width:680px;margin:0 auto;padding:30px 16px;">
      <div style="overflow:hidden;border-radius:20px;background:#ffffff;box-shadow:0 12px 32px rgba(20,58,92,.12);">
        <div style="padding:30px 34px;background:linear-gradient(135deg,#092a46,#155689);color:#ffffff;">
          <div style="font-size:13px;font-weight:800;letter-spacing:1.5px;color:#77d0f2;">NOUR TECH — NEW ORDER</div>
          <h1 style="margin:12px 0 0;font-size:27px;line-height:1.2;">A customer placed an order.</h1>
        </div>
        <div style="padding:30px 34px;">
          <p style="margin:0 0 20px;color:#526f89;line-height:1.6;">Reference: <strong style="color:#126fc2;">${formatOrderReference(order.id)}</strong></p>
          <h2 style="margin:0 0 10px;font-size:18px;">Customer details</h2>
          <p style="margin:0 0 6px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Name:</strong> ${escapeHtml(order.customerName)}</p>
          <p style="margin:0 0 6px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Email:</strong> ${order.email ? `<a href="mailto:${escapeHtml(order.email)}" style="color:#126fc2;">${escapeHtml(order.email)}</a>` : "Not given"}</p>
          <p style="margin:0 0 6px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Phone / WhatsApp:</strong> ${escapeHtml(order.phone)}</p>
          <p style="margin:0 0 22px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Delivery address:</strong> ${escapeHtml(order.address)}</p>
          <p style="margin:0 0 22px;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Payment:</strong> ${escapeHtml(shop.payment(order.paymentMethod)?.en || "Not chosen")} · <strong style="color:#163a5c;">Delivery fee:</strong> ${escapeHtml(formatOrderCurrency(order.deliveryFee))}</p>
          <h2 style="margin:0 0 10px;font-size:18px;">Items</h2>
          <ul style="margin:0;padding-left:20px;color:#526f89;">${items}</ul>
          <p style="margin:22px 0 0;font-size:19px;"><strong>Total:</strong> <strong style="color:#126fc2;">${formatOrderCurrency(total)}</strong></p>
          ${order.notes ? `<p style="margin:20px 0 0;color:#526f89;line-height:1.55;"><strong style="color:#163a5c;">Notes:</strong> ${escapeHtml(order.notes)}</p>` : ""}
        </div>
      </div>
    </div>
  </body></html>`;
}

async function sendOrderNotificationEmail(order) {
  if (!RESEND_API_KEY || !ORDER_NOTIFICATION_EMAILS.length) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: ORDER_EMAIL_FROM,
      to: ORDER_NOTIFICATION_EMAILS,
      ...(order.email ? { reply_to: order.email } : {}),
      subject: `New order — ${formatOrderReference(order.id)} — ${order.customerName}`,
      html: orderNotificationHtml(order),
    }),
  });
  if (!response.ok) {
    throw new Error(`Order notification email failed: ${await response.text()}`);
  }
  return true;
}

async function parseBody(req, { maxBytes = 1e6 } = {}) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > maxBytes) {
        reject(new Error("Payload too large"));
        req.connection.destroy();
      }
    });
    req.on("end", () => {
      if (!data) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(data));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", (error) => reject(error));
  });
}

async function sb(pathname, { method = "GET", params = {}, headers = {}, body, timeout=15000 } = {}) {
  const url = new URL(`${SUPABASE_REST_URL}/${pathname}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.append(key, value);
    }
  });
  const response = await fetch(url, {
    method,
    signal: AbortSignal.timeout(timeout),
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const text = await response.text();
    const err = new Error(text || `Supabase request failed with status ${response.status}`);
    err.status = response.status;
    try { err.code = JSON.parse(text)?.code; } catch (_) { /* The upstream response may be plain text. */ }
    throw err;
  }
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();
  if (!text) return null;
  if (contentType.includes("application/json")) {
    return JSON.parse(text);
  }
  return text;
}

async function sbOld(pathname, { params = {} } = {}) {
  if (!OLD_SUPABASE_REST_URL || !OLD_SUPABASE_KEY) {
    throw new Error("Old Supabase contact source is not configured.");
  }
  const url = new URL(`${OLD_SUPABASE_REST_URL}/${pathname}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) url.searchParams.append(key, value);
  });
  const response = await fetch(url, {
    headers: {
      apikey: OLD_SUPABASE_KEY,
      Authorization: `Bearer ${OLD_SUPABASE_KEY}`,
    },
  });
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(text || `Old Supabase request failed with status ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function storeImage(finalName, base64Payload, mime) {
  if (!SUPABASE_STORAGE_BUCKET) {
    throw new Error("SUPABASE_STORAGE_BUCKET is not configured.");
  }
  const buffer = Buffer.from(base64Payload, "base64");
  const target = `${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(
    SUPABASE_STORAGE_BUCKET
  )}/${finalName}`;
  const response = await fetch(target, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": mime || "application/octet-stream",
      "x-upsert": "true",
    },
    body: buffer,
  });
  if (!response.ok) {
    const text = await response.text();
    const err = new Error(text || "Failed to upload image to Supabase Storage");
    err.status = response.status;
    throw err;
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_STORAGE_BUCKET}/${finalName}`;
}

function mapCompany(record) {
  if (!record) return null;
  return {
    id: record.id,
    name: record.name,
    description: record.description || "",
  };
}

const PRODUCT_TYPE_ALIASES = {
  laptops: "laptop",
  gpus: "gpu",
  cpus: "cpu",
  hdds: "hdd",
  motherboards: "motherboard",
  rams: "ram",
  printers: "printer",
};
const LEGACY_SPEC_KEYS = ["gpu", "cpu", "ram", "storage", "display"];

function normalizeProductType(value = "") {
  const raw = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  if (!raw) return "";
  return PRODUCT_TYPE_ALIASES[raw] || raw;
}

function normalizeSpecsRaw(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (typeof value === "object") return value;
  return null;
}

function humanizeSpecKey(value = "") {
  return String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSpecPrimitive(value) {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function pickIcecatValue(value, depth = 0) {
  if (depth > 4) return "";
  const primitive = normalizeSpecPrimitive(value);
  if (primitive) return primitive;
  if (Array.isArray(value)) {
    const list = value
      .map((item) => pickIcecatValue(item, depth + 1))
      .filter(Boolean)
      .slice(0, 8);
    return list.join(", ");
  }
  if (!value || typeof value !== "object") return "";
  const priorityKeys = [
    "Presentation_Value",
    "PresentationValue",
    "LocalValue",
    "Value",
    "value",
    "DisplayValue",
    "Name",
    "Label",
    "Text",
    "text",
  ];
  for (const key of priorityKeys) {
    if (value[key] !== undefined) {
      const picked = pickIcecatValue(value[key], depth + 1);
      if (picked) return picked;
    }
  }
  for (const nested of Object.values(value)) {
    const picked = pickIcecatValue(nested, depth + 1);
    if (picked) return picked;
  }
  return "";
}

function addFlatSpec(out, key, value) {
  const cleanKey = humanizeSpecKey(key);
  const cleanValue = normalizeSpecPrimitive(value);
  if (!cleanKey || !cleanValue) return;
  if (out[cleanKey]) {
    if (!out[cleanKey].includes(cleanValue)) {
      out[cleanKey] += ` | ${cleanValue}`;
    }
    return;
  }
  out[cleanKey] = cleanValue;
}

function flattenIcecatSpecs(node, out = {}, context = { count: 0 }, trail = [], depth = 0) {
  if (context.count >= 450 || depth > 8 || node == null) return out;
  const primitive = normalizeSpecPrimitive(node);
  if (primitive) {
    addFlatSpec(out, trail.join(" / "), primitive);
    context.count += 1;
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((item) => flattenIcecatSpecs(item, out, context, trail, depth + 1));
    return out;
  }
  if (typeof node !== "object") return out;

  const nameCandidate =
    pickIcecatValue(node.Name) ||
    pickIcecatValue(node.Feature) ||
    pickIcecatValue(node.FeatureName) ||
    pickIcecatValue(node.Label);
  const valueCandidate =
    pickIcecatValue(node.Presentation_Value) ||
    pickIcecatValue(node.PresentationValue) ||
    pickIcecatValue(node.Value) ||
    pickIcecatValue(node.LocalValue) ||
    pickIcecatValue(node.DisplayValue);
  if (nameCandidate && valueCandidate) {
    addFlatSpec(out, nameCandidate, valueCandidate);
    context.count += 1;
  }

  Object.entries(node).forEach(([key, value]) => {
    if (context.count >= 450) return;
    const nextTrail = trail.concat([humanizeSpecKey(key)]);
    flattenIcecatSpecs(value, out, context, nextTrail, depth + 1);
  });
  return out;
}

function parseManualSpecsString(input = "") {
  const raw = String(input || "").trim();
  if (!raw) return {};
  const segments = raw
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  const output = {};
  for (const segment of segments) {
    const colonIndex = segment.indexOf(":");
    if (colonIndex === -1) {
      throw new Error(`Invalid manual specs segment "${segment}". Use "Key: Value".`);
    }
    const key = segment.slice(0, colonIndex).trim();
    const value = segment.slice(colonIndex + 1).trim();
    if (!key || !value) {
      throw new Error(`Invalid manual specs segment "${segment}". Use "Key: Value".`);
    }
    output[key] = value;
  }
  return output;
}

async function fetchIcecatSpecs(icecatId, lang = ICECAT_LANG) {
  const normalizedId = String(icecatId || "").trim();
  if (!normalizedId) {
    const error = new Error("Icecat product ID is required.");
    error.status = 400;
    throw error;
  }
  if (!ICECAT_API_TOKEN) {
    const error = new Error("Missing ICECAT_API_TOKEN in environment variables.");
    error.status = 400;
    throw error;
  }

  const url = new URL(ICECAT_API_URL);
  url.searchParams.set("lang", lang || ICECAT_LANG);
  url.searchParams.set("shopname", ICECAT_SHOPNAME);
  url.searchParams.set("username", ICECAT_SHOPNAME);
  url.searchParams.set("icecat_id", normalizedId);
  // Keep `content` present to match Icecat JSON request docs (can be empty).
  url.searchParams.set("content", ICECAT_CONTENT_QUERY);

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "api-token": ICECAT_API_TOKEN,
      ...(ICECAT_CONTENT_TOKEN
        ? { "content-token": ICECAT_CONTENT_TOKEN, content_token: ICECAT_CONTENT_TOKEN }
        : {}),
    },
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const error = new Error(
      payload?.msg || text || `Icecat request failed with status ${response.status}`
    );
    error.status = response.status;
    throw error;
  }

  if (payload?.msg && String(payload.msg).toLowerCase() !== "ok") {
    const error = new Error(payload.msg);
    error.status = 400;
    throw error;
  }

  const dataRoot = payload?.data || payload || {};
  const data =
    dataRoot?.Product ||
    dataRoot?.product ||
    dataRoot?.Data ||
    dataRoot?.data ||
    dataRoot ||
    {};
  const general =
    data?.GeneralInfo || data?.generalInfo || data?.General || data?.general || {};
  const flattened =
    flattenIcecatSpecs(
      data?.FeaturesGroups ||
        data?.FeatureGroups ||
        data?.featureGroups ||
        data?.Features ||
        data?.features ||
        []
    ) || {};
  const fallbackSpecs = Object.keys(flattened).length
    ? flattened
    : flattenIcecatSpecs(general || data || {}) || {};
  const mapped = {
    id: String(general.IcecatId || normalizedId),
    lang: lang || ICECAT_LANG,
    shopname: ICECAT_SHOPNAME,
    title: pickIcecatValue(data?.Title) || pickIcecatValue(general?.Title) || "",
    brand: pickIcecatValue(general?.Brand) || "",
    category: pickIcecatValue(general?.Category) || "",
    productCode:
      pickIcecatValue(general?.BrandPartCode) || pickIcecatValue(general?.ProductCode) || "",
    summary:
      pickIcecatValue(data?.SummaryDescription) || pickIcecatValue(data?.MarketingText) || "",
    syncedAt: new Date().toISOString(),
    specs: fallbackSpecs,
  };
  if (typeof data === "string" && data.trim()) {
    mapped.raw = data;
  }
  const hasUsefulContent =
    !!mapped.title ||
    !!mapped.brand ||
    !!mapped.category ||
    !!mapped.summary ||
    Object.keys(mapped.specs || {}).length > 0 ||
    !!mapped.raw;
  if (!hasUsefulContent) {
    const error = new Error("Icecat returned no usable specs for this product ID.");
    error.status = 404;
    throw error;
  }
  return mapped;
}

function mergeProductSpecs(baseSpecs, body, options = {}) {
  const parsedBase = normalizeSpecsRaw(baseSpecs);
  const nextBase =
    parsedBase && typeof parsedBase === "object" && !Array.isArray(parsedBase)
      ? { ...parsedBase }
      : {};
  let next = mergeLegacySpecs(nextBase, body);
  const { manualSpecified, manualSpecs, icecatSpecified, icecatSpecs } = options;

  if (manualSpecified) {
    if (manualSpecs && Object.keys(manualSpecs).length) {
      next.manual = manualSpecs;
    } else {
      delete next.manual;
    }
  }

  if (icecatSpecified) {
    if (icecatSpecs && icecatSpecs.id) {
      next.icecat = icecatSpecs;
    } else {
      delete next.icecat;
    }
  }

  if (!next || typeof next !== "object" || Array.isArray(next)) {
    next = {};
  }
  return next;
}

function mergeLegacySpecs(specsRaw, body) {
  const hasLegacyInput = LEGACY_SPEC_KEYS.some((key) => body?.[key] !== undefined);
  if (!hasLegacyInput) return specsRaw;
  const next =
    specsRaw && typeof specsRaw === "object" && !Array.isArray(specsRaw) ? { ...specsRaw } : {};
  LEGACY_SPEC_KEYS.forEach((key) => {
    if (body[key] === undefined) return;
    const value = String(body[key] || "").trim();
    if (!value) {
      delete next[key];
      return;
    }
    next[key] = value;
  });
  return next;
}

// Stock status lives with the manual specs, where the shopping feed already reads it.
function applyAvailability(specsRaw, availability) {
  if (availability === undefined) return specsRaw;
  const next = { ...(specsRaw || {}) };
  const manual = { ...(next.manual || {}) };
  if (/^out of stock$/i.test(String(availability).trim())) manual.Availability = "Out of stock";
  else delete manual.Availability;
  next.manual = manual;
  return next;
}

function findSpecValue(specsRaw, candidates) {
  if (specsRaw == null) return "";
  if (typeof specsRaw !== "object") return "";
  const directCandidates = new Set(candidates.map((candidate) => candidate.toLowerCase()));
  const queue = [specsRaw];
  while (queue.length) {
    const current = queue.shift();
    if (Array.isArray(current)) {
      current.forEach((item) => queue.push(item));
      continue;
    }
    if (!current || typeof current !== "object") continue;
    for (const [key, value] of Object.entries(current)) {
      const keyLower = key.toLowerCase();
      if (value && typeof value === "object") {
        queue.push(value);
      }
      if (!directCandidates.has(keyLower)) continue;
      if (typeof value === "string" || typeof value === "number") return String(value);
    }
  }
  return "";
}

function extractLegacySpecs(specsRaw) {
  return {
    gpu: findSpecValue(specsRaw, ["gpu", "graphics", "graphics_card", "graphics-card"]),
    cpu: findSpecValue(specsRaw, ["cpu", "processor"]),
    ram: findSpecValue(specsRaw, ["ram", "memory"]),
    storage: findSpecValue(specsRaw, ["storage", "ssd", "hdd"]),
    display: findSpecValue(specsRaw, ["display", "screen", "panel"]),
  };
}

function mapProduct(record, type) {
  if (!record) return null;
  const company = record.brands ? mapCompany(record.brands) : null;
  const normalizedType = normalizeProductType(type || record.type);
  const specsRaw = normalizeSpecsRaw(record.specs_raw);
  const legacySpecs = extractLegacySpecs(specsRaw);
  const product = {
    id: record.id,
    type: normalizedType || type,
    companyId: record.brand_id,
    shortName: record.short_name || "",
    title: record.title,
    price: record.price == null ? null : Number(record.price),
    currency: "EGP",
    description: record.description || "",
    images: Array.isArray(record.images) ? record.images : record.images ? [record.images] : [],
    warranty: record.warranty != null ? Number(record.warranty) : 0,
    specsRaw,
    icecatId:
      specsRaw && typeof specsRaw === "object" && !Array.isArray(specsRaw)
        ? String(specsRaw?.icecat?.id || "")
        : "",
    company,
  };
  product.gpu = legacySpecs.gpu || "";
  product.cpu = legacySpecs.cpu || "";
  product.ram = legacySpecs.ram || "";
  product.storage = legacySpecs.storage || "";
  product.display = legacySpecs.display || "";
  product.available = seo.available(product);
  if (Object.hasOwn(record, "product_view_totals")) {
    product.actualViews = Number(record.product_view_totals?.view_count ?? 0);
  }
  return product;
}

function productCardData(product) {
  return {
    id: product.id,
    type: product.type,
    companyId: product.companyId,
    shortName: product.shortName,
    title: product.title,
    ...catalogCardText(product),
    facets: catalog.specFacets(product),
    searchText: catalog.productSearchText(product),
    views: calculatePublicViews(product.id, product.actualViews),
    price: product.price,
    currency: product.currency,
    description: String(product.description || "").slice(0, 420),
    images: product.images.slice(0, 1),
    warranty: product.warranty,
    available: product.available,
    ...(Number.isInteger(product.rank) ? { rank: product.rank, signal: product.signal } : {}),
    company: product.company,
    gpu: product.gpu,
    cpu: product.cpu,
    ram: product.ram,
    storage: product.storage,
    display: product.display,
  };
}

function mapUser(record) {
  if (!record) return null;
  return {
    id: record.id,
    username: record.username,
    fullName: record.full_name || "",
    role: record.admin ? "admin" : "customer",
  };
}

function mapOrder(record, hydratedItems = []) {
  if (!record) return null;
  return {
    id: record.id,
    userId: record.user_id,
    customerName: record.customer_name,
    phone: record.phone || "",
    email: record.email || "",
    address: record.delivery_address,
    status: record.status,
    notes: record.notes || "",
    governorate: record.governorate || "",
    deliveryFee: record.delivery_fee == null ? null : Number(record.delivery_fee),
    paymentMethod: record.payment_method || "",
    createdAt: record.created_at,
    items: hydratedItems,
  };
}

function filterProducts(products, filters) {
  const normalizedCategory = normalizeProductType(filters.category || filters.type || "");
  return products.filter((product) => {
    const matchesSearch = catalog.matchesSearch(product, filters.search);
    const matchesCompany = !filters.companyId || product.companyId === filters.companyId;
    const matchesCategory = !normalizedCategory || product.type === normalizedCategory;
    const matchesIds =
      !filters.ids || (Array.isArray(filters.ids) && filters.ids.includes(product.id));
    return matchesSearch && matchesCompany && matchesCategory && matchesIds;
  });
}

async function handleAuthMe(session, reply) {
  if (!session) {
    reply(200, { authenticated: false });
    return;
  }
  const data = await sb("users", {
    params: { select: "id,username,full_name,admin", id: `eq.${session.userId}` },
  });
  const record = data?.[0];
  if (!record) {
    destroySession(session.token);
    reply(200, { authenticated: false });
    return;
  }
  const user = mapUser(record);
  reply(200, { authenticated: true, user });
}

async function fetchContact() {
  const data = OLD_SUPABASE_REST_URL && OLD_SUPABASE_KEY
    ? await sbOld("contact", { params: { select: "*", id: "eq.1" } })
    : await sb("contact", { params: { select: "*", id: "eq.1" } });
  return data?.[0] || {
    sales_hotline: "01034898787",
    whatsapp: "01034898787",
    support_email: "nourelemary28@gmail.com",
    address: "القاهرة",
    availability: [],
  };
}

async function fetchProducts({ ids = [], category = "", companyId = "", includeViews = false } = {}) {
  const normalizedCategory = normalizeProductType(category);
  const params = {
    select: "id,type,brand_id,title,short_name,price,description,images,warranty,specs_raw,created_at,brands(*)" +
      (includeViews ? ",product_view_totals(view_count)" : ""),
    order: "title.asc,id.asc",
  };
  if (ids.length) {
    params.id = `in.(${ids.join(",")})`;
  }
  if (normalizedCategory) {
    params.type = `eq.${normalizedCategory}`;
  }
  if (companyId) {
    params.brand_id = `eq.${companyId}`;
  }
  const records = [];
  // Explicit pagination avoids Supabase's default row cap silently hiding products.
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let page;
    try {
      page = await sb("products", { params: { ...params, limit: pageSize, offset } });
    } catch (error) {
      if (includeViews && ["PGRST200", "42P01"].includes(error.code)) {
        return fetchProducts({ ids, category, companyId });
      }
      throw error;
    }
    records.push(...(page || []));
    if (!page || page.length < pageSize) break;
  }
  return records.map((record) => mapProduct(record, record.type)).filter(Boolean);
}

let salesCache = { at: 0, totals: new Map() };
// Units sold per product. Ordering falls back to visits when sales cannot be read.
async function fetchSales() {
  if (Date.now() - salesCache.at < 10 * 60 * 1000) return salesCache.totals;
  const totals = new Map();
  try {
    const rows = await sb("order_items", {
      params: { select: "product_id,quantity,orders!inner(status)", "orders.status": "neq.cancelled", limit: 5000 }, timeout: 4000,
    });
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row.product_id) totals.set(row.product_id, (totals.get(row.product_id) || 0) + (Number(row.quantity) || 1));
    }
  } catch (error) {
    console.warn("Sales ranking unavailable", error.code || error.status || error.name);
  }
  salesCache = { at: Date.now(), totals };
  return totals;
}

// Every storefront card, ranked by real sales, then recorded visits, then price.
async function fetchCatalogCards() {
  const [records, sales] = await Promise.all([fetchProducts({ includeViews: true }), fetchSales()]);
  const products = records.filter((product) => catalog.type(product.type));
  const sold = (product) => sales.get(product.id) || 0;
  const visits = (product) => product.actualViews || 0;
  [...products]
    .sort((a, b) => sold(b) - sold(a) || visits(b) - visits(a) || (Number(a.price) || Infinity) - (Number(b.price) || Infinity))
    .forEach((product, index) => {
      product.rank = index;
      product.signal = sold(product) ? "sold" : visits(product) ? "viewed" : "";
    });
  return products.map(productCardData);
}

let suggestionCache = { at: 0, cards: null };
async function suggest(query, lang) {
  if (!suggestionCache.cards || Date.now() - suggestionCache.at > 60 * 1000) {
    suggestionCache = { at: Date.now(), cards: await fetchCatalogCards() };
  }
  const matches = catalog.sortProducts(suggestionCache.cards.filter((product) => catalog.matchesSearch(product, query)));
  return {
    total: matches.length,
    items: matches.slice(0, 6).map((product) => ({
      title: product.cardTitle || product.title, specs: product.cardSpecs || "", price: product.price,
      url: catalog.productPath(product, lang), image: product.images?.[0] || "",
    })),
  };
}

async function hydrateOrders(records = []) {
  const orderItems = records.flatMap((order) =>
    Array.isArray(order.order_items) ? order.order_items : []
  );
  const productIds = Array.from(
    new Set(orderItems.map((item) => item.product_id).filter(Boolean))
  );
  const products = productIds.length ? await fetchProducts({ ids: productIds }) : [];
  const productMap = new Map(products.map((product) => [product.id, product]));
  return records.map((order) => {
    const items = (order.order_items || []).map((item) => ({
      productId: item.product_id,
      productTitle: item.product_title || productMap.get(item.product_id)?.title || null,
      quantity: item.quantity || 1,
      unitPrice:
        item.unit_price == null ? productMap.get(item.product_id)?.price ?? null : Number(item.unit_price),
      product: productMap.get(item.product_id) || null,
    }));
    return mapOrder(order, items);
  });
}

function requireAuth(req, res, session, { admin = false } = {}) {
  if (!session) {
    sendJSON(res, 401, { error: "Unauthorized" }, {}, req);
    return false;
  }
  if (admin && session.role !== "admin") {
    sendJSON(res, 403, { error: "Forbidden" }, {}, req);
    return false;
  }
  return true;
}

function analyticsVisitor(id) {
  if(typeof id==="string" && PRODUCT_ID_PATTERN.test(id))
    return crypto.createHash("sha256").update("nt-store:"+id.toLowerCase()).digest("hex");
}

async function handleApi(req, res, pathname, searchParams) {
  const method = req.method;
  const segments = pathname.split("/").filter(Boolean);
  const resource = segments[1] || "";
  const slug = segments[2] || "";
  const cookies = parseCookies(req.headers.cookie || "");
  const sessionId = cookies.sessionId;
  const sessionPayload = parseSessionToken(sessionId);
  const session = sessionPayload
    ? {
        userId: sessionPayload.sub,
        username: sessionPayload.username,
        role: sessionPayload.role,
        fullName: sessionPayload.fullName,
        token: sessionId,
      }
    : null;

  const reply = (status, payload, headers = {}) => sendJSON(res, status, payload, headers, req);

  try {
    if (method === "OPTIONS") {
      reply(204, {});
      return;
    }
    switch (resource) {
      case "analytics": {
        const headers={"Cache-Control":"private, no-store"};
        const origin=req.headers.origin;
        if ((req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"]!=="same-origin") ||
            (origin && ![`https://${req.headers.host}`,`http://${req.headers.host}`].includes(origin)))
          return reply(403,{error:"Same origin only"},headers);
        if(method==="GET"){
          if(!requireAuth(req,res,session,{admin:true})) return;
          const days=Number(searchParams.get("days")||30);
          if(![1,7,30,90].includes(days))return reply(400,{error:"Invalid period"},headers);
          return reply(200,await sb("rpc/nt_store_report",{method:"POST",body:{days}}),headers);
        }
        if(method!=="POST")return reply(405,{error:"Unsupported method"},headers);
        if(session?.role==="admin" || process.env.VERCEL_ENV==="preview" || /bot\b|crawler|spider|headless/i.test(req.headers["user-agent"]||""))
          return reply(204,null,headers);
        const data=await parseBody(req,{maxBytes:1024});
        const v=analyticsVisitor(data?.visitor), k=data?.kind;
        const invalid=()=>reply(400,{error:"Invalid event"},headers);
        if(!v || !["visit","view","cart","whatsapp","checkout","search"].includes(k))return invalid();
        const params={v,k};
        if(k==="view"||k==="cart"||(k==="whatsapp"&&data.product)){
          if(typeof data.product!=="string"||!PRODUCT_ID_PATTERN.test(data.product))return invalid();
          params.p=data.product;
        }
        if(k==="checkout"){
          if(typeof data.attempt!=="string"||!PRODUCT_ID_PATTERN.test(data.attempt))return invalid();
          params.a=data.attempt;
        }
        if(k==="search"){
          if(typeof data.term!=="string"||!Number.isInteger(data.matches)||data.matches<0||data.matches>100000)return invalid();
          const term=data.term.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
          if(!term||term.length>80||/@|https?:|www\.|(?:\p{Nd}[ .()+-]*){9}/iu.test(term))return reply(204,null,headers);
          params.q=term; params.n=data.matches;
        }
        await sb("rpc/nt_store_record",{method:"POST",body:params});
        return reply(204,null,headers);
      }
      case "auth": {
        const action = slug || "";
        if (action === "signup" && method === "POST") {
          const body = await parseBody(req);
          if (!body || !body.username || !body.password) {
            reply(400, { error: "Missing username or password" });
            return;
          }
          const typed = String(body.username).trim().toLowerCase();
          const username = isEmail(typed) ? typed : shop.egyptianMobile(typed);
          if (!username) {
            reply(400, { error: "Enter an Egyptian mobile number or an email address" });
            return;
          }
          if (String(body.password).length < 6) {
            reply(400, { error: "Use at least 6 characters for your password" });
            return;
          }
          const existing = await sb("users", {
            params: { select: "id", username: `eq.${username}` },
          });
          if (existing.length) {
            reply(409, { error: "There is already an account with this phone or email. Try signing in." });
            return;
          }
          const payload = {
            username,
            is_registered: true,
            admin: false,
            hashed_password: await hashPassword(body.password),
            full_name: body.fullName || "",
          };
          const created = await sb("users", {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: payload,
          });
          const record = created?.[0];
          const user = mapUser(record);
          const token = createSession(user);
          const cookie = serializeCookie("sessionId", token, {
            path: "/",
            httpOnly: true,
            sameSite: "Lax",
            maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
          });
          reply(201, user, { "Set-Cookie": cookie });
          return;
        }
        if (action === "login" && method === "POST") {
          const body = await parseBody(req);
          if (!body || !body.username || !body.password) {
            reply(400, { error: "Missing username or password" });
            return;
          }
          const record = await findUserByLogin(body.username);
          if (!await verifyPassword(body.password, record?.hashed_password)) {
            reply(401, { error: "The login details don’t match. Check them and try again." });
            return;
          }
          await upgradePassword(record, body.password);
          const user = mapUser(record);
          const token = createSession(user);
          const cookie = serializeCookie("sessionId", token, {
            path: "/",
            httpOnly: true,
            sameSite: "Lax",
            maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
          });
          reply(200, user, { "Set-Cookie": cookie });
          return;
        }
        if (action === "forgot" && method === "POST") {
          const body = await parseBody(req);
          const user = body?.username ? await findUserByLogin(body.username) : null;
          if (user && isEmail(user.username)) {
            await sendResetEmail(user).catch((error) => console.error(error.message));
          }
          // The same answer every time, so nobody can test which accounts exist.
          reply(200, { success: true });
          return;
        }
        if (action === "reset" && method === "POST") {
          const body = await parseBody(req);
          const token = readResetToken(body?.token);
          const user = token && (await sb("users", { params: { select: "id,hashed_password", id: `eq.${token.sub}` } }))?.[0];
          if (!user || passwordStamp(user) !== token.stamp) {
            reply(400, { error: "This reset link has expired or was already used. Ask for a new one." });
            return;
          }
          if (String(body.password || "").length < 6) {
            reply(400, { error: "Use at least 6 characters for your password" });
            return;
          }
          await sb("users", {
            method: "PATCH", params: { id: `eq.${user.id}` }, headers: { Prefer: "return=minimal" },
            body: { hashed_password: await hashPassword(body.password) },
          });
          reply(200, { success: true });
          return;
        }
        if (action === "logout" && method === "POST") {
          const cookie = serializeCookie("sessionId", "", {
            path: "/",
            httpOnly: true,
            sameSite: "Lax",
            maxAge: 0,
          });
          if (session?.token) destroySession(session.token);
          reply(200, { success: true }, { "Set-Cookie": cookie });
          return;
        }
        if (action === "me" && method === "GET") {
          await handleAuthMe(session, reply);
          return;
        }
        break;
      }
      case "companies": {
        if (method === "GET") {
          const brands = await sb("brands", { params: { select: "*", order: "name.asc" } });
          reply(200, brands.map(mapCompany));
          return;
        }
        if (method === "POST") {
          if (!requireAuth(req, res, session, { admin: true })) return;
          const body = await parseBody(req);
          if (!body || !body.name) {
            reply(400, { error: "Missing company name" });
            return;
          }
          const created = await sb("brands", {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: { name: body.name, description: body.description || "" },
          });
          reply(201, mapCompany(created?.[0]));
          return;
        }
        if (method === "DELETE" && slug) {
          if (!requireAuth(req, res, session, { admin: true })) return;
          await sb("products", { method: "DELETE", params: { brand_id: `eq.${slug}` } });
          await sb("brands", { method: "DELETE", params: { id: `eq.${slug}` } });
          reply(200, { success: true });
          return;
        }
        break;
      }
      case "suggest": {
        if (method !== "GET") break;
        const query = (searchParams.get("q") || "").trim().slice(0, 80);
        reply(200, query.length < 2 ? { total: 0, items: [] } : await suggest(query, searchParams.get("lang") === "ar" ? "ar" : "en"),
          { "Cache-Control": "public, max-age=60" });
        return;
      }
      case "product-views": {
        if (method !== "POST" || !slug || segments.length !== 3) break;
        await recordProductView(req, reply, slug, cookies, session);
        return;
      }
      case "products":
      case "laptops": {
        const forcedCategory = resource === "laptops" ? "laptop" : "";
        if (method === "GET" && slug) {
          const products = await fetchProducts({ ids: [slug], category: forcedCategory });
          const record = products?.[0];
          if (!record) {
            reply(404, { error: "Product not found" });
            return;
          }
          reply(200, record);
          return;
        }
        if (method === "GET") {
          const idsRaw = (searchParams.get("ids") || "")
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean);
          const category = normalizeProductType(
            searchParams.get("category") || searchParams.get("type") || forcedCategory
          );
          const companyId = searchParams.get("companyId") || "";
          const view = searchParams.get("view");
          const adminView = view === "admin";
          if (adminView && !requireAuth(req, res, session, { admin: true })) return;
          const products = await fetchProducts({
            ids: idsRaw,
            category,
            companyId,
            includeViews: adminView || view === "card",
          });
          const results = filterProducts(products, {
            search: searchParams.get("search") || "",
            companyId,
            category,
            ids: idsRaw.length ? idsRaw : null,
          });
          reply(200, view === "card" ? results.map(productCardData) : results,
            adminView ? { "Cache-Control": "no-store" } : {});
          return;
        }
        if (method === "POST") {
          if (!requireAuth(req, res, session, { admin: true })) return;
          const body = await parseBody(req);
          const incomingType = normalizeProductType(body?.category || body?.type || forcedCategory);
          if (!body || !catalog.type(incomingType) || !body.companyId || !body.title || body.price === "" || body.price == null) {
            reply(400, { error: "Missing category, companyId, title, or price" });
            return;
          }
          if (!Number.isFinite(Number(body.price)) || Number(body.price) < 0) {
            reply(400, { error: "Price must be a valid non-negative number" });
            return;
          }
          const brands = await sb("brands", { params: { select: "id", id: `eq.${body.companyId}` } });
          if (!brands.length) {
            reply(404, { error: "Brand not found" });
            return;
          }
          const images = Array.isArray(body.images)
            ? body.images.filter(Boolean)
            : typeof body.images === "string" && body.images
            ? body.images.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
            : [];
          const rawSpecsInput = body.specsRaw ?? body.specs_raw;
          let specsRaw = null;
          if (rawSpecsInput !== undefined && String(rawSpecsInput).trim() !== "") {
            specsRaw = normalizeSpecsRaw(rawSpecsInput);
            if (specsRaw == null) {
              reply(400, { error: "Invalid specsRaw JSON payload" });
              return;
            }
          }
          const manualRaw = body.manualSpecs;
          const manualSpecified = manualRaw !== undefined;
          let manualSpecs = null;
          if (manualSpecified) {
            try {
              manualSpecs = String(manualRaw || "").trim()
                ? parseManualSpecsString(manualRaw)
                : {};
            } catch (error) {
              reply(400, { error: error.message });
              return;
            }
          }
          const icecatInputRaw = body.icecatId ?? body.icecat_id;
          const icecatSpecified =
            icecatInputRaw !== undefined && String(icecatInputRaw || "").trim() !== "";
          const icecatId = String(icecatInputRaw || "").trim();
          let icecatSpecs = null;
          if (icecatSpecified && icecatId) {
            console.log("[icecat] sync create request", { icecatId, shopname: ICECAT_SHOPNAME });
            try {
              icecatSpecs = await fetchIcecatSpecs(icecatId);
              console.log("[icecat] sync create success", {
                icecatId,
                specCount: Object.keys(icecatSpecs?.specs || {}).length,
                title: icecatSpecs?.title || "",
              });
            } catch (error) {
              console.error("[icecat] sync create failed", { icecatId, message: error.message });
              reply(error.status || 400, { error: `Icecat sync failed: ${error.message}` });
              return;
            }
          }
          specsRaw = mergeProductSpecs(specsRaw, body, {
            manualSpecified,
            manualSpecs,
            icecatSpecified,
            icecatSpecs,
          });
          specsRaw = applyAvailability(specsRaw, body.availability);
          const payload = {
            type: incomingType,
            brand_id: body.companyId,
            short_name: body.shortName || "",
            title: body.title,
            price: Number(body.price),
            description: body.description || "",
            warranty: body.warranty != null ? Number(body.warranty) : 0,
            images,
            specs_raw: specsRaw || {},
          };
          const created = await sb("products", {
            method: "POST",
            headers: { Prefer: "return=representation" },
            body: payload,
          });
          const productRecord = created?.[0];
          if (!productRecord) {
            reply(500, { error: "Failed to create product" });
            return;
          }
          const hydrated = await sb("products", {
            params: {
              select:
                "id,type,brand_id,title,short_name,price,description,images,warranty,specs_raw,created_at,brands(*)",
              id: `eq.${productRecord.id}`,
            },
          });
          reply(201, mapProduct(hydrated?.[0], incomingType));
          return;
        }
        if (method === "PATCH" && slug) {
          if (!requireAuth(req, res, session, { admin: true })) return;
          const body = await parseBody(req);
          if (!body) {
            reply(400, { error: "Missing payload" });
            return;
          }
          const current = await sb("products", {
            params: { select: "id,type,specs_raw", id: `eq.${slug}` },
          });
          if (!current.length) {
            reply(404, { error: "Product not found" });
            return;
          }
          const existingType = normalizeProductType(current[0].type);
          const nextType = normalizeProductType(body.category || body.type || existingType);
          if (nextType && existingType !== nextType) {
            reply(400, { error: "Category changes require creating a new product." });
            return;
          }
          const payload = {
            brand_id: body.companyId,
            short_name: body.shortName,
            title: body.title,
            price: body.price != null && body.price !== "" ? Number(body.price) : undefined,
            description: body.description,
            warranty: body.warranty != null ? Number(body.warranty) : undefined,
            images: Array.isArray(body.images)
              ? body.images.filter(Boolean)
              : typeof body.images === "string" && body.images
              ? body.images.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean)
              : undefined,
          };
          if (payload.price !== undefined && (!Number.isFinite(payload.price) || payload.price < 0)) {
            reply(400, { error: "Price must be a valid non-negative number" });
            return;
          }
          const rawSpecsInput = body.specsRaw ?? body.specs_raw;
          const hasSpecsRawInput = rawSpecsInput !== undefined;
          const manualRaw = body.manualSpecs;
          const manualSpecified = manualRaw !== undefined;
          let manualSpecs = null;
          if (manualSpecified) {
            try {
              manualSpecs = String(manualRaw || "").trim()
                ? parseManualSpecsString(manualRaw)
                : {};
            } catch (error) {
              reply(400, { error: error.message });
              return;
            }
          }
          const icecatInputRaw = body.icecatId ?? body.icecat_id;
          const icecatSpecified =
            icecatInputRaw !== undefined && String(icecatInputRaw || "").trim() !== "";
          const icecatId = String(icecatInputRaw || "").trim();
          let icecatSpecs = null;
          if (icecatSpecified && icecatId) {
            console.log("[icecat] sync patch request", { productId: slug, icecatId, shopname: ICECAT_SHOPNAME });
            try {
              icecatSpecs = await fetchIcecatSpecs(icecatId);
              console.log("[icecat] sync patch success", {
                productId: slug,
                icecatId,
                specCount: Object.keys(icecatSpecs?.specs || {}).length,
                title: icecatSpecs?.title || "",
              });
            } catch (error) {
              console.error("[icecat] sync patch failed", {
                productId: slug,
                icecatId,
                message: error.message,
              });
              reply(error.status || 400, { error: `Icecat sync failed: ${error.message}` });
              return;
            }
          }
          if (
            hasSpecsRawInput ||
            LEGACY_SPEC_KEYS.some((key) => body[key] !== undefined) ||
            manualSpecified ||
            icecatSpecified
          ) {
            let nextSpecs = hasSpecsRawInput
              ? String(rawSpecsInput).trim() === ""
                ? {}
                : normalizeSpecsRaw(rawSpecsInput)
              : normalizeSpecsRaw(current[0].specs_raw) || {};
            if (hasSpecsRawInput && nextSpecs == null) {
              reply(400, { error: "Invalid specsRaw JSON payload" });
              return;
            }
            nextSpecs = mergeProductSpecs(nextSpecs, body, {
              manualSpecified,
              manualSpecs,
              icecatSpecified,
              icecatSpecs,
            });
            payload.specs_raw = nextSpecs || {};
          }
          if (body.availability !== undefined || manualSpecified) {
            const before = normalizeSpecsRaw(current[0].specs_raw)?.manual?.Availability;
            payload.specs_raw = applyAvailability(payload.specs_raw || normalizeSpecsRaw(current[0].specs_raw), body.availability ?? before);
          }
          Object.keys(payload).forEach((key) => payload[key] === undefined && delete payload[key]);
          if (payload.brand_id) {
            const brands = await sb("brands", { params: { select: "id", id: `eq.${payload.brand_id}` } });
            if (!brands.length) {
              reply(404, { error: "Brand not found" });
              return;
            }
          }
          await sb("products", {
            method: "PATCH",
            params: { id: `eq.${slug}` },
            headers: { Prefer: "return=representation" },
            body: payload,
          });
          const hydrated = await sb("products", {
            params: {
              select:
                "id,type,brand_id,title,short_name,price,description,images,warranty,specs_raw,created_at,brands(*)",
              id: `eq.${slug}`,
            },
          });
          if (!hydrated.length) {
            reply(404, { error: "Product not found" });
            return;
          }
          reply(200, mapProduct(hydrated?.[0], existingType));
          return;
        }
        if (method === "DELETE" && slug) {
          if (!requireAuth(req, res, session, { admin: true })) return;
          let removed;
          try {
            // Image URLs can be shared by multiple listings. Remove only the catalog row.
            removed = await sb("products", {
              method: "DELETE",
              params: { select: "id", id: `eq.${slug}`, type: forcedCategory ? `eq.${forcedCategory}` : undefined },
              headers: { Prefer: "return=representation" },
            });
          } catch (error) {
            if (error.code === "23503") {
              reply(409, { error: "This listing is still linked to another database record." });
              return;
            }
            throw error;
          }
          if (!removed?.length) {
            reply(404, { error: "Product not found" });
            return;
          }
          reply(200, { success: true });
          return;
        }
        break;
      }
      case "reviews": {
        const table = "nt_preview_reviews";
        const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
        const noCache = {"Cache-Control":"private, no-store"};
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
          return reply(403, {error:"Invalid origin"});
        if (method === "GET" && slug === "pending") {
          if (!requireAuth(req,res,session,{admin:true})) return;
          const rows = await sb(table,{params:{select:"id,product_id,rating,comment,created_at,public_name",status:"eq.pending",order:"created_at.asc",limit:100}});
          return reply(200,rows,noCache);
        }
        if (!uuid.test(slug)) return reply(400,{error:"Invalid ID"});
        if (method === "GET") {
          const rows = await approvedReviews(slug);
          return reply(200,rows,noCache);
        }
        if (method === "POST") {
          if (!requireAuth(req,res,session)) return;
          const body=await parseBody(req);
          const public_name = typeof body?.publicName === "string" ? body.publicName.trim() || null : null;
          if (public_name && (public_name.length > 99 || /[@<>\r\n]|https?:/i.test(public_name)))
            return reply(400,{error:"Invalid public name"});
          const rating=body?.rating, comment=typeof body?.comment==="string"?body.comment.trim():"";
          if (!Number.isInteger(rating)||rating<1||rating>5||comment.length<3||comment.length>1000)
            return reply(400,{error:"Invalid review"});
          const products=await sb("products",{params:{select:"id",id:"eq."+slug}});
          if(!products.length)return reply(404,{error:"Unknown product"});
          const result=await sb(table,{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},
            params:{on_conflict:"product_id,user_id",select:"id"},body:{product_id:slug,user_id:session.userId,rating,comment,public_name}});
          return result?.length?reply(201,{pending:true}):reply(409,{error:"Already reviewed"});
        }
        if(method==="PATCH"){
          if(!requireAuth(req,res,session,{admin:true}))return;
          const status=(await parseBody(req))?.status;
          if(!["approved","rejected"].includes(status))return reply(400,{error:"Invalid status"});
          const result=await sb(table,{method:"PATCH",params:{id:"eq."+slug,status:"eq.pending",select:"id"},headers:{Prefer:"return=representation"},body:{status}});
          return result?.length?reply(200,{status}):reply(409,{error:"Already moderated"});
        }
        return reply(405,{error:"Unsupported method"});
      }
      case "orders": {
        if (method === "GET") {
          if (!requireAuth(req, res, session)) return;
          const params = {
            select: "*,order_items(*)",
            order: "created_at.desc",
          };
          if (session.role !== "admin") {
            params.user_id = `eq.${session.userId}`;
          }
          const statusFilter = searchParams.get("status");
          if (statusFilter) {
            params.status = `eq.${statusFilter}`;
          }
          const records = await sb("orders", { params });
          const hydrated = await hydrateOrders(records);
          reply(200, hydrated);
          return;
        }
        if (method === "POST") {
          const body = await parseBody(req);
          const items = Array.isArray(body?.items)
            ? body.items
            : body?.productId || body?.laptopId
            ? [
                {
                  productId: body.productId || body.laptopId,
                  quantity: body.quantity != null ? Number(body.quantity) : 1,
                },
              ]
            : [];
          const customerName = String(
            body?.customerName || session?.fullName || session?.username || ""
          ).trim();
          const customerEmail = String(body?.email || "").trim().toLowerCase();
          const phone = shop.egyptianMobile(body?.phone);
          const address = String(body?.address || "").trim();
          if (!body || !items.length || !customerName || !address) {
            reply(400, { error: "Missing items, name, or address" });
            return;
          }
          if (!phone) {
            reply(400, { error: "Enter an Egyptian mobile number, like 01012345678" });
            return;
          }
          if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
            reply(400, { error: "Enter a valid email address, or leave it empty" });
            return;
          }
          const governorate = String(body.governorate || "");
          const deliveryFee = shop.deliveryFee(governorate);
          const payment = shop.payment(body.paymentMethod);
          if (deliveryFee === null) {
            reply(400, { error: "Choose your governorate" });
            return;
          }
          if (!payment) {
            reply(400, { error: "Choose how you want to pay" });
            return;
          }
          const productIds = Array.from(
            new Set(
              items
                .map((item) => item.productId || item.id)
                .map((id) => String(id || "").trim())
                .filter(Boolean)
            )
          );
          if (!productIds.length) {
            reply(400, { error: "Missing product IDs" });
            return;
          }
          const products = await fetchProducts({ ids: productIds });
          if (products.length !== productIds.length) {
            reply(404, { error: "One or more products were not found" });
            return;
          }
          const missing = products.find((product) => !product.available);
          if (missing) {
            reply(409, { error: `${missing.shortName || missing.title} is out of stock. Remove it to continue.` });
            return;
          }
          const orderPayload = {
            user_id: session?.userId || null,
            customer_name: customerName,
            delivery_address: `${governorate} — ${address}`,
            email: customerEmail,
            phone,
            notes: String(body.notes || "").trim(),
          };
          const deliveryPayload = { governorate, delivery_fee: deliveryFee, payment_method: payment.id };
          let orderRecord = null;
          try {
            const createOrder = (payload) => sb("orders", {
              method: "POST",
              headers: { Prefer: "return=representation" },
              body: payload,
            });
            const createdOrder = await createOrder({ ...orderPayload, ...deliveryPayload }).catch((error) => {
              // Before the delivery migration is applied, keep the choices readable in the notes.
              if (!["PGRST204", "42703"].includes(error.code)) throw error;
              return createOrder({ ...orderPayload, notes: [orderPayload.notes, `Payment: ${payment.en}. Delivery fee: EGP ${deliveryFee}.`].filter(Boolean).join("\n") });
            });
            orderRecord = createdOrder?.[0];
            if (!orderRecord) throw new Error("Failed to create order");

            const productsById = new Map(products.map((product) => [product.id, product]));
            const orderItemsPayload = items.map((item) => {
              const productId = item.productId || item.id;
              return {
                order_id: orderRecord.id,
                product_id: productId,
                quantity: item.quantity != null ? Math.max(1, Number(item.quantity)) : 1,
                unit_price: productsById.get(productId)?.price ?? null,
              };
            });
            await sb("order_items", {
              method: "POST",
              headers: { Prefer: "return=representation" },
              body: orderItemsPayload,
            });

            const hydrated = await sb("orders", {
              params: {
                select: "*,order_items(*)",
                id: `eq.${orderRecord.id}`,
              },
            });
            const hydratedOrders = await hydrateOrders(hydrated);
            const order = hydratedOrders?.[0];
            if (!order) throw new Error("Failed to load the completed order");
            Object.assign(order, { governorate, deliveryFee, paymentMethod: payment.id });

            let confirmationEmailSent = false;
            try {
              confirmationEmailSent = await sendOrderConfirmationEmail(order);
            } catch (error) {
              console.error(`Could not send confirmation email for order ${order.id}:`, error.message);
            }
            let notificationEmailSent = false;
            try {
              notificationEmailSent = await sendOrderNotificationEmail(order);
            } catch (error) {
              console.error(`Could not send staff notification for order ${order.id}:`, error.message);
            }
            // Only a persisted order can close a checkout. Tracking failure must never undo it.
            const visitor=analyticsVisitor(body.analytics?.visitor);
            const attempt=body.analytics?.attempt;
            if(visitor && typeof attempt==="string" && PRODUCT_ID_PATTERN.test(attempt) && session?.role!=="admin" && process.env.VERCEL_ENV!=="preview"){
              try {
                await sb("rpc/nt_store_record",{method:"POST",body:{v:visitor,k:"ordered",a:attempt},timeout:1500});
              } catch { console.warn("Checkout analytics unavailable"); }
            }
            reply(201, { ...order, confirmationEmailSent, notificationEmailSent });
          } catch (error) {
            if (orderRecord?.id) {
              try {
                await sb("order_items", {
                  method: "DELETE",
                  params: { order_id: `eq.${orderRecord.id}` },
                });
                await sb("orders", { method: "DELETE", params: { id: `eq.${orderRecord.id}` } });
              } catch (cleanupError) {
                console.error(`Could not clean up incomplete order ${orderRecord.id}:`, cleanupError.message);
              }
            }
            throw error;
          }
          return;
        }
        if (method === "PATCH" && slug) {
          if (!requireAuth(req, res, session, { admin: true })) return;
          const body = await parseBody(req);
          if (!body || !body.status) {
            reply(400, { error: "Missing status update" });
            return;
          }
          await sb("orders", {
            method: "PATCH",
            params: { id: `eq.${slug}` },
            headers: { Prefer: "return=representation" },
            body: { status: body.status },
          });
          const hydrated = await sb("orders", {
            params: { select: "*,order_items(*)", id: `eq.${slug}` },
          });
          if (!hydrated.length) {
            reply(404, { error: "Order not found" });
            return;
          }
          const hydratedOrders = await hydrateOrders(hydrated);
          reply(200, hydratedOrders?.[0] || null);
          return;
        }
        break;
      }
      case "users": {
        if (!requireAuth(req, res, session, { admin: true })) return;
        if (method === "GET") {
          const users = await sb("users", {
            params: { select: "id,username,full_name,admin" },
          });
          reply(200, users.map(mapUser));
          return;
        }
        if (method === "POST" && slug && segments[3] === "reset-link") {
          const user = (await sb("users", { params: { select: "id,admin,hashed_password", id: `eq.${slug}` } }))?.[0];
          if (!user || user.admin) {
            reply(user ? 403 : 404, { error: user ? "Admin accounts are protected" : "User not found" });
            return;
          }
          reply(200, { url: resetLink(user) }, { "Cache-Control": "no-store" });
          return;
        }
        if (method === "DELETE" && slug) {
          await sb("users", { method: "DELETE", params: { id: `eq.${slug}` } });
          destroySessionsForUser(slug);
          reply(200, { success: true });
          return;
        }
        break;
      }
      case "contact": {
        if (method === "GET") {
          const record = await fetchContact();
          reply(200, {
            salesHotline: record.sales_hotline || "",
            whatsapp: record.whatsapp || "",
            supportEmail: record.support_email || "",
            address: record.address || "",
            availability: record.availability || [],
            readOnly: Boolean(OLD_SUPABASE_REST_URL && OLD_SUPABASE_KEY),
          });
          return;
        }
        if (method === "PUT") {
          if (!requireAuth(req, res, session, { admin: true })) return;
          if (OLD_SUPABASE_REST_URL && OLD_SUPABASE_KEY) {
            reply(409, { error: "Contact details are loaded read-only from the old database." });
            return;
          }
          const body = await parseBody(req);
          const payload = {
            sales_hotline: body.salesHotline || "",
            whatsapp: body.whatsapp || "",
            support_email: body.supportEmail || "",
            address: body.address || "",
            availability: Array.isArray(body.availability)
              ? body.availability
              : typeof body.availability === "string"
              ? body.availability.split("\n").map((line) => line.trim()).filter(Boolean)
              : [],
          };
          await sb("contact", {
            method: "PATCH",
            params: { id: "eq.1" },
            headers: { Prefer: "return=representation" },
            body: payload,
          });
          const updated = await fetchContact();
          reply(200, {
            salesHotline: updated.sales_hotline || "",
            whatsapp: updated.whatsapp || "",
            supportEmail: updated.support_email || "",
            address: updated.address || "",
            availability: updated.availability || [],
          });
          return;
        }
        break;
      }
      case "uploads": {
        if (!requireAuth(req, res, session, { admin: true })) return;
        if (method === "POST") {
          const body = await parseBody(req, { maxBytes: 3 * 1024 * 1024 });
          if (!body || !body.data) {
            reply(400, { error: "Missing base64 data" });
            return;
          }
          let mime = "";
          let base64Payload = "";
          if (body.data.startsWith("data:")) {
            const match = body.data.match(/^data:([^;]+);base64,(.+)$/);
            if (!match) {
              reply(400, { error: "Invalid data URI format" });
              return;
            }
            mime = match[1];
            base64Payload = match[2];
          } else {
            base64Payload = body.data;
          }
          if (!base64Payload) {
            reply(400, { error: "Empty image payload" });
            return;
          }
          let extension = "";
          if (body.filename && body.filename.includes(".")) {
            extension = path.extname(body.filename).toLowerCase();
          } else if (mime) {
            const subtype = mime.split("/")[1];
            extension = subtype ? `.${subtype.replace(/[^\w]/g, "")}` : "";
          }
          if (!extension) extension = ".png";
          const allowed = new Set([".png", ".jpg", ".jpeg", ".webp"]);
          if (!allowed.has(extension)) {
            reply(400, { error: "Unsupported image type" });
            return;
          }
          const safeBase = sanitizeFilename(body.filename || `upload${extension}`);
          const baseName = safeBase.endsWith(extension)
            ? safeBase.slice(0, -extension.length)
            : safeBase;
          const finalName = `${Date.now()}-${baseName || "upload"}${extension}`;
          const url = await storeImage(finalName, base64Payload, mime);
          reply(201, { url });
          return;
        }
        break;
      }
      default:
        break;
    }
  } catch (error) {
    const status = error.status && Number.isInteger(error.status) ? error.status : 500;
    reply(status, { error: error.message || "Internal Server Error" });
    return;
  }

  reply(404, { error: "Not Found" });
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function staticCacheControl(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  if ([".webp", ".avif", ".svg", ".woff2"].includes(extension)) {
    return "public, max-age=604800, stale-while-revalidate=86400";
  }
  if ([".css", ".js"].includes(extension)) {
    return "public, max-age=3600, stale-while-revalidate=86400";
  }
  if ([".png", ".jpg", ".jpeg", ".ico"].includes(extension)) {
    return "public, max-age=86400, stale-while-revalidate=604800";
  }
  return "public, max-age=0, must-revalidate";
}

async function serveStatic(res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname);
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
  } catch (error) {
    if (pathname === "/") {
      filePath = path.join(PUBLIC_DIR, "index.html");
    } else {
      throw error;
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = CONTENT_TYPES[ext] || "application/octet-stream";
  const raw = await fs.readFile(filePath);
  const content = ext === ".html" ? applyShell(raw.toString("utf8")) : raw;
  res.writeHead(200, {
    "Content-Type": contentType,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": staticCacheControl(filePath),
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  const { pathname, query } = parse(req.url);
  const searchParams = new URLSearchParams(query || "");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (pathname.startsWith("/api/") || /^\/(admin|account|cart|checkout|login|signup|forgot-password|reset-password)\.html$/.test(pathname)) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
  }
  const lang = pathname === '/ar' || pathname.startsWith('/ar/') || (!pathname.startsWith('/en/') && searchParams.get('lang')==='ar') ? 'ar':'en';
  const redirect = dest => {
    searchParams.delete('lang');
    res.writeHead(301,{Location:dest+(searchParams.size?'?'+searchParams:'')});res.end();
  };
  if(req.headers.host?.toLowerCase()==='www.nourtecheg.com' && ['GET','HEAD'].includes(req.method) && !pathname.startsWith('/api/')){
    res.writeHead(301,{Location:SITE_URL+pathname+(query?'?'+query:'')});res.end();return;
  }
  if(pathname==='/en'||pathname==='/en/'||pathname==='/ar/'||(pathname==='/'&&lang==='ar'))return redirect(discovery.home(lang));
  if (pathname === "/" || pathname==='/ar') {
    try { await serveHomePage(res,lang); }
    catch (error) {
      console.error("Failed to render catalog", error.message);
      res.setHeader("Retry-After", "60");
      sendText(res, 503, "Catalog temporarily unavailable. Please try again shortly.");
    }
    return;
  }
  if (pathname === "/index.html") {
    res.writeHead(301, { Location: query ? `/?${query}` : "/" });
    res.end();
    return;
  }
  if (pathname === "/sitemap.xml") {
    try {
      await serveSitemap(res);
    } catch (error) {
      console.error("Failed to generate sitemap", error.message);
      res.setHeader("Retry-After", "60");
      sendText(res, 503, "Unable to generate sitemap");
    }
    return;
  }
  if (pathname === "/merchant-feed.xml") {
    try {
      await serveMerchantFeed(res);
    } catch (error) {
      console.error("Failed to generate Merchant Center feed", error.message);
      res.setHeader("Retry-After", "60");
      sendText(res, 503, "Unable to generate product feed");
    }
    return;
  }
  if (/^\/(ar|en)\//.test(pathname)) {
    try {
      const match=pathname.match(/^\/(ar|en)\/product\/[a-z0-9-]+-([0-9a-f-]{36})$/i);
      if(match)await serveProductPage(res,match[2],lang,pathname,query);
      else await serveCategoryPage(res,searchParams,lang,pathname);
    } catch(error){console.error('Localized page',error.message);res.setHeader('Retry-After','60');sendText(res,503,'Temporarily unavailable');}
    return;
  }
  if (pathname === "/laptop.html") {
    try {
      await serveProductPage(res, searchParams.get("id"),lang,pathname,query);
    } catch (error) {
      console.error("Failed to render product SEO page", error.message);
      res.setHeader("Retry-After", "60");
      sendText(res, 503, "Unable to load product");
    }
    return;
  }
  if (pathname === "/category.html") {
    const type=catalog.category(searchParams.get("type"));
    searchParams.delete('type');
    return redirect(catalog.url(type,lang));
  }
  if (pathname.startsWith("/api/")) {
    await handleApi(req, res, pathname, searchParams);
    return;
  }
  try {
    const normalized = pathname === "/" ? "/" : path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
    await serveStatic(res, normalized);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendText(res, 404, "Not Found");
    } else {
      sendText(res, 500, "Internal Server Error");
    }
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

module.exports = server;
