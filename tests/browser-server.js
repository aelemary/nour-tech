// A read-only local fixture backend: never loads .env or contacts production.
const http = require('node:http');
const { products } = require('./fixtures');
const backend = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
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
