/* Order page: confirmation, M-Pesa payment status, tracking and cancellation. */
(function () {
  const { $, esc, kes, img, api, param, formatDate, storeConfig, whatsappLink, RecentOrders, toast } = Drip;
  const token = param('t');
  const root = $('#orderPage');
  let order, cfg, polling = null, pollUntil = 0;

  if (!token) {
    root.innerHTML = `<div class="empty-state"><i class="bi bi-receipt"></i><h3>Order not found</h3>
      <p>Open the link from your order confirmation, or find your orders in your account.</p><a class="btn btn-dark" href="account.html">My orders</a></div>`;
    return;
  }

  const STEPS = [['PENDING', 'Order placed'], ['CONFIRMED', 'Confirmed'], ['SHIPPED', 'On the way'], ['DELIVERED', 'Delivered']];
  const RANK = { PENDING: 0, CONFIRMED: 1, PROCESSING: 1, SHIPPED: 2, DELIVERED: 3 };
  const PAY_LABEL = { UNPAID: 'Not paid', PENDING: 'Waiting for M-Pesa', PAID: 'Paid', FAILED: 'Payment failed' };

  function paymentBox() {
    if (order.status === 'CANCELLED') {
      return `<div class="notice notice-error"><i class="bi bi-x-circle"></i><span>This order was cancelled.${order.paymentMessage ? ' ' + esc(order.paymentMessage) + '.' : ''}</span></div>`;
    }
    if (order.paymentStatus === 'PAID') {
      return `<div class="notice notice-success"><i class="bi bi-check-circle"></i><span>Payment received${order.mpesaReceipt ? ` · M-Pesa receipt <strong>${esc(order.mpesaReceipt)}</strong>` : ''}. Thank you!</span></div>`;
    }
    if (order.paymentStatus === 'PENDING' && polling) {
      return `<div class="card pay-box"><div class="spinner"></div><h3 style="margin:0 0 6px">Check your phone</h3>
        <p class="muted" style="margin:0">We've sent an M-Pesa prompt to <strong>${esc(formatPhone(order.mpesaPhone || order.phone))}</strong>.
        Enter your PIN to pay <strong>${kes(order.total)}</strong>.</p></div>`;
    }
    if (order.paymentMethod === 'COD') {
      return `<div class="notice"><i class="bi bi-cash-coin"></i><span>You'll pay <strong>${kes(order.total)}</strong> ${order.deliveryMethod === 'PICKUP' ? 'when you collect your order' : 'on delivery'}, by M-Pesa or cash.</span></div>` + (cfg.mpesaEnabled ? payForm('Prefer to pay now?') : '');
    }
    const failed = order.paymentStatus === 'FAILED' || order.paymentStatus === 'PENDING';
    return (failed && order.paymentMessage ? `<div class="notice notice-warn" style="margin-bottom:12px"><i class="bi bi-exclamation-triangle"></i><span>${esc(order.paymentMessage)}</span></div>` : '') +
      (cfg.mpesaEnabled ? payForm('Complete your payment') : `<div class="notice notice-warn"><i class="bi bi-info-circle"></i><span>We'll contact you to arrange payment.</span></div>`);
  }

  function payForm(title) {
    return `<form class="card" id="payForm" style="margin-top:14px">
      <h2 style="font-size:16px">${title}</h2>
      <div class="field"><label for="payPhone">M-Pesa phone number</label>
        <input id="payPhone" type="tel" inputmode="tel" value="${esc(formatPhone(order.mpesaPhone || order.phone))}" required></div>
      <button class="btn btn-mpesa btn-block" id="payBtn"><i class="bi bi-phone"></i> Pay ${kes(order.total)} with M-Pesa</button>
      <div class="form-error" id="payError" role="alert"></div>
    </form>`;
  }

  function formatPhone(p) {
    return p && p.startsWith('254') ? '0' + p.slice(3) : (p || '');
  }

  function render() {
    const rank = RANK[order.status] ?? -1;
    const canCancel = ['PENDING', 'CONFIRMED'].includes(order.status) && order.paymentStatus !== 'PAID';
    const isNew = param('new') === '1';
    root.innerHTML = `
      <div class="page-head" style="padding-top:20px">
        ${isNew && order.status !== 'CANCELLED' ? `<div class="notice notice-success" style="margin-bottom:18px"><i class="bi bi-bag-check"></i>
          <span><strong>Thank you, ${esc(order.customerName.split(' ')[0])}! Your order has been received.</strong>
          Save this page to track your order.</span></div>` : ''}
        <div class="crumbs"><a href="account.html">My orders</a> / ${esc(order.orderNumber)}</div>
        <h1>Order ${esc(order.orderNumber)}</h1>
        <p class="muted" style="margin:4px 0 0">Placed ${formatDate(order.createdAt)} ·
          <span class="status-pill status-${order.status}">${order.status.toLowerCase()}</span>
          <span class="status-pill status-${order.paymentStatus}">${PAY_LABEL[order.paymentStatus] || order.paymentStatus}</span></p>
      </div>
      <div class="two-col" style="padding-top:20px">
        <div>
          ${order.status !== 'CANCELLED' ? `<div class="timeline">${STEPS.map(([s, label]) => `<div class="${rank >= RANK[s] ? 'done' : ''}">${label}</div>`).join('')}</div>` : ''}
          <div id="payArea">${paymentBox()}</div>
          <div class="card" style="margin-top:18px">
            <h2>Items</h2>
            ${order.items.map(i => `
              <div style="display:grid;grid-template-columns:60px 1fr auto;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
                <img src="${esc(img(i.imageUrl))}" alt="" style="width:60px;height:72px;object-fit:cover;border-radius:6px;background:var(--sand)">
                <div><strong style="font-weight:600">${esc(i.name)}</strong>
                  <div class="muted" style="font-size:13px">${esc([i.size && 'Size ' + i.size, i.color].filter(Boolean).join(' · '))} ${i.qty} × ${kes(i.unitPrice)}</div></div>
                <strong>${kes(i.lineTotal)}</strong>
              </div>`).join('')}
            <div class="totals" style="margin-top:14px">
              <div><span>Subtotal</span><span>${kes(order.subtotal)}</span></div>
              <div><span>Delivery</span><span>${order.deliveryFee ? kes(order.deliveryFee) : 'Free'}</span></div>
              <div class="grand"><span>Total</span><span>${kes(order.total)}</span></div>
            </div>
          </div>
        </div>
        <aside class="summary-card">
          <h2>Delivery details</h2>
          <dl class="kv">
            <dt>Name</dt><dd>${esc(order.customerName)}</dd>
            <dt>Phone</dt><dd>${esc(formatPhone(order.phone))}</dd>
            ${order.email ? `<dt>Email</dt><dd>${esc(order.email)}</dd>` : ''}
            <dt>Delivery</dt><dd>${esc(order.deliveryLabel)}</dd>
            ${order.address ? `<dt>Address</dt><dd>${esc([order.address, order.town, order.county].filter(Boolean).join(', '))}</dd>` : ''}
            ${order.notes ? `<dt>Notes</dt><dd>${esc(order.notes)}</dd>` : ''}
            <dt>Payment</dt><dd>${order.paymentMethod === 'MPESA' ? 'M-Pesa' : 'Pay on delivery'}</dd>
          </dl>
          ${cfg.whatsapp ? `<a class="btn btn-whatsapp btn-block" style="margin-top:18px" target="_blank" rel="noopener"
            href="${whatsappLink(cfg.whatsapp, `Hello! I have a question about order ${order.orderNumber}.`)}"><i class="bi bi-whatsapp"></i> Ask about this order</a>` : ''}
          ${canCancel ? '<button class="btn btn-ghost btn-block" id="cancelBtn" style="margin-top:10px">Cancel order</button>' : ''}
          <a class="btn btn-ghost btn-block" href="shop.html" style="margin-top:10px">Continue shopping</a>
        </aside>
      </div>`;
    bind();
  }

  function bind() {
    const payForm = $('#payForm');
    if (payForm) payForm.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('#payBtn');
      btn.disabled = true;
      $('#payError').textContent = '';
      try {
        order = await api(`/api/payments/mpesa/${token}`, { method: 'POST', body: { phone: $('#payPhone').value } });
        startPolling();
      } catch (err) {
        $('#payError').textContent = err.message;
        btn.disabled = false;
      }
    });
    const cancel = $('#cancelBtn');
    if (cancel) cancel.addEventListener('click', async () => {
      if (cancel.dataset.confirm !== '1') {
        cancel.dataset.confirm = '1';
        cancel.textContent = 'Tap again to confirm cancelling';
        cancel.classList.add('btn-outline');
        return;
      }
      cancel.disabled = true;
      try {
        order = await api(`/api/orders/track/${token}/cancel`, { method: 'POST' });
        toast('Your order was cancelled');
        render();
      } catch (err) {
        toast(err.message, { error: true });
        cancel.disabled = false;
      }
    });
  }

  function startPolling() {
    pollUntil = Date.now() + 120000;
    clearInterval(polling);
    polling = setInterval(poll, 4000);
    render();
  }

  async function poll() {
    try {
      order = await api(`/api/payments/mpesa/${token}/status`);
    } catch { /* keep trying */ }
    if (order.paymentStatus !== 'PENDING' || Date.now() > pollUntil) {
      clearInterval(polling);
      polling = null;
      if (order.paymentStatus === 'PAID') toast('Payment received. Thank you!');
      else if (order.paymentStatus === 'PENDING') order.paymentMessage = 'We haven\'t received confirmation yet. If you paid, refresh this page in a minute. Otherwise, try again.';
    }
    render();
  }

  Promise.all([api('/api/orders/track/' + token), storeConfig()]).then(([o, c]) => {
    order = o;
    cfg = c;
    RecentOrders.add(order);
    document.title = `Order ${order.orderNumber} | ${window.DRIP_CONFIG.STORE_NAME}`;
    if (param('payError')) order.paymentMessage = param('payError');
    if (param('pay') === '1' && order.paymentStatus === 'PENDING') startPolling();
    else render();
    // Drop one-time flags so a refresh doesn't repeat them.
    history.replaceState(null, '', 'order.html?t=' + token + (param('new') ? '&new=1' : ''));
  }).catch(err => {
    root.innerHTML = `<div class="empty-state"><i class="bi bi-receipt"></i><h3>${err.status === 404 ? 'Order not found' : 'Couldn\'t load your order'}</h3>
      <p>${esc(err.message)}</p><a class="btn btn-dark" href="account.html">My orders</a></div>`;
  });
})();
