/* ==========================================================================
   DRIP core: API client, cart, wishlist, sign-in, header/footer and helpers.
   Every page loads config.js, then this file, then its own script.
   ========================================================================== */
(function () {
  'use strict';

  const cfg = window.DRIP_CONFIG || {};
  const isLocal = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  const API = (isLocal ? cfg.LOCAL_API_URL : cfg.API_URL).replace(/\/$/, '');

  /* ── Helpers ─────────────────────────────────────────────────────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function kes(amount) {
    return 'KES ' + Math.round(Number(amount) || 0).toLocaleString('en-KE');
  }

  function img(url) {
    if (!url) return '/images/placeholder.svg';
    if (url.startsWith('/api/')) return API + url;
    return url;
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  /* ── Search engines ──────────────────────────────────────────────────── */
  /** A full https://… address for a path or a photo, as search engines and link previews need. */
  function absUrl(path) {
    return new URL(img(path), location.origin + '/').href;
  }

  /** Tells search engines the one address to index for this page (no tracking or sorting parameters). */
  function setCanonical(url) {
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = url;
    let og = document.querySelector('meta[property="og:url"]');
    if (!og) {
      og = document.createElement('meta');
      og.setAttribute('property', 'og:url');
      document.head.appendChild(og);
    }
    og.setAttribute('content', url);
  }

  /** Adds or replaces a block of structured data (schema.org JSON-LD) that Google reads for rich results. */
  function setJsonLd(id, data) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = id;
      document.head.appendChild(el);
    }
    // Escape "<" so text such as "</script>" in a product name cannot end the block early.
    el.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
  }

  function defaultCanonical() {
    const page = location.pathname.replace(/\/index\.html$/, '/');
    const keep = page.endsWith('/shop.html') && param('category') ? '?category=' + encodeURIComponent(param('category')) : '';
    setCanonical(location.origin + page + keep);
  }
  defaultCanonical();

  function slugify(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  function formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
  }

  /* ── Toasts ──────────────────────────────────────────────────────────── */
  function toast(message, opts = {}) {
    let wrap = $('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      wrap.setAttribute('role', 'status');
      wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (opts.error ? ' error' : '');
    el.innerHTML = `<i class="bi ${opts.error ? 'bi-exclamation-circle' : 'bi-check-circle'}"></i><span>${esc(message)}</span>` +
      (opts.link ? `<a href="${esc(opts.link.href)}">${esc(opts.link.text)}</a>` : '');
    wrap.appendChild(el);
    setTimeout(() => el.remove(), opts.duration || 3800);
  }

  /* ── Auth ────────────────────────────────────────────────────────────── */
  const AUTH_KEY = 'drip-auth';
  const Auth = {
    get() {
      try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || null; } catch { return null; }
    },
    token() { return this.get()?.token || null; },
    user() { return this.get()?.user || null; },
    save(session) { localStorage.setItem(AUTH_KEY, JSON.stringify(session)); renderHeaderState(); },
    clear() { localStorage.removeItem(AUTH_KEY); renderHeaderState(); },
  };

  /* ── API client ──────────────────────────────────────────────────────── */
  async function api(path, opts = {}) {
    const headers = Object.assign({}, opts.headers);
    const token = Auth.token();
    if (token) headers.Authorization = 'Bearer ' + token;
    let body = opts.body;
    if (body && !(body instanceof FormData) && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    // The free server sleeps when idle; tell the shopper if waking it takes a while.
    const slowTimer = setTimeout(() => toast('Waking up the store… this can take up to a minute the first time.', { duration: 8000 }), 5000);
    const method = opts.method || 'GET';
    let res;
    try {
      // A server that is still starting can drop the first request or answer 502-504;
      // reads are safe to repeat, so retry them a few times before giving up.
      for (let attempt = 0; ; attempt++) {
        try {
          res = await fetch(API + path, { method, headers, body });
          if (method !== 'GET' || res.status < 502 || res.status > 504 || attempt >= 3) break;
        } catch (e) {
          if (method !== 'GET' || attempt >= 3) throw e;
        }
        await new Promise(r => setTimeout(r, 4000));
      }
    } catch (e) {
      throw new Error('We can\'t reach the store right now. Check your internet connection and try again.');
    } finally {
      clearTimeout(slowTimer);
    }
    if (res.status === 401 && token && !path.startsWith('/api/auth/login')) {
      Auth.clear();
    }
    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Something went wrong. Please try again.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ── Catalogue cache ─────────────────────────────────────────────────── */
  const CATALOGUE_KEY = 'drip-catalogue';
  let cataloguePromise = null;
  function products(force) {
    if (!force) {
      try {
        const cached = JSON.parse(sessionStorage.getItem(CATALOGUE_KEY));
        if (cached && Date.now() - cached.at < 120000) return Promise.resolve(cached.items);
      } catch { /* ignore */ }
      if (cataloguePromise) return cataloguePromise;
    }
    cataloguePromise = api('/api/products').then(items => {
      try { sessionStorage.setItem(CATALOGUE_KEY, JSON.stringify({ at: Date.now(), items })); } catch { /* full */ }
      return items;
    }).finally(() => { cataloguePromise = null; });
    return cataloguePromise;
  }

  let configPromise = null;
  function storeConfig() {
    if (!configPromise) {
      configPromise = api('/api/store/config').catch(() => ({
        name: cfg.STORE_NAME, deliveryOptions: [], freeDeliveryOver: 0, mpesaEnabled: false, codEnabled: true,
      }));
    }
    return configPromise;
  }

  /* ── Cart ────────────────────────────────────────────────────────────── */
  const CART_KEY = 'drip-cart-v2';
  const Cart = {
    lines() {
      try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
    },
    save(lines) {
      localStorage.setItem(CART_KEY, JSON.stringify(lines));
      updateCounts();
      document.dispatchEvent(new CustomEvent('cart:change'));
    },
    key(l) { return [l.id, l.size || '', l.color || ''].join('|'); },
    add(id, qty = 1, size = null, color = null) {
      const lines = this.lines();
      const key = this.key({ id, size, color });
      const found = lines.find(l => this.key(l) === key);
      if (found) found.qty = Math.min(20, found.qty + qty);
      else lines.push({ id, qty, size, color });
      this.save(lines);
    },
    setQty(key, qty) {
      const lines = this.lines().map(l => this.key(l) === key ? Object.assign(l, { qty: Math.max(1, Math.min(20, qty)) }) : l);
      this.save(lines);
    },
    remove(key) { this.save(this.lines().filter(l => this.key(l) !== key)); },
    clear() { this.save([]); },
    count() { return this.lines().reduce((n, l) => n + l.qty, 0); },
    /** Joins cart lines with current product data so prices are always up to date. */
    async detailed() {
      const all = await products();
      const byId = new Map(all.map(p => [p.id, p]));
      return this.lines().map(l => {
        const p = byId.get(l.id);
        return { ...l, key: this.key(l), product: p, available: !!p && p.stock > 0, lineTotal: p ? p.price * l.qty : 0 };
      });
    },
  };

  /* ── Wishlist ────────────────────────────────────────────────────────── */
  const WISH_KEY = 'drip-wishlist';
  const Wishlist = {
    ids() { try { return JSON.parse(localStorage.getItem(WISH_KEY)) || []; } catch { return []; } },
    has(id) { return this.ids().includes(id); },
    toggle(id) {
      const ids = this.ids();
      const on = !ids.includes(id);
      localStorage.setItem(WISH_KEY, JSON.stringify(on ? [...ids, id] : ids.filter(x => x !== id)));
      updateCounts();
      return on;
    },
  };

  /* Orders placed on this device, so guests can find them again. */
  const RECENT_KEY = 'drip-recent-orders';
  const RecentOrders = {
    list() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } },
    add(order) {
      const list = this.list().filter(o => o.token !== order.publicToken);
      list.unshift({ token: order.publicToken, number: order.orderNumber, total: order.total, at: order.createdAt });
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 20)));
    },
  };

  /* ── Product card ────────────────────────────────────────────────────── */
  function priceHtml(p) {
    const sale = p.oldPrice && p.oldPrice > p.price;
    return `<div class="price"><span class="now">${kes(p.price)}</span>` +
      (sale ? `<span class="was">${kes(p.oldPrice)}</span><span class="save">-${Math.round((1 - p.price / p.oldPrice) * 100)}%</span>` : '') +
      `</div>`;
  }

  function badgesHtml(p) {
    const out = [];
    if (p.stock <= 0) out.push('<span class="badge badge-soldout">Sold out</span>');
    else if (p.oldPrice && p.oldPrice > p.price) out.push('<span class="badge badge-sale">Sale</span>');
    if (p.badge && p.stock > 0) out.push(`<span class="badge">${esc(p.badge)}</span>`);
    return out.length ? `<div class="badges">${out.join('')}</div>` : '';
  }

  function productUrl(p) {
    return `product.html?id=${p.id}&n=${slugify(p.name)}`;
  }

  function productCard(p) {
    const needsChoice = (p.sizes && p.sizes.trim()) || (p.colors && p.colors.trim());
    const wished = Wishlist.has(p.id);
    return `
      <article class="product-card">
        <a class="media" href="${productUrl(p)}">
          <img src="${esc(img(p.imageUrl))}" alt="${esc(p.name)}" loading="lazy" width="440" height="550">
          ${badgesHtml(p)}
        </a>
        <button class="wish-btn ${wished ? 'on' : ''}" data-wish="${p.id}" aria-label="${wished ? 'Remove from' : 'Save to'} wishlist" aria-pressed="${wished}">
          <i class="bi ${wished ? 'bi-heart-fill' : 'bi-heart'}"></i>
        </button>
        <div class="info">
          <span class="cat">${esc(p.category)}</span>
          <a class="name" href="${productUrl(p)}">${esc(p.name)}</a>
          ${priceHtml(p)}
          ${p.stock > 0 && p.stock <= 3 ? `<span class="stock-note">Only ${p.stock} left</span>` : ''}
          ${p.stock > 0
            ? (needsChoice
              ? `<a class="btn btn-ghost btn-sm quick-add" href="${productUrl(p)}">Choose options</a>`
              : `<button class="btn btn-dark btn-sm quick-add" data-add="${p.id}"><i class="bi bi-bag-plus"></i> Add to bag</button>`)
            : ''}
        </div>
      </article>`;
  }

  function skeletonCards(n) {
    return Array.from({ length: n }, () => `
      <div class="product-card skeleton-card" aria-hidden="true">
        <div class="media skeleton"></div>
        <div class="skeleton skeleton-line" style="width:40%"></div>
        <div class="skeleton skeleton-line" style="width:80%"></div>
        <div class="skeleton skeleton-line" style="width:30%"></div>
      </div>`).join('');
  }

  // One listener handles wishlist hearts and quick-add buttons on every page.
  document.addEventListener('click', async e => {
    const wish = e.target.closest('[data-wish]');
    if (wish) {
      e.preventDefault();
      const id = Number(wish.dataset.wish);
      const on = Wishlist.toggle(id);
      wish.classList.toggle('on', on);
      wish.setAttribute('aria-pressed', on);
      wish.innerHTML = `<i class="bi ${on ? 'bi-heart-fill' : 'bi-heart'}"></i>`;
      toast(on ? 'Saved to your wishlist' : 'Removed from your wishlist', on ? { link: { href: 'wishlist.html', text: 'View' } } : {});
      document.dispatchEvent(new CustomEvent('wishlist:change'));
      return;
    }
    const add = e.target.closest('[data-add]');
    if (add) {
      e.preventDefault();
      Cart.add(Number(add.dataset.add), 1);
      openCart();
    }
  });

  /* ── Layout: header, footer, cart drawer ─────────────────────────────── */
  const NAV = [
    ['shop.html', 'Shop all'],
    ['shop.html?category=Women', 'Women'],
    ['shop.html?category=Men', 'Men'],
    ['shop.html?category=Shoes', 'Shoes'],
    ['shop.html?category=Electronics', 'Electronics'],
    ['shop.html?category=Home%20%26%20Kitchen', 'Home'],
    ['shop.html?sale=1', 'Deals'],
  ];

  function renderLayout() {
    const header = $('#site-header');
    if (header) {
      const here = location.pathname.split('/').pop() + location.search;
      header.outerHTML = `
        <div class="announce" id="announce">Countrywide delivery · Pay with M-Pesa or on delivery</div>
        <header class="site-header">
          <div class="wrap header-row">
            <button class="icon-btn menu-toggle" id="menuToggle" aria-label="Open menu" aria-expanded="false"><i class="bi bi-list"></i></button>
            <a class="logo" href="index.html" aria-label="${esc(cfg.STORE_NAME)} home">${esc(cfg.STORE_NAME)}<span class="logo-dot"></span></a>
            <nav class="main-nav" aria-label="Main">
              ${NAV.map(([href, label]) => `<a href="${href}" class="${here === href ? 'active' : ''}">${label}</a>`).join('')}
            </nav>
            <form class="header-search" action="shop.html" role="search">
              <i class="bi bi-search"></i>
              <input type="search" name="q" placeholder="Search products" aria-label="Search products" value="${esc(param('q') || '')}">
            </form>
            <div class="header-actions">
              <a class="icon-btn" href="account.html" id="accountLink" aria-label="My account"><i class="bi bi-person"></i></a>
              <a class="icon-btn" href="wishlist.html" aria-label="Wishlist"><i class="bi bi-heart"></i><span class="count-badge" id="wishCount"></span></a>
              <button class="icon-btn" id="cartBtn" aria-label="Open bag"><i class="bi bi-bag"></i><span class="count-badge" id="cartCount"></span></button>
            </div>
          </div>
          <div class="mobile-nav" id="mobileNav">
            <form class="header-search mobile" action="shop.html" role="search">
              <i class="bi bi-search"></i>
              <input type="search" name="q" placeholder="Search products" aria-label="Search products">
            </form>
            ${NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}
            <a href="account.html">My account &amp; orders</a>
          </div>
        </header>`;
      $('#menuToggle').addEventListener('click', e => {
        const open = $('#mobileNav').classList.toggle('open');
        e.currentTarget.setAttribute('aria-expanded', open);
      });
      $('#cartBtn').addEventListener('click', openCart);
    }

    const footer = $('#site-footer');
    if (footer) {
      footer.outerHTML = `
        <footer class="site-footer">
          <div class="wrap">
            <div class="footer-grid">
              <div>
                <a class="logo" href="index.html">${esc(cfg.STORE_NAME)}<span class="logo-dot"></span></a>
                <p>${esc(cfg.TAGLINE || '')}</p>
                <ul id="footerContact"></ul>
                <div class="pay-badges"><span>M-PESA</span><span>PAY ON DELIVERY</span></div>
              </div>
              <div>
                <h4>Shop</h4>
                <ul id="footerCategories">
                  <li><a href="shop.html">All products</a></li>
                  <li><a href="shop.html?sale=1">Deals</a></li>
                </ul>
              </div>
              <div>
                <h4>Help</h4>
                <ul>
                  <li><a href="delivery.html">Delivery &amp; returns</a></li>
                  <li><a href="account.html#orders">Track my order</a></li>
                  <li><a href="contact.html">Contact us</a></li>
                  <li><a href="about.html">About us</a></li>
                </ul>
              </div>
              <div>
                <h4>Legal</h4>
                <ul>
                  <li><a href="terms.html">Terms of sale</a></li>
                  <li><a href="privacy.html">Privacy policy</a></li>
                </ul>
              </div>
            </div>
            <div class="footer-bottom">
              <span>&copy; ${new Date().getFullYear()} ${esc(cfg.STORE_NAME)}. All rights reserved.</span>
              <span>Prices in Kenyan Shillings (KES), VAT inclusive.</span>
            </div>
          </div>
        </footer>
        <div class="overlay" id="cartOverlay"></div>
        <aside class="drawer" id="cartDrawer" aria-label="Shopping bag" aria-hidden="true">
          <div class="drawer-head"><h2>Your bag</h2><button class="icon-btn" id="closeCart" aria-label="Close bag"><i class="bi bi-x-lg"></i></button></div>
          <div class="drawer-body" id="drawerBody"></div>
          <div class="drawer-foot" id="drawerFoot"></div>
        </aside>`;
      $('#cartOverlay').addEventListener('click', closeCart);
      $('#closeCart').addEventListener('click', closeCart);
      document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });
      fillFooter();
    }
    renderHeaderState();
    updateCounts();
  }

  async function fillFooter() {
    const c = await storeConfig();
    const contact = $('#footerContact');
    if (contact) {
      contact.innerHTML = [
        c.phone ? `<li><i class="bi bi-telephone"></i> <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></li>` : '',
        c.whatsapp ? `<li><i class="bi bi-whatsapp"></i> <a href="${whatsappLink(c.whatsapp, 'Hello! I have a question.')}" target="_blank" rel="noopener">WhatsApp us</a></li>` : '',
        c.email ? `<li><i class="bi bi-envelope"></i> <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : '',
      ].join('');
    }
    if (c.freeDeliveryOver > 0 && $('#announce')) {
      $('#announce').textContent = `Free delivery on orders over ${kes(c.freeDeliveryOver)} · Pay with M-Pesa or on delivery`;
    }
    if (c.whatsapp && !$('.wa-float') && !document.body.dataset.noWhatsapp) {
      const a = document.createElement('a');
      a.className = 'wa-float';
      a.href = whatsappLink(c.whatsapp, 'Hello! I have a question about an item.');
      a.target = '_blank';
      a.rel = 'noopener';
      a.setAttribute('aria-label', 'Chat with us on WhatsApp');
      a.innerHTML = '<i class="bi bi-whatsapp"></i>';
      document.body.appendChild(a);
    }
    try {
      const all = await products();
      const cats = [...new Set(all.map(p => p.category))].sort();
      const ul = $('#footerCategories');
      if (ul) ul.innerHTML = cats.map(cat => `<li><a href="shop.html?category=${encodeURIComponent(cat)}">${esc(cat)}</a></li>`).join('') +
        '<li><a href="shop.html?sale=1">Deals</a></li>';
    } catch { /* footer keeps defaults */ }
  }

  function whatsappLink(number, text) {
    const digits = String(number).replace(/\D/g, '').replace(/^0/, '254');
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  function renderHeaderState() {
    const link = $('#accountLink');
    const user = Auth.user();
    if (link) {
      link.setAttribute('aria-label', user ? `My account (${user.firstName || user.email})` : 'Sign in');
      link.innerHTML = `<i class="bi ${user ? 'bi-person-check' : 'bi-person'}"></i>`;
    }
  }

  function updateCounts() {
    const c = $('#cartCount');
    if (c) { const n = Cart.count(); c.textContent = n || ''; c.dataset.count = n; }
    const w = $('#wishCount');
    if (w) { const n = Wishlist.ids().length; w.textContent = n || ''; w.dataset.count = n; }
  }

  /* ── Cart drawer ─────────────────────────────────────────────────────── */
  function openCart() {
    const drawer = $('#cartDrawer');
    if (!drawer) { location.href = 'cart.html'; return; }
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    $('#cartOverlay').classList.add('open');
    renderDrawer();
    setTimeout(() => $('#closeCart')?.focus(), 50);
  }

  function closeCart() {
    $('#cartDrawer')?.classList.remove('open');
    $('#cartDrawer')?.setAttribute('aria-hidden', 'true');
    $('#cartOverlay')?.classList.remove('open');
  }

  function lineItemHtml(l) {
    const p = l.product;
    if (!p) {
      return `<div class="line-item"><div class="skeleton" style="width:76px;height:92px"></div>
        <div><span class="li-name">This item is no longer available</span>
        <button class="remove-btn" data-remove="${esc(l.key)}">Remove</button></div><div></div></div>`;
    }
    const meta = [l.size && `Size ${l.size}`, l.color].filter(Boolean).join(' · ');
    return `
      <div class="line-item">
        <a href="${productUrl(p)}"><img src="${esc(img(p.imageUrl))}" alt=""></a>
        <div>
          <a class="li-name" href="${productUrl(p)}">${esc(p.name)}</a>
          <div class="li-meta">${esc(meta)}${meta ? ' · ' : ''}${kes(p.price)}</div>
          ${p.stock <= 0 ? '<div class="stock-note">Sold out. Please remove it.</div>' : `
          <div class="qty" data-key="${esc(l.key)}">
            <button type="button" data-step="-1" aria-label="Decrease quantity">−</button>
            <input type="number" min="1" max="${Math.min(20, p.stock)}" value="${l.qty}" aria-label="Quantity">
            <button type="button" data-step="1" aria-label="Increase quantity">+</button>
          </div>`}
          ${p.stock > 0 && l.qty > p.stock ? `<div class="stock-note">Only ${p.stock} in stock</div>` : ''}
          <div><button class="remove-btn" data-remove="${esc(l.key)}">Remove</button></div>
        </div>
        <div class="li-price">${kes(l.lineTotal)}</div>
      </div>`;
  }

  function bindLineControls(root, rerender) {
    root.querySelectorAll('[data-remove]').forEach(b => b.addEventListener('click', () => { Cart.remove(b.dataset.remove); rerender(); }));
    root.querySelectorAll('.qty[data-key]').forEach(q => {
      const input = q.querySelector('input');
      q.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
        const max = Number(input.max) || 20;
        Cart.setQty(q.dataset.key, Math.min(max, Number(input.value) + Number(b.dataset.step)));
        rerender();
      }));
      input.addEventListener('change', () => { Cart.setQty(q.dataset.key, Math.min(Number(input.max) || 20, Number(input.value) || 1)); rerender(); });
    });
  }

  function freeDeliveryHtml(subtotal, c) {
    if (!c.freeDeliveryOver) return '';
    const left = c.freeDeliveryOver - subtotal;
    const pct = Math.min(100, Math.round(subtotal / c.freeDeliveryOver * 100));
    return `<div class="free-progress">${left > 0
      ? `Add <strong>${kes(left)}</strong> more for free delivery in Nairobi and countrywide.`
      : '<strong>You qualify for free delivery!</strong>'}<div class="bar"><span style="width:${pct}%"></span></div></div>`;
  }

  async function renderDrawer() {
    const body = $('#drawerBody');
    const foot = $('#drawerFoot');
    if (!body) return;
    if (!Cart.lines().length) {
      body.innerHTML = `<div class="empty-state"><i class="bi bi-bag"></i><h3>Your bag is empty</h3><p>Find something you love.</p></div>`;
      foot.innerHTML = `<a class="btn btn-dark btn-block" href="shop.html">Start shopping</a>`;
      return;
    }
    body.innerHTML = '<div class="skeleton" style="height:90px;margin:14px 0"></div>';
    try {
      const [lines, c] = await Promise.all([Cart.detailed(), storeConfig()]);
      const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
      body.innerHTML = lines.map(lineItemHtml).join('');
      foot.innerHTML = `
        ${freeDeliveryHtml(subtotal, c)}
        <div class="totals"><div class="grand"><span>Subtotal</span><span>${kes(subtotal)}</span></div></div>
        <span class="muted" style="font-size:13px">Delivery is calculated at checkout.</span>
        <a class="btn btn-primary btn-block" href="checkout.html">Checkout</a>
        <a class="btn btn-ghost btn-block" href="cart.html">View bag</a>`;
      bindLineControls(body, renderDrawer);
    } catch (e) {
      body.innerHTML = `<div class="notice notice-error"><i class="bi bi-wifi-off"></i><span>${esc(e.message)}</span></div>`;
    }
  }

  /* ── Expose ──────────────────────────────────────────────────────────── */
  window.Drip = {
    API, $, $$, esc, kes, img, param, absUrl, setCanonical, setJsonLd, slugify, formatDate, debounce, toast, api, products, storeConfig,
    Auth, Cart, Wishlist, RecentOrders, productCard, skeletonCards, priceHtml, badgesHtml, productUrl,
    openCart, closeCart, lineItemHtml, bindLineControls, freeDeliveryHtml, whatsappLink, updateCounts,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderLayout);
  else renderLayout();
})();
