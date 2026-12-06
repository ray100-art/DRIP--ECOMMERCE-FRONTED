/* Checkout: contact details, delivery, payment, then place the order and start M-Pesa. */
(function () {
  const { $, $$, esc, kes, img, api, Cart, Auth, RecentOrders, storeConfig, toast } = Drip;

  const COUNTIES = ['Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu', 'Garissa', 'Homa Bay', 'Isiolo', 'Kajiado',
    'Kakamega', 'Kericho', 'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale', 'Laikipia', 'Lamu', 'Machakos',
    'Makueni', 'Mandera', 'Marsabit', 'Meru', 'Migori', 'Mombasa', "Murang'a", 'Nairobi', 'Nakuru', 'Nandi', 'Narok', 'Nyamira',
    'Nyandarua', 'Nyeri', 'Samburu', 'Siaya', 'Taita-Taveta', 'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana',
    'Uasin Gishu', 'Vihiga', 'Wajir', 'West Pokot'];
  const PHONE_RE = /^(?:\+?254|0)?[17]\d{8}$/;

  let cfg, lines = [], subtotal = 0;
  const form = $('#checkoutForm');

  if (!Cart.lines().length) {
    $('#checkoutPage').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="bi bi-bag"></i><h3>Your bag is empty</h3>
      <a class="btn btn-dark" href="shop.html">Start shopping</a></div>`;
    return;
  }

  $('#county').innerHTML = '<option value="">Choose county</option>' + COUNTIES.map(c => `<option>${c}</option>`).join('');

  // Prefill from the signed-in account or the last checkout on this device.
  const saved = JSON.parse(localStorage.getItem('drip-checkout') || '{}');
  const user = Auth.user();
  form.customerName.value = saved.customerName || (user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : '');
  form.phone.value = saved.phone || (user?.phone ? '0' + user.phone.slice(3) : '');
  form.email.value = saved.email || user?.email || '';
  form.county.value = saved.county || '';
  form.town.value = saved.town || '';
  form.address.value = saved.address || '';

  Promise.all([storeConfig(), Cart.detailed()]).then(([c, l]) => {
    cfg = c;
    lines = l;
    const problem = lines.find(x => !x.available || x.qty > x.product.stock);
    if (problem) {
      toast('Some items in your bag changed. Please review your bag.', { error: true });
      location.href = 'cart.html';
      return;
    }
    subtotal = lines.reduce((s, x) => s + x.lineTotal, 0);
    renderDelivery(saved.deliveryMethod);
    renderPayment(saved.paymentMethod);
    renderSummary();
  }).catch(err => {
    $('#checkoutPage').innerHTML = `<div class="notice notice-error" style="grid-column:1/-1"><i class="bi bi-wifi-off"></i><span>${esc(err.message)}</span></div>`;
  });

  function feeFor(o) {
    if (!o) return 0;
    return o.freeEligible && cfg.freeDeliveryOver > 0 && subtotal >= cfg.freeDeliveryOver ? 0 : o.fee;
  }

  function selectedOption() {
    const code = form.deliveryMethod.value;
    return cfg.deliveryOptions.find(o => o.code === code);
  }

  function renderDelivery(pref) {
    const opts = cfg.deliveryOptions;
    const chosen = opts.find(o => o.code === pref) ? pref : (opts[1] || opts[0])?.code;
    $('#deliveryOptions').innerHTML = opts.map(o => `
      <label class="radio-card">
        <input type="radio" name="deliveryMethod" value="${o.code}" ${o.code === chosen ? 'checked' : ''}>
        <span class="rc-main"><strong>${esc(o.label)}</strong><span class="rc-sub">${esc(o.eta)}</span></span>
        <span class="rc-price">${feeFor(o) === 0 ? 'Free' : kes(feeFor(o))}</span>
      </label>`).join('');
    $$('input[name="deliveryMethod"]').forEach(r => r.addEventListener('change', () => { updateAddress(); renderPayment(); renderSummary(); }));
    updateAddress();
  }

  function updateAddress() {
    const o = selectedOption();
    $('#addressFields').classList.toggle('hidden', !o || !o.needsAddress);
    $('#countyField').classList.toggle('hidden', !o || o.code !== 'COUNTRYWIDE');
    $('#pickupNote').classList.toggle('hidden', !o || o.needsAddress);
    $('#pickupNote').innerHTML = o && !o.needsAddress
      ? `<i class="bi bi-shop"></i><span>Collect from <strong>${esc(cfg.pickupLocation || 'our shop')}</strong>. We'll call or text you when your order is ready.</span>` : '';
  }

  function renderPayment(pref) {
    const o = selectedOption();
    const codOk = cfg.codEnabled && o && o.codAllowed;
    const current = pref || (form.paymentMethod ? form.paymentMethod.value : null);
    const methods = [];
    if (cfg.mpesaEnabled) methods.push({ code: 'MPESA', title: 'M-Pesa', sub: 'You\'ll get a prompt on your phone to enter your M-Pesa PIN.', icon: 'bi-phone' });
    methods.push({ code: 'COD', title: o && o.code === 'PICKUP' ? 'Pay at pickup' : 'Pay on delivery',
      sub: codOk ? 'Pay with M-Pesa or cash when you receive your order.' : 'Not available for countrywide courier. Please pay with M-Pesa.', icon: 'bi-cash-coin', disabled: !codOk });
    const enabled = methods.filter(m => !m.disabled);
    const pick = enabled.find(m => m.code === current) ? current : enabled[0]?.code;
    $('#paymentOptions').innerHTML = methods.map(m => `
      <label class="radio-card">
        <input type="radio" name="paymentMethod" value="${m.code}" ${m.code === pick ? 'checked' : ''} ${m.disabled ? 'disabled' : ''}>
        <span class="rc-main"><strong><i class="bi ${m.icon}"></i> ${m.title}</strong><span class="rc-sub">${m.sub}</span></span>
      </label>`).join('') +
      (!enabled.length ? `<div class="notice notice-warn"><i class="bi bi-info-circle"></i><span>Online payment isn't available for this delivery option yet.
        Please choose Nairobi delivery or pickup, or contact us to order.</span></div>` : '');
    $('#mpesaPhoneNote').classList.toggle('hidden', pick !== 'MPESA');
    $$('input[name="paymentMethod"]').forEach(r => r.addEventListener('change', () => {
      $('#mpesaPhoneNote').classList.toggle('hidden', r.value !== 'MPESA' || !r.checked);
      renderSummary();
    }));
    $('#placeBtn').disabled = !enabled.length;
  }

  function renderSummary() {
    const fee = feeFor(selectedOption());
    const pay = form.paymentMethod?.value;
    $('#summaryLines').innerHTML = lines.map(l => `
      <div style="display:grid;grid-template-columns:56px 1fr auto;gap:12px;align-items:center;margin-bottom:12px">
        <div style="position:relative"><img src="${esc(img(l.product.imageUrl))}" alt="" style="width:56px;height:68px;object-fit:cover;border-radius:6px">
          <span class="count-badge" style="top:-6px;right:-6px">${l.qty}</span></div>
        <div style="font-size:14px"><strong style="font-weight:600">${esc(l.product.name)}</strong>
          <div class="muted" style="font-size:12px">${esc([l.size && 'Size ' + l.size, l.color].filter(Boolean).join(' · '))}</div></div>
        <div style="font-weight:600">${kes(l.lineTotal)}</div>
      </div>`).join('');
    $('#summaryTotals').innerHTML = `
      <div><span>Subtotal</span><span>${kes(subtotal)}</span></div>
      <div><span>Delivery</span><span>${fee === 0 ? 'Free' : kes(fee)}</span></div>
      <div class="grand"><span>Total</span><span>${kes(subtotal + fee)}</span></div>`;
    $('#placeBtn').innerHTML = pay === 'MPESA'
      ? `<i class="bi bi-phone"></i> Pay ${kes(subtotal + fee)} with M-Pesa`
      : `<i class="bi bi-lock"></i> Place order · ${kes(subtotal + fee)}`;
  }

  function fieldError(input, msg) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    $('#formError').textContent = msg;
    return false;
  }

  function validate() {
    $$('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    $('#formError').textContent = '';
    if (!form.customerName.value.trim()) return fieldError(form.customerName, 'Please enter your full name.');
    if (!PHONE_RE.test(form.phone.value.replace(/[\s\-()]/g, ''))) return fieldError(form.phone, 'Please enter a valid Kenyan mobile number, e.g. 0712 345 678.');
    if (form.email.value && !form.email.checkValidity()) return fieldError(form.email, 'Please enter a valid email address or leave it blank.');
    const o = selectedOption();
    if (!o) { $('#formError').textContent = 'Please choose a delivery option.'; return false; }
    if (o.code === 'COUNTRYWIDE' && !form.county.value) return fieldError(form.county, 'Please choose your county.');
    if (o.needsAddress && !form.town.value.trim()) return fieldError(form.town, 'Please enter your town or estate.');
    if (o.needsAddress && !form.address.value.trim()) return fieldError(form.address, 'Please enter your delivery address or a landmark.');
    if (!form.paymentMethod?.value) { $('#formError').textContent = 'Please choose how you\'ll pay.'; return false; }
    return true;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validate()) return;
    const o = selectedOption();
    const body = {
      customerName: form.customerName.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim() || null,
      deliveryMethod: o.code,
      county: o.code === 'NAIROBI' ? 'Nairobi' : o.code === 'COUNTRYWIDE' ? form.county.value : null,
      town: o.needsAddress ? form.town.value.trim() : null,
      address: o.needsAddress ? form.address.value.trim() : null,
      notes: form.notes.value.trim() || null,
      paymentMethod: form.paymentMethod.value,
      items: lines.map(l => ({ productId: l.id, qty: l.qty, size: l.size, color: l.color })),
    };
    localStorage.setItem('drip-checkout', JSON.stringify({
      customerName: body.customerName, phone: body.phone, email: body.email || '', county: form.county.value,
      town: form.town.value, address: form.address.value, deliveryMethod: body.deliveryMethod, paymentMethod: body.paymentMethod,
    }));

    const btn = $('#placeBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:3px;margin:0"></span> Placing your order…';
    try {
      const order = await api('/api/orders', { method: 'POST', body });
      RecentOrders.add(order);
      Cart.clear();
      sessionStorage.removeItem('drip-catalogue'); // stock changed
      let next = `order.html?t=${order.publicToken}&new=1`;
      if (body.paymentMethod === 'MPESA') {
        try {
          await api(`/api/payments/mpesa/${order.publicToken}`, { method: 'POST', body: { phone: body.phone } });
          next += '&pay=1';
        } catch (err) {
          next += '&payError=' + encodeURIComponent(err.message);
        }
      }
      location.href = next;
    } catch (err) {
      $('#formError').textContent = err.message;
      btn.disabled = false;
      renderSummary();
      if (err.status === 409 || err.status === 400) sessionStorage.removeItem('drip-catalogue');
    }
  });
})();
