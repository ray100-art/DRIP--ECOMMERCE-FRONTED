/* Shop admin: dashboard, orders, products (with photo upload) and customers. */
(function () {
  const { $, $$, esc, kes, img, api, Auth, formatDate, toast, whatsappLink } = Drip;
  const root = $('#adminPage');
  const STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
  let products = [], orders = [];

  const phone = p => p && p.startsWith('254') ? '0' + p.slice(3) : (p || '');
  const pill = s => `<span class="status-pill status-${esc(s)}">${esc(String(s).toLowerCase())}</span>`;
  const errorBox = e => `<div class="notice notice-error"><i class="bi bi-exclamation-circle"></i><span>${esc(e.message)}</span></div>`;

  async function guard() {
    if (!Auth.token()) return denied('Please sign in with your admin account.');
    try {
      const me = await api('/api/auth/me');
      if (!me.admin) return denied('This account doesn\'t have admin access.');
      $('#adminUser').textContent = me.email;
      showTab(location.hash.slice(1) || 'dashboard');
    } catch (e) {
      denied(e.status === 401 ? 'Your session expired. Please sign in again.' : e.message);
    }
  }

  function denied(msg) {
    root.innerHTML = `<div class="empty-state"><i class="bi bi-shield-lock"></i><h3>Admin only</h3><p>${esc(msg)}</p>
      <a class="btn btn-dark" href="account.html?next=admin.html">Sign in</a></div>`;
    $('#adminTabs').classList.add('hidden');
  }

  $('#adminTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) showTab(b.dataset.tab);
  });
  $('#signOut').addEventListener('click', () => { Auth.clear(); location.href = 'account.html'; });

  function showTab(tab) {
    if (!['dashboard', 'orders', 'products', 'customers'].includes(tab)) tab = 'dashboard';
    history.replaceState(null, '', '#' + tab);
    $$('#adminTabs [data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    root.innerHTML = '<div class="skeleton" style="height:200px"></div>';
    ({ dashboard, orders: ordersTab, products: productsTab, customers }[tab])();
  }

  /* ── Dashboard ───────────────────────────────────────────────────────── */
  async function dashboard() {
    try {
      const [s, list, prods] = await Promise.all([api('/api/admin/stats'), api('/api/admin/orders'), api('/api/admin/products')]);
      orders = list;
      products = prods;
      const low = prods.filter(p => p.active && p.stock <= 3).sort((a, b) => a.stock - b.stock);
      root.innerHTML = `
        <div class="stats">
          <div class="stat"><span>Revenue (30 days)</span><strong>${kes(s.revenue30Days)}</strong></div>
          <div class="stat"><span>Revenue (all time)</span><strong>${kes(s.revenueTotal)}</strong></div>
          <div class="stat ${s.pendingOrders ? 'alert' : ''}"><span>New orders to confirm</span><strong>${s.pendingOrders}</strong></div>
          <div class="stat"><span>To pack &amp; ship</span><strong>${s.toShip}</strong></div>
          <div class="stat"><span>Orders today</span><strong>${s.ordersToday}</strong></div>
          <div class="stat ${s.lowStock ? 'alert' : ''}"><span>Low stock (≤3)</span><strong>${s.lowStock}</strong></div>
          <div class="stat"><span>Products</span><strong>${s.products}</strong></div>
          <div class="stat"><span>Customer accounts</span><strong>${s.customers}</strong></div>
        </div>
        <div class="panel"><div class="panel-head"><h2>Latest orders</h2><button class="btn btn-ghost btn-sm" data-goto="orders">All orders</button></div>
          ${ordersTable(list.slice(0, 8))}</div>
        <div class="panel"><div class="panel-head"><h2>Low stock</h2><button class="btn btn-ghost btn-sm" data-goto="products">Manage products</button></div>
          ${low.length ? `<div class="table-wrap"><table class="data"><tbody>${low.map(p => `
            <tr class="clickable" data-edit="${p.id}"><td><img src="${esc(img(p.imageUrl))}" alt=""></td><td>${esc(p.name)}</td>
            <td><strong style="color:${p.stock === 0 ? 'var(--red)' : 'var(--amber)'}">${p.stock === 0 ? 'Sold out' : p.stock + ' left'}</strong></td></tr>`).join('')}</tbody></table></div>`
            : '<p class="muted">Everything is well stocked.</p>'}</div>`;
      bindOrderRows();
      $$('[data-goto]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.goto)));
      $$('[data-edit]').forEach(r => r.addEventListener('click', () => editProduct(products.find(p => p.id === Number(r.dataset.edit)))));
    } catch (e) { root.innerHTML = errorBox(e); }
  }

  /* ── Orders ──────────────────────────────────────────────────────────── */
  function ordersTable(list) {
    if (!list.length) return '<p class="muted">No orders yet.</p>';
    return `<div class="table-wrap"><table class="data">
      <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Delivery</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody>${list.map(o => `
        <tr class="clickable" data-order="${o.id}">
          <td><strong>${esc(o.orderNumber)}</strong></td>
          <td>${formatDate(o.createdAt)}</td>
          <td>${esc(o.customerName)}<div class="muted" style="font-size:12px">${esc(phone(o.phone))}</div></td>
          <td>${esc(o.deliveryMethod === 'PICKUP' ? 'Pickup' : o.town || o.county || '')}</td>
          <td>${kes(o.total)}</td>
          <td>${pill(o.paymentStatus)}<div class="muted" style="font-size:12px">${o.paymentMethod === 'MPESA' ? 'M-Pesa' : 'On delivery'}</div></td>
          <td>${pill(o.status)}</td>
        </tr>`).join('')}</tbody></table></div>`;
  }

  function bindOrderRows() {
    $$('[data-order]').forEach(r => r.addEventListener('click', () => openOrder(orders.find(o => o.id === Number(r.dataset.order)))));
  }

  async function ordersTab(filter = 'ALL') {
    try {
      orders = await api('/api/admin/orders' + (filter !== 'ALL' ? '?status=' + filter : ''));
      root.innerHTML = `<div class="panel"><div class="panel-head"><h2>Orders</h2>
        <select id="statusFilter" aria-label="Filter by status"><option value="ALL">All statuses</option>
          ${STATUSES.map(s => `<option value="${s}" ${s === filter ? 'selected' : ''}>${s.charAt(0) + s.slice(1).toLowerCase()}</option>`).join('')}</select></div>
        ${ordersTable(orders)}</div>`;
      $('#statusFilter').addEventListener('change', e => ordersTab(e.target.value));
      bindOrderRows();
    } catch (e) { root.innerHTML = errorBox(e); }
  }

  function openOrder(o) {
    const dlg = $('#modal');
    dlg.innerHTML = `
      <div class="modal-head"><h2>Order ${esc(o.orderNumber)}</h2><button class="icon-btn" data-close aria-label="Close"><i class="bi bi-x-lg"></i></button></div>
      <div class="modal-body">
        <p style="margin-top:0">${pill(o.status)} ${pill(o.paymentStatus)} <span class="muted">· ${formatDate(o.createdAt)}</span></p>
        ${o.paymentMessage ? `<div class="notice" style="margin-bottom:14px"><i class="bi bi-info-circle"></i><span>${esc(o.paymentMessage)}</span></div>` : ''}
        <dl class="kv">
          <dt>Customer</dt><dd>${esc(o.customerName)}</dd>
          <dt>Phone</dt><dd><a href="tel:${esc(phone(o.phone))}">${esc(phone(o.phone))}</a> ·
            <a href="${whatsappLink(o.phone, `Hello ${o.customerName.split(' ')[0]}, this is about your order ${o.orderNumber}.`)}" target="_blank" rel="noopener">WhatsApp</a></dd>
          ${o.email ? `<dt>Email</dt><dd><a href="mailto:${esc(o.email)}">${esc(o.email)}</a></dd>` : ''}
          <dt>Delivery</dt><dd>${esc(o.deliveryLabel)}</dd>
          ${o.address ? `<dt>Address</dt><dd>${esc([o.address, o.town, o.county].filter(Boolean).join(', '))}</dd>` : ''}
          ${o.notes ? `<dt>Notes</dt><dd>${esc(o.notes)}</dd>` : ''}
          <dt>Payment</dt><dd>${o.paymentMethod === 'MPESA' ? 'M-Pesa' : 'Pay on delivery'}${o.mpesaReceipt ? ' · receipt <strong>' + esc(o.mpesaReceipt) + '</strong>' : ''}</dd>
        </dl>
        <div class="table-wrap" style="margin-top:16px"><table class="data"><tbody>
          ${o.items.map(i => `<tr><td><img src="${esc(img(i.imageUrl))}" alt=""></td><td>${esc(i.name)}<div class="muted" style="font-size:12px">${esc([i.size && 'Size ' + i.size, i.color].filter(Boolean).join(' · '))}</div></td>
            <td>${i.qty} × ${kes(i.unitPrice)}</td><td><strong>${kes(i.lineTotal)}</strong></td></tr>`).join('')}
          <tr><td></td><td>Delivery</td><td></td><td>${kes(o.deliveryFee)}</td></tr>
          <tr><td></td><td><strong>Total</strong></td><td></td><td><strong>${kes(o.total)}</strong></td></tr>
        </tbody></table></div>
        ${o.status === 'CANCELLED' ? '' : `
        <div class="row-2" style="margin-top:18px">
          <div class="field"><label for="newStatus">Order status</label>
            <select id="newStatus">${STATUSES.map(s => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s.charAt(0) + s.slice(1).toLowerCase()}</option>`).join('')}</select>
            <span class="hint">Cancelling puts the items back in stock.</span></div>
          <div class="field"><label for="newPayment">Payment</label>
            <select id="newPayment"><option value="UNPAID" ${o.paymentStatus !== 'PAID' ? 'selected' : ''}>Not paid</option><option value="PAID" ${o.paymentStatus === 'PAID' ? 'selected' : ''}>Paid</option></select>
            <span class="hint">Mark pay-on-delivery orders as paid once you receive the money.</span></div>
        </div>`}
        <div class="form-error" id="orderError" role="alert"></div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" data-close>Close</button>${o.status === 'CANCELLED' ? '' : '<button class="btn btn-dark" id="saveOrder">Save changes</button>'}</div>`;
    dlg.showModal();
    $$('[data-close]', dlg).forEach(b => b.addEventListener('click', () => dlg.close()));
    $('#saveOrder')?.addEventListener('click', async () => {
      const body = { status: $('#newStatus').value };
      if ($('#newPayment').value !== (o.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID')) body.paymentStatus = $('#newPayment').value;
      try {
        await api('/api/admin/orders/' + o.id, { method: 'PUT', body });
        dlg.close();
        toast('Order ' + o.orderNumber + ' updated');
        showTab(location.hash.slice(1));
      } catch (e) { $('#orderError').textContent = e.message; }
    });
  }

  /* ── Products ────────────────────────────────────────────────────────── */
  async function productsTab() {
    try {
      products = await api('/api/admin/products');
      root.innerHTML = `<div class="panel"><div class="panel-head"><h2>Products (${products.length})</h2>
          <div style="display:flex;gap:10px;flex-wrap:wrap"><input type="search" id="prodSearch" placeholder="Search products" aria-label="Search products">
          <button class="btn btn-primary btn-sm" id="addProduct"><i class="bi bi-plus-lg"></i> Add product</button></div></div>
        <div id="prodTable"></div></div>`;
      const draw = () => {
        const term = $('#prodSearch').value.trim().toLowerCase();
        const list = products.filter(p => !term || (p.name + ' ' + p.category).toLowerCase().includes(term));
        $('#prodTable').innerHTML = `<div class="table-wrap"><table class="data">
          <thead><tr><th></th><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Visible</th><th></th></tr></thead>
          <tbody>${list.map(p => `<tr class="clickable" data-edit="${p.id}">
            <td><img src="${esc(img(p.imageUrl))}" alt=""></td>
            <td><strong>${esc(p.name)}</strong>${p.featured ? ' <i class="bi bi-star-fill" title="Featured" style="color:var(--amber)"></i>' : ''}</td>
            <td>${esc(p.category)}</td>
            <td>${kes(p.price)}${p.oldPrice ? `<div class="muted" style="font-size:12px;text-decoration:line-through">${kes(p.oldPrice)}</div>` : ''}</td>
            <td style="color:${p.stock === 0 ? 'var(--red)' : p.stock <= 3 ? 'var(--amber)' : 'inherit'};font-weight:600">${p.stock}</td>
            <td>${p.active ? 'Yes' : '<span class="pill-off">Hidden</span>'}</td>
            <td><i class="bi bi-pencil"></i></td></tr>`).join('')}</tbody></table></div>`;
        $$('[data-edit]').forEach(r => r.addEventListener('click', () => editProduct(products.find(p => p.id === Number(r.dataset.edit)))));
      };
      $('#prodSearch').addEventListener('input', draw);
      $('#addProduct').addEventListener('click', () => editProduct(null));
      draw();
    } catch (e) { root.innerHTML = errorBox(e); }
  }

  /** Shrinks a photo in the browser before upload so it loads fast for shoppers. */
  function resizeImage(file, max = 1400) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('That file isn\'t a photo we can use'));
        image.onload = () => {
          const scale = Math.min(1, max / Math.max(image.width, image.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(image.width * scale);
          canvas.height = Math.round(image.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(b => b ? resolve(b) : reject(new Error('Could not process the photo')), 'image/jpeg', 0.85);
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadPhoto(file) {
    const blob = await resizeImage(file);
    const fd = new FormData();
    fd.append('file', blob, 'photo.jpg');
    const res = await api('/api/admin/images', { method: 'POST', body: fd });
    return res.url;
  }

  function editProduct(p) {
    const isNew = !p;
    p = p || { active: true, featured: false, stock: 1, gallery: [] };
    let photos = [p.imageUrl, ...(p.gallery || [])].filter(Boolean);
    const cats = [...new Set(products.map(x => x.category))].sort();
    const dlg = $('#modal');
    dlg.innerHTML = `
      <form method="dialog" id="productForm" novalidate>
        <div class="modal-head"><h2>${isNew ? 'Add product' : 'Edit product'}</h2><button type="button" class="icon-btn" data-close aria-label="Close"><i class="bi bi-x-lg"></i></button></div>
        <div class="modal-body">
          <div class="field"><label>Photos <span class="muted">(the first photo is the main one)</span></label>
            <div class="photo-row" id="photoRow"></div>
            <span class="hint">Use clear photos of the actual item on a plain background. Photos are resized automatically.</span></div>
          <div class="field"><label for="pName">Product name *</label><input id="pName" name="name" required value="${esc(p.name || '')}"></div>
          <div class="row-2">
            <div class="field"><label for="pCat">Category *</label><input id="pCat" name="category" list="catList" required value="${esc(p.category || '')}">
              <datalist id="catList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist><span class="hint">Pick one or type a new category.</span></div>
            <div class="field"><label for="pBrand">Brand <span class="muted">(optional)</span></label><input id="pBrand" name="brand" value="${esc(p.brand || '')}"></div>
          </div>
          <div class="row-2">
            <div class="field"><label for="pPrice">Selling price (KES) *</label><input id="pPrice" name="price" type="number" min="1" step="1" required value="${p.price ?? ''}"></div>
            <div class="field"><label for="pOld">Was price (KES) <span class="muted">(shows a sale)</span></label><input id="pOld" name="oldPrice" type="number" min="0" step="1" value="${p.oldPrice ?? ''}"></div>
          </div>
          <div class="row-2">
            <div class="field"><label for="pStock">Quantity in stock *</label><input id="pStock" name="stock" type="number" min="0" step="1" required value="${p.stock ?? 0}"></div>
            <div class="field"><label for="pBadge">Label <span class="muted">(optional, e.g. New)</span></label><input id="pBadge" name="badge" value="${esc(p.badge || '')}"></div>
          </div>
          <div class="row-2">
            <div class="field"><label for="pSizes">Sizes <span class="muted">(comma separated)</span></label><input id="pSizes" name="sizes" placeholder="S,M,L,XL" value="${esc(p.sizes || '')}"></div>
            <div class="field"><label for="pColors">Colours <span class="muted">(comma separated)</span></label><input id="pColors" name="colors" placeholder="Black,White" value="${esc(p.colors || '')}"></div>
          </div>
          <div class="field"><label for="pDesc">Description</label><textarea id="pDesc" name="description" rows="5">${esc(p.description || '')}</textarea></div>
          <div class="switch-row">
            <label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Visible in the shop</label>
            <label class="check"><input type="checkbox" name="featured" ${p.featured ? 'checked' : ''}> Feature on the home page</label>
          </div>
          <div class="form-error" id="productError" role="alert"></div>
        </div>
        <div class="modal-foot">
          ${isNew ? '' : '<button type="button" class="btn btn-ghost" id="deleteProduct" style="margin-right:auto;color:var(--red)">Delete</button>'}
          <button type="button" class="btn btn-ghost" data-close>Cancel</button>
          <button type="submit" class="btn btn-dark" id="saveProduct">${isNew ? 'Add product' : 'Save changes'}</button>
        </div>
      </form>`;

    function drawPhotos() {
      $('#photoRow').innerHTML = photos.map((u, i) => `
        <div class="photo-tile"><img src="${esc(img(u))}" alt="">${i === 0 ? '<span class="main-tag">Main</span>' : ''}
          <button type="button" data-remove-photo="${i}" aria-label="Remove photo">✕</button></div>`).join('') +
        `<label class="upload-tile"><i class="bi bi-camera" style="font-size:22px"></i>Add photos<input type="file" accept="image/*" multiple hidden id="photoInput"></label>`;
      $$('[data-remove-photo]').forEach(b => b.addEventListener('click', () => { photos.splice(Number(b.dataset.removePhoto), 1); drawPhotos(); }));
      $('#photoInput').addEventListener('change', async e => {
        const files = Array.from(e.target.files);
        const tile = e.target.closest('.upload-tile');
        tile.innerHTML = '<div class="spinner" style="width:24px;height:24px;border-width:3px;margin:0"></div>Uploading…';
        try {
          for (const f of files) photos.push(await uploadPhoto(f));
        } catch (err) {
          $('#productError').textContent = err.message;
        }
        drawPhotos();
      });
    }
    drawPhotos();

    dlg.showModal();
    $$('[data-close]', dlg).forEach(b => b.addEventListener('click', () => dlg.close()));
    const form = $('#productForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = form.elements;
      const body = {
        name: f.name.value, category: f.category.value, brand: f.brand.value, description: f.description.value,
        price: Number(f.price.value), oldPrice: f.oldPrice.value ? Number(f.oldPrice.value) : null, stock: Number(f.stock.value),
        badge: f.badge.value, sizes: f.sizes.value, colors: f.colors.value, active: f.active.checked, featured: f.featured.checked,
        imageUrl: photos[0] || null, gallery: photos.slice(1),
      };
      if (!body.name.trim() || !body.category.trim() || !(body.price > 0)) {
        $('#productError').textContent = 'Name, category and a price above 0 are required.';
        return;
      }
      if (!photos.length && !$('#productError').dataset.warned) {
        $('#productError').dataset.warned = '1';
        $('#productError').textContent = 'Tip: products with a photo sell much better. Press save again to continue without one.';
        return;
      }
      $('#saveProduct').disabled = true;
      try {
        await api(isNew ? '/api/admin/products' : '/api/admin/products/' + p.id, { method: isNew ? 'POST' : 'PUT', body });
        sessionStorage.removeItem('drip-catalogue');
        dlg.close();
        toast(isNew ? 'Product added' : 'Product saved');
        showTab('products');
      } catch (err) {
        $('#productError').textContent = err.message;
        $('#saveProduct').disabled = false;
      }
    });
    $('#deleteProduct')?.addEventListener('click', async e => {
      const b = e.currentTarget;
      if (b.dataset.confirm !== '1') {
        b.dataset.confirm = '1';
        b.textContent = 'Click again to delete for good';
        $('#productError').textContent = 'Tip: untick "Visible in the shop" to hide it instead. Past orders keep their details either way.';
        return;
      }
      try {
        await api('/api/admin/products/' + p.id, { method: 'DELETE' });
        sessionStorage.removeItem('drip-catalogue');
        dlg.close();
        toast('Product deleted');
        showTab('products');
      } catch (err) { $('#productError').textContent = err.message; }
    });
  }

  /* ── Customers ───────────────────────────────────────────────────────── */
  async function customers() {
    try {
      const list = await api('/api/admin/customers');
      root.innerHTML = `<div class="panel"><div class="panel-head"><h2>Customer accounts (${list.length})</h2></div>
        ${list.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Role</th></tr></thead>
        <tbody>${list.map(u => `<tr><td>${esc([u.firstName, u.lastName].filter(Boolean).join(' '))}</td><td><a href="mailto:${esc(u.email)}">${esc(u.email)}</a></td>
          <td>${esc(phone(u.phone))}</td><td>${formatDate(u.createdAt)}</td><td>${u.role === 'ROLE_ADMIN' ? 'Admin' : 'Customer'}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="muted">No accounts yet. Guests can also check out without one.</p>'}
        <p class="muted" style="font-size:13px">Guests who check out without an account appear only on their orders.</p></div>`;
    } catch (e) { root.innerHTML = errorBox(e); }
  }

  guard();
})();
