// A read-only local fixture backend: never loads .env or contacts production.
const http = require('node:http');
const { products: baseProducts } = require('./fixtures');
const products = [...baseProducts, {
  id: '55555555-5555-4555-8555-555555555555', type: 'hdd', title: 'Fixture external hard drive',
  price: 3500, images: ['/hero-hardware-studio.webp'], brands: { id: 'drive-brand', name: 'Drive Brand' },
  specs_raw: { manual: { Capacity: '4 TB', Interface: 'USB 3.2' } },
}];
const backend = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && url.pathname === '/rest/v1/rpc/record_product_view') {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { p_product_id } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const count = products.some(product => product.id === p_product_id) ? 0 : null;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(count));
    } catch {
      res.writeHead(400);
      res.end();
    }
    return;
  }
  if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
  let data = [];
  if (url.pathname === '/rest/v1/products') {
    data = products;
    if (url.searchParams.has('id')) data = data.filter(p => url.searchParams.get('id').includes(p.id));
    if (url.searchParams.has('type')) data = data.filter(p => `eq.${p.type}` === url.searchParams.get('type'));
    const offset = Number(url.searchParams.get('offset') || 0);
    data = data.slice(offset, offset + Number(url.searchParams.get('limit') || 500));
    if (url.searchParams.get('select')?.includes('product_view_totals')) {
      data = data.map(product => ({ ...product, product_view_totals: null }));
    }
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
});
backend.listen(0, '127.0.0.1', () => {
  process.env.NODE_ENV = 'test';
  process.env.SUPABASE_URL = `http://127.0.0.1:${backend.address().port}`;
  process.env.SUPABASE_SERVICE_KEY = 'test-only';
  process.env.SESSION_SECRET = 'test-only';
  process.env.OLD_SUPABASE_URL = '';
  process.env.OLD_SUPABASE_SERVICE_KEY = '';
  require('../server').listen(Number(process.env.TEST_PORT || 3100), '127.0.0.1');
});
