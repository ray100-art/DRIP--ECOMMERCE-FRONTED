/* Home page: hero collage, categories, featured, deals and new arrivals. */
(function () {
  const { $, esc, img, kes, products, productCard, skeletonCards, api } = Drip;

  ['#featuredGrid', '#dealsGrid', '#newGrid'].forEach(id => { $(id).innerHTML = skeletonCards(4); });

  // Tells Google the shop's name and lets it offer a search box that opens the shop's own search.
  const home = location.origin + '/';
  Drip.setJsonLd('ld-site', {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: window.DRIP_CONFIG.STORE_NAME,
    url: home,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: home + 'shop.html?q={search_term_string}' },
      'query-input': 'required name=search_term_string',
    },
  });
  Drip.storeConfig().then(c => {
    Drip.setJsonLd('ld-org', {
      '@context': 'https://schema.org',
      '@type': 'OnlineStore',
      name: c.name || window.DRIP_CONFIG.STORE_NAME,
      url: home,
      logo: home + 'favicon.svg',
      ...(c.email ? { email: c.email } : {}),
      ...(c.phone ? { telephone: c.phone } : {}),
      address: { '@type': 'PostalAddress', addressLocality: 'Nairobi', addressCountry: 'KE' },
      currenciesAccepted: 'KES',
      paymentAccepted: [c.mpesaEnabled ? 'M-Pesa' : null, c.codEnabled ? 'Cash' : null].filter(Boolean).join(', '),
    });
  }).catch(() => {});

  function fill(sel, list, emptyMsg) {
    const el = $(sel);
    el.innerHTML = list.length ? list.map(productCard).join('') : `<p class="muted">${emptyMsg}</p>`;
  }

  const CATEGORY_PHOTOS = {
    'Women': 'images/products/floral-print-midi-dress.jpg',
    'Men': 'images/products/light-denim-shirt.jpg',
    'Shoes': 'images/products/lace-up-leather-boots.jpg',
    'Bags & Accessories': 'images/products/black-leather-handbag.jpg',
    'Beauty': 'images/products/makeup-brush-set-12-pcs.jpg',
    'Electronics': 'images/products/wireless-earbuds.jpg',
    'Home & Kitchen': 'images/products/ceramic-plates-and-bowls-set.jpg',
    'Kids & Baby': 'images/products/baby-cotton-outfit-set.jpg',
    'Sports & Fitness': 'images/products/dumbbells-5kg-pair.jpg',
  };

  Promise.all([products(), api('/api/products/categories')]).then(([all, cats]) => {
    const inStock = all.filter(p => p.stock > 0);
    const featured = inStock.filter(p => p.featured);
    fill('#featuredGrid', (featured.length ? featured : inStock).slice(0, 8), 'New products are on the way.');
    fill('#dealsGrid', inStock.filter(p => p.oldPrice && p.oldPrice > p.price)
      .sort((a, b) => (b.oldPrice - b.price) / b.oldPrice - (a.oldPrice - a.price) / a.oldPrice).slice(0, 4), 'No deals right now. Check back soon.');
    // "Just in" skips the featured items so the page doesn't show the same products twice.
    fill('#newGrid', inStock.filter(p => !p.featured).slice(0, 4), '');

    // Show the categories in a fixed order, each with a photo picked to represent it.
    const order = Object.keys(CATEGORY_PHOTOS);
    const rank = c => { const i = order.indexOf(c.name); return i < 0 ? order.length : i; };
    const sorted = cats.slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    const grid = $('#categoryGrid');
    // Nine categories fill a 5 x 2 grid exactly when the first one takes two rows.
    grid.classList.toggle('bento', (sorted.length + 1) % 5 === 0);
    grid.innerHTML = sorted.map(c => `
      <a class="category-card" href="shop.html?category=${encodeURIComponent(c.name)}">
        <img src="${esc(CATEGORY_PHOTOS[c.name] || img(c.imageUrl))}" alt="" loading="lazy">
        <div><strong>${esc(c.name)}</strong><span>${c.count} item${c.count === 1 ? '' : 's'}</span></div>
      </a>`).join('');

    // Hero collage: three featured items with photos.
    const pick = (featured.length >= 3 ? featured : inStock).filter(p => p.imageUrl).slice(0, 3);
    if (pick.length === 3) {
      $('#heroCollage').innerHTML = pick.map(p => `
        <a href="${Drip.productUrl(p)}"><img src="${esc(img(p.imageUrl))}" alt="${esc(p.name)}"><span>${esc(p.name)} · ${kes(p.price)}</span></a>`).join('');
    }
  }).catch(err => {
    ['#featuredGrid', '#dealsGrid', '#newGrid'].forEach(id => { $(id).innerHTML = ''; });
    $('#featuredGrid').innerHTML = `<div class="notice notice-error"><i class="bi bi-wifi-off"></i><span>${esc(err.message)}</span></div>`;
  });
})();
