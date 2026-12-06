/* Full bag page. */
(function () {
  const { $, esc, kes, Cart, storeConfig, lineItemHtml, bindLineControls, freeDeliveryHtml } = Drip;

  async function render() {
    if (!Cart.lines().length) {
      $('#cartPage').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="bi bi-bag"></i><h3>Your bag is empty</h3>
        <p>Browse the shop and add the things you love.</p><a class="btn btn-dark" href="shop.html">Start shopping</a></div>`;
      return;
    }
    try {
      const [lines, cfg] = await Promise.all([Cart.detailed(), storeConfig()]);
      const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
      const blocked = lines.some(l => !l.available || (l.product && l.qty > l.product.stock));
      $('#cartPage').innerHTML = `
        <div class="card" id="lines">${lines.map(lineItemHtml).join('')}</div>
        <aside class="summary-card">
          <h2>Order summary</h2>
          <div class="totals">
            <div><span>Subtotal</span><span>${kes(subtotal)}</span></div>
            <div><span>Delivery</span><span class="muted">Chosen at checkout</span></div>
            <div class="grand"><span>Total</span><span>${kes(subtotal)}</span></div>
          </div>
          <div style="margin:14px 0">${freeDeliveryHtml(subtotal, cfg)}</div>
          ${blocked ? '<div class="notice notice-warn" style="margin-bottom:12px"><i class="bi bi-exclamation-triangle"></i><span>Please fix the items marked above before checking out.</span></div>' : ''}
          <a class="btn btn-primary btn-block ${blocked ? 'disabled' : ''}" href="${blocked ? '#' : 'checkout.html'}" ${blocked ? 'aria-disabled="true" style="opacity:.5;pointer-events:none"' : ''}>Checkout</a>
          <a class="btn btn-ghost btn-block" style="margin-top:10px" href="shop.html">Continue shopping</a>
        </aside>`;
      bindLineControls($('#lines'), () => {}); // cart:change re-renders
    } catch (e) {
      $('#cartPage').innerHTML = `<div class="notice notice-error"><i class="bi bi-wifi-off"></i><span>${esc(e.message)}</span></div>`;
    }
  }
  document.addEventListener('cart:change', render);
  render();
})();
