/* Product page: gallery, options, quantity, add to bag, buy now, related items. */
(function () {
  const { $, $$, esc, img, kes, api, products, productCard, priceHtml, badgesHtml, param, Cart, Wishlist, storeConfig, whatsappLink, toast } = Drip;
  const id = Number(param('id'));
  const root = $('#pdp');

  if (!id) { notFound(); return; }

  function notFound() {
    root.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="bi bi-box-seam"></i><h3>This product isn't available</h3>
      <p>It may have sold out or been removed.</p><a class="btn btn-dark" href="shop.html">Browse the shop</a></div>`;
  }

  const list = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);

  /* Canonical address and schema.org data so Google can show price and stock in search results. */
  function describeForSearchEngines(p, photos) {
    const store = window.DRIP_CONFIG.STORE_NAME;
    const url = Drip.absUrl(Drip.productUrl(p));
    Drip.setCanonical(url);
    const og = (prop, value) => document.querySelector(`meta[property="${prop}"]`)?.setAttribute('content', value);
    og('og:title', `${p.name} | ${store}`);
    og('og:description', (p.description || '').slice(0, 200));
    const offer = {
      '@type': 'Offer',
      url,
      priceCurrency: 'KES',
      price: Number(p.price).toFixed(0),
      availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: store },
    };
    Drip.setJsonLd('ld-product', {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      sku: String(p.id),
      category: p.category,
      description: p.description || p.name,
      image: photos.map(Drip.absUrl),
      brand: { '@type': 'Brand', name: store },
      offers: offer,
    });
    Drip.setJsonLd('ld-breadcrumbs', {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: location.origin + '/' },
        { '@type': 'ListItem', position: 2, name: p.category, item: Drip.absUrl('shop.html?category=' + encodeURIComponent(p.category)) },
        { '@type': 'ListItem', position: 3, name: p.name, item: url },
      ],
    });
  }

  Promise.all([api('/api/products/' + id), storeConfig()]).then(([p, cfg]) => {
    const sizes = list(p.sizes);
    const colors = list(p.colors);
    const photos = [p.imageUrl, ...(p.gallery || [])].filter(Boolean);
    const choice = { size: sizes.length === 1 ? sizes[0] : null, color: colors.length === 1 ? colors[0] : null, qty: 1 };
    const soldOut = p.stock <= 0;

    document.title = `${p.name} | ${window.DRIP_CONFIG.STORE_NAME}`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', `${p.name} for ${kes(p.price)}. ${(p.description || '').slice(0, 140)}`);
    $('#crumbCat').innerHTML = `<a href="shop.html?category=${encodeURIComponent(p.category)}">${esc(p.category)}</a>`;
    $('#crumbName').textContent = p.name;
    describeForSearchEngines(p, photos);

    const chips = (items, kind) => `<div class="chips" role="radiogroup" aria-label="${kind}">${items.map(v =>
      `<button type="button" class="chip ${choice[kind] === v ? 'active' : ''}" data-${kind}="${esc(v)}" role="radio" aria-checked="${choice[kind] === v}">${esc(v)}</button>`).join('')}</div>`;

    root.innerHTML = `
      <div>
        <div class="gallery-main" style="position:relative">
          <img id="mainPhoto" src="${esc(img(photos[0]))}" alt="${esc(p.name)}">
          ${badgesHtml(p)}
        </div>
        ${photos.length > 1 ? `<div class="thumbs">${photos.map((u, i) =>
          `<button type="button" class="${i === 0 ? 'active' : ''}" data-photo="${esc(img(u))}" aria-label="Photo ${i + 1}"><img src="${esc(img(u))}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="pdp-info">
        <span class="muted" style="text-transform:uppercase;font-size:12px;letter-spacing:.08em;font-weight:600">${esc(p.brand || p.category)}</span>
        <h1>${esc(p.name)}</h1>
        ${priceHtml(p)}
        <p style="margin:10px 0 0;font-weight:600;color:${soldOut ? 'var(--red-dark)' : p.stock <= 3 ? 'var(--amber)' : 'var(--green)'}">
          ${soldOut ? 'Sold out' : p.stock <= 3 ? `Only ${p.stock} left. Order soon.` : '<i class="bi bi-check-circle"></i> In stock, ready to ship'}
        </p>
        ${sizes.length ? `<div class="option-group"><label class="group-label">Size${choice.size ? '' : ': <span class="muted" style="text-transform:none;font-weight:400">choose one</span>'}</label>${chips(sizes, 'size')}</div>` : ''}
        ${colors.length ? `<div class="option-group"><label class="group-label">Colour</label>${chips(colors, 'color')}</div>` : ''}
        ${soldOut ? '' : `
        <div class="option-group"><label class="group-label" for="qtyInput">Quantity</label>
          <div class="qty"><button type="button" id="qtyMinus" aria-label="Decrease quantity">−</button>
          <input id="qtyInput" type="number" min="1" max="${Math.min(20, p.stock)}" value="1">
          <button type="button" id="qtyPlus" aria-label="Increase quantity">+</button></div>
        </div>`}
        <div class="form-error" id="optError" role="alert"></div>
        <div class="buy-row">
          ${soldOut ? '<button class="btn btn-ghost" disabled>Sold out</button>' : `
          <button class="btn btn-dark" id="addBtn"><i class="bi bi-bag-plus"></i> Add to bag</button>
          <button class="btn btn-primary" id="buyBtn">Buy now</button>`}
          <button class="btn btn-ghost" id="wishBtn" style="flex:0 0 auto;min-width:0" aria-label="Save to wishlist"><i class="bi ${Wishlist.has(p.id) ? 'bi-heart-fill' : 'bi-heart'}"></i></button>
        </div>
        ${cfg.whatsapp ? `<a class="btn btn-whatsapp btn-block" style="margin-top:10px" target="_blank" rel="noopener"
          href="${whatsappLink(cfg.whatsapp, `Hello! I'd like to order: ${p.name} (${kes(p.price)}) ${location.href}`)}"><i class="bi bi-whatsapp"></i> Order on WhatsApp</a>` : ''}
        <ul class="pdp-perks">
          <li><i class="bi bi-phone"></i>Pay securely with M-Pesa${cfg.codEnabled ? ', or pay on delivery in Nairobi' : ''}</li>
          <li><i class="bi bi-truck"></i>Delivery across Kenya${cfg.freeDeliveryOver ? `, free over ${kes(cfg.freeDeliveryOver)}` : ''}</li>
          <li><i class="bi bi-arrow-repeat"></i>7-day returns on unused items. <a href="delivery.html">Details</a></li>
        </ul>
        ${p.description ? `<div class="pdp-desc"><h2 style="font-size:16px">Description</h2>${esc(p.description)}</div>` : ''}
      </div>`;

    $$('[data-photo]').forEach(b => b.addEventListener('click', () => {
      $('#mainPhoto').src = b.dataset.photo;
      $$('[data-photo]').forEach(x => x.classList.toggle('active', x === b));
    }));
    ['size', 'color'].forEach(kind => $$(`[data-${kind}]`).forEach(b => b.addEventListener('click', () => {
      choice[kind] = b.dataset[kind];
      $$(`[data-${kind}]`).forEach(x => { x.classList.toggle('active', x === b); x.setAttribute('aria-checked', x === b); });
      $('#optError').textContent = '';
    })));

    if (!soldOut) {
      const qty = $('#qtyInput');
      const clamp = v => Math.max(1, Math.min(Number(qty.max), Number(v) || 1));
      $('#qtyMinus').addEventListener('click', () => { qty.value = clamp(Number(qty.value) - 1); });
      $('#qtyPlus').addEventListener('click', () => { qty.value = clamp(Number(qty.value) + 1); });
      qty.addEventListener('change', () => { qty.value = clamp(qty.value); });

      const add = () => {
        if (sizes.length && !choice.size) { $('#optError').textContent = 'Please choose a size.'; return false; }
        if (colors.length && !choice.color) { $('#optError').textContent = 'Please choose a colour.'; return false; }
        Cart.add(p.id, clamp(qty.value), choice.size, choice.color);
        return true;
      };
      $('#addBtn').addEventListener('click', () => { if (add()) Drip.openCart(); });
      $('#buyBtn').addEventListener('click', () => { if (add()) location.href = 'checkout.html'; });
    }
    $('#wishBtn').addEventListener('click', e => {
      const on = Wishlist.toggle(p.id);
      e.currentTarget.innerHTML = `<i class="bi ${on ? 'bi-heart-fill' : 'bi-heart'}"></i>`;
      toast(on ? 'Saved to your wishlist' : 'Removed from your wishlist');
    });

    products().then(all => {
      const related = all.filter(x => x.id !== p.id && x.category === p.category && x.stock > 0).slice(0, 4);
      if (related.length) {
        $('#relatedSection').classList.remove('hidden');
        $('#related').innerHTML = related.map(productCard).join('');
      }
    }).catch(() => {});
  }).catch(err => {
    if (err.status === 404) notFound();
    else root.innerHTML = `<div class="notice notice-error" style="grid-column:1/-1"><i class="bi bi-wifi-off"></i><span>${esc(err.message)}</span></div>`;
  });
})();
