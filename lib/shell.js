const shop = require("../public/shop-config");

// The one header and footer. server.js places them into every storefront page.
const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const whatsapp = icon("M12 3.2a8.8 8.8 0 0 0-7.6 13.2L3.2 20.8l4.5-1.2A8.8 8.8 0 1 0 12 3.2zM8.9 7.8c.5 0 .8.2 1 .8l.5 1.2c.1.4 0 .7-.2 1l-.6.7c.7 1.3 1.6 2.2 2.9 2.8l.7-.8c.3-.3.6-.4 1-.2l1.3.6c.5.2.7.5.6 1-.2 1.2-1.2 1.9-2.3 1.8-3.4-.5-6.1-3.200-6.6-6.500-.1-1.200.700-2.200 1.700-2.400z");
const facebook = icon("M13.500 22v-8h2.700l.4-3.100h-3.100V8.900c0-.9.3-1.500 1.600-1.500h1.700V4.600c-.3 0-1.300-.1-2.400-.1-2.400 0-4 1.500-4 4.100v2.300H7.700V14h2.700v8h3.100z");
const instagram = '<svg viewBox="0 0 24 24" class="is-line" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.500 6.500h.01"/></svg>';

const header = `<a class="skip-link" href="#main-content">Skip to content</a>
    <header class="store-header">
      <div class="store-header-main">
        <a class="logo" href="/" aria-label="Nour Tech home"><img src="/data/nour-tech-logo-20260912.webp" width="1086" height="362" alt="Nour Tech" class="logo-mark" /></a>
        <form id="header-search" class="header-search" role="search" action="/category.html" method="get">
          <input type="search" name="search" placeholder="What are you looking for?" aria-label="Search products" autocomplete="off" />
          <button type="submit">Search</button>
        </form>
        <div class="store-header-actions">
          <a href="/account.html" id="nav-account" class="header-action" data-requires-auth="true" aria-label="My account"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 6 0 0 1 16 0v2"/></svg><span>My account</span></a>
          <a href="/cart.html" class="header-action cart-link" aria-label="Cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h3l3 13h11l3-10H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m10 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0"/></svg><span class="header-action-label">Cart</span><span id="cart-count" class="cart-count">0</span></a>
          <button class="nav-toggle" type="button" aria-label="Toggle menu" aria-expanded="false" aria-controls="site-nav">Menu</button>
        </div>
      </div>
      <nav id="site-nav" class="store-nav" aria-label="Main">
        <a href="/">Home</a>
        <a href="/category.html?type=laptop">Laptops</a>
        <a href="/category.html?type=components">Components</a>
        <a href="/category.html?type=monitor">Monitors</a>
        <a href="/category.html">All products</a>
        <a href="/contact.html">Contact</a>
        <a href="/admin.html" data-requires-role="admin">Admin</a>
        <span id="nav-user" class="nav-user" hidden></span>
        <details class="nav-account-menu">
          <summary>Account</summary>
          <div class="nav-account-links">
            <a href="/account.html" data-nav-orders hidden>My orders</a>
            <a href="/login.html" id="nav-auth">Login</a>
            <a href="/signup.html" id="nav-signup">Sign Up</a>
          </div>
        </details>
      </nav>
    </header>`;

const footer = `<footer class="store-footer">
      <div class="footer-main">
        <div class="footer-brand">
          <a href="/" aria-label="Nour Tech home"><img src="/data/nour-tech-logo-20260912.webp" width="1086" height="362" alt="Nour Tech" class="footer-logo" loading="lazy" decoding="async" /></a>
          <p>Laptops and components backed by detailed specifications and personal support.</p>
          <div class="footer-socials">
            <a href="https://www.facebook.com/share/1BJq8qdpZs/" aria-label="Follow Nour Tech on Facebook" target="_blank" rel="noopener noreferrer">${facebook}</a>
            <a href="https://www.instagram.com/nour_tech.1/" aria-label="Follow Nour Tech on Instagram" target="_blank" rel="noopener noreferrer">${instagram}</a>
          </div>
        </div>
        <nav class="footer-links" aria-label="Shop">
          <strong>Shop</strong>
          <a href="/category.html?type=laptop">Laptops</a>
          <a href="/category.html?type=components">Components</a>
          <a href="/category.html?type=monitor">Monitors</a>
          <a href="/category.html">All products</a>
          <a href="/#buying-guide">Buying guide</a>
        </nav>
        <nav class="footer-links" aria-label="Support">
          <strong>Support</strong>
          <a href="/contact.html">Contact us</a>
          <a href="/shipping-returns.html">Delivery &amp; returns</a>
          <a href="/shipping-returns.html#warranty">Warranty</a>
          <a href="/shipping-returns.html#payment">Payment</a>
          <a href="/account.html">My orders</a>
        </nav>
        <div class="footer-links footer-contact">
          <strong>Contact</strong>
          <a href="tel:+201034898787" data-contact-link="salesHotline" dir="ltr">01034898787</a>
          <a href="https://wa.me/201034898787" data-whatsapp-link target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a href="mailto:nourelemary28@gmail.com" data-contact-link="supportEmail">nourelemary28@gmail.com</a>
          <span data-contact-address data-i18n-ignore></span>
        </div>
      </div>
      <p class="footer-copy">Nour Tech &copy; <span id="year"></span>. All rights reserved.</p>
    </footer>
    <a href="https://wa.me/201034898787" data-whatsapp-link class="whatsapp-float" aria-label="Chat with Nour Tech on WhatsApp" target="_blank" rel="noopener noreferrer">${whatsapp}</a>`;

const applyShell = (html, now = new Date()) => html
  .replace('<html lang="en">', () => { const season = shop.activeSeason(now); return season ? `<html lang="en" data-season="${season}">` : '<html lang="en">'; })
  .replace("<!-- site-header -->", () => header)
  .replace("<!-- site-footer -->", () => footer);

module.exports = { applyShell };
