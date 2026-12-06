/* Shop page: category, search, price, sale and stock filters, sorting and paging. */
(function () {
  const { $, $$, esc, products, productCard, skeletonCards, param, debounce } = Drip;
  const PAGE = 24;

  const state = {
    category: param('category') || 'all',
    q: param('q') || '',
    min: param('min') || '',
    max: param('max') || '',
    sale: param('sale') === '1',
    inStock: param('stock') === '1',
    sort: param('sort') || 'newest',
    shown: PAGE,
  };
  let all = [];

  $('#grid').innerHTML = skeletonCards(8);
  $('#sort').value = state.sort;
  $('#minPrice').value = state.min;
  $('#maxPrice').value = state.max;
  $('#onSale').checked = state.sale;
  $('#inStock').checked = state.inStock;

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.category !== 'all') p.set('category', state.category);
    if (state.q) p.set('q', state.q);
    if (state.min) p.set('min', state.min);
    if (state.max) p.set('max', state.max);
    if (state.sale) p.set('sale', '1');
    if (state.inStock) p.set('stock', '1');
    if (state.sort !== 'newest') p.set('sort', state.sort);
    history.replaceState(null, '', 'shop.html' + (p.toString() ? '?' + p : ''));
  }

  function filtered() {
    const term = state.q.trim().toLowerCase();
    let list = all.filter(p =>
      (state.category === 'all' || p.category === state.category) &&
      (!term || [p.name, p.category, p.brand, p.description].some(f => f && f.toLowerCase().includes(term))) &&
      (!state.min || p.price >= Number(state.min)) &&
      (!state.max || p.price <= Number(state.max)) &&
      (!state.sale || (p.oldPrice && p.oldPrice > p.price)) &&
      (!state.inStock || p.stock > 0));
    const sorters = {
      newest: (a, b) => (b.stock > 0) - (a.stock > 0) || new Date(b.createdAt) - new Date(a.createdAt),
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name),
      discount: (a, b) => ((b.oldPrice || b.price) - b.price) / (b.oldPrice || 1) - ((a.oldPrice || a.price) - a.price) / (a.oldPrice || 1),
    };
    return list.sort(sorters[state.sort] || sorters.newest);
  }

  function renderCategories() {
    const counts = all.reduce((m, p) => (m[p.category] = (m[p.category] || 0) + 1, m), {});
    const cats = Object.keys(counts).sort();
    $('#categoryList').innerHTML = [['all', 'All products', all.length], ...cats.map(c => [c, c, counts[c]])]
      .map(([val, label, n]) => `<li><button type="button" data-cat="${esc(val)}" class="${state.category === val ? 'active' : ''}">${esc(label)} <span>${n}</span></button></li>`).join('');
  }

  function render() {
    syncUrl();
    renderCategories();
    const list = filtered();
    const title = state.q ? `Results for “${state.q}”` : state.sale ? 'Deals' : state.category === 'all' ? 'Shop all' : state.category;
    $('#title').textContent = title;
    $('#crumb').textContent = title;
    document.title = `${title} | ${window.DRIP_CONFIG.STORE_NAME}`;
    $('#count').textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;
    if (!list.length) {
      $('#grid').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="bi bi-search"></i><h3>No products match</h3>
        <p>Try a different search or clear the filters.</p><button class="btn btn-outline" id="clearAll">Clear filters</button></div>`;
      $('#clearAll').addEventListener('click', clearAll);
    } else {
      $('#grid').innerHTML = list.slice(0, state.shown).map(productCard).join('');
    }
    $('#loadMore').classList.toggle('hidden', list.length <= state.shown);
  }

  function clearAll() {
    Object.assign(state, { category: 'all', q: '', min: '', max: '', sale: false, inStock: false, shown: PAGE });
    $('#minPrice').value = $('#maxPrice').value = '';
    $('#onSale').checked = $('#inStock').checked = false;
    $$('.header-search input').forEach(i => { i.value = ''; });
    render();
  }

  $('#categoryList').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.category = b.dataset.cat;
    state.shown = PAGE;
    render();
    $('#filters').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; render(); });
  const priceChange = debounce(() => { state.min = $('#minPrice').value; state.max = $('#maxPrice').value; state.shown = PAGE; render(); }, 400);
  $('#minPrice').addEventListener('input', priceChange);
  $('#maxPrice').addEventListener('input', priceChange);
  $('#onSale').addEventListener('change', e => { state.sale = e.target.checked; render(); });
  $('#inStock').addEventListener('change', e => { state.inStock = e.target.checked; render(); });
  $('#loadMore').addEventListener('click', () => { state.shown += PAGE; render(); });
  $('#filterToggle').addEventListener('click', () => $('#filters').classList.toggle('open'));
  $('#clearFilters').addEventListener('click', clearAll);

  products().then(items => { all = items; render(); }).catch(err => {
    $('#grid').innerHTML = `<div class="notice notice-error" style="grid-column:1/-1"><i class="bi bi-wifi-off"></i><span>${esc(err.message)}</span></div>`;
  });
})();
