# Nour Tech

Nour Tech is a lightweight Node.js storefront backed by Supabase. It supports a multi-category product catalog, product specifications from manual data and Icecat, cart-based ordering, customer accounts, and an admin dashboard.

## Local setup

1. Install Node.js 22 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in your own credentials.
4. Run the migrations in `migrations/` against the Supabase project.
5. Start the server with `npm start` and open `http://localhost:3000`.

Do not commit `.env` files or service-role keys. If a service key is exposed, rotate it from the Supabase dashboard rather than only deleting it from the repository.

## Environment variables

- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_SERVICE_KEY`: Server-only service-role key. Never expose it to browser code.
- `SUPABASE_STORAGE_BUCKET`: Public bucket used for product images.
- `OLD_SUPABASE_URL`: Optional legacy Supabase project used only to read contact details.
- `OLD_SUPABASE_SERVICE_KEY`: Server-only key for the legacy contact source.
- `SESSION_SECRET`: Long random value used to sign login cookies. Set the same value on every deployment instance.
- `ICECAT_API_TOKEN`: Icecat API token.
- `ICECAT_CONTENT_TOKEN`: Icecat content token, when required by the account.
- `ICECAT_SHOPNAME`: Icecat shop or username value.
- `ICECAT_API_URL`: Optional Icecat endpoint override.
- `ICECAT_LANG`: Optional language code; defaults to `EN`.
- `RESEND_API_KEY`: API key used to send order-confirmation emails through Resend.
- `ORDER_EMAIL_FROM`: A verified sender address, for example `Nour Tech <orders@nourtecheg.com>`.
- `ORDER_EMAIL_REPLY_TO`: Support email customers can reply to; defaults to Nour Tech support.

## Data model

Products are stored in one `products` table and differentiated by `type`. Shared listing fields live directly on the product, while flexible manual, Icecat, and imported specifications live in `specs_raw` as JSONB. Brands, users, contact details, orders, and order items use their own tables.

The storefront displays prices in EGP. Set a product to **Out of stock** in the admin listing editor to keep its page but stop orders; the status is stored in `specs_raw.manual.Availability` and also feeds Google Merchant Center.

Apply [the delivery choices migration](migrations/20261223_add_order_delivery_choices.sql) to store each order's governorate, delivery fee and payment method in their own columns. Until it is applied, the payment method and fee are saved in the order notes. Delivery fees and payment methods are set in `public/shop-config.js`.

The homepage and default catalog order rank products by units sold, then recorded visits, then price. Orders retain the product title and unit price when submitted. Apply [the order history migration](migrations/20261206_preserve_order_items_on_product_removal.sql) to the active Supabase database before deploying the listing removal change. It backfills historical titles and lets a product be removed without deleting its order items.

Apply [the product views migration](migrations/20261206200000_add_product_views.sql) to enable view tracking. A visible product page counts at most once per browser cookie per 24 hours, excluding signed-in admins. The public Views number combines a fixed per-product starting value of 1,000 to 5,000 and seven times the recorded count. The tiles, product pages, and product meta descriptions use the same calculation. The admin dashboard displays the recorded total.

## Development

- API endpoints live under `/api`.
- Static pages and browser scripts live under `public/`. The shared header and footer live in `lib/shell.js` and are inserted by the server.
- Storefront styles live in `public/shop.css`, built on one set of colours and sizes at the top of the file. The admin dashboard uses `styles.css` and `admin.css`.
- Admin routes are enforced by the server, not only hidden in the interface.
- The legacy `data/data.json` file is not used by the runtime.
- Run `npm test` for unit and HTTP integration tests. Fixtures replace database access; tests do not load `.env` or use production data.
- Run `npx playwright install chromium` once, then `npm run test:browser` for desktop and mobile browser integration tests. To use an existing Chrome installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chrome`.
- Run `npm run test:all` for both suites. GitHub Actions runs both on pushes and pull requests.
- Browser coverage includes search/filtering, keyboard product navigation, add-to-cart, corrupt storage, JavaScript-disabled pages, reduced motion, mobile layout, and Arabic mode.
- SEO rendering helpers live in `lib/seo.js`. The site must run through `server.js` (including on Vercel) to get server-rendered catalog content and indexing headers.
- See [search and AI discoverability](docs/discoverability.md) for implementation details and the account setup needed after deployment.
