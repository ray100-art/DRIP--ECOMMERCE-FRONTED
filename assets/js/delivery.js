/* Delivery page: lists the current delivery options and fees from the API. */
(function () {
  const { $, esc, kes, storeConfig } = Drip;
  storeConfig().then(c => {
    if (!c.deliveryOptions || !c.deliveryOptions.length) {
      $('#deliveryTable').innerHTML = '<p class="muted" style="margin:0">Delivery fees are shown at checkout.</p>';
      return;
    }
    $('#deliveryTable').innerHTML = `<dl class="kv" style="grid-template-columns:1fr auto">${c.deliveryOptions.map(o =>
      `<dt style="color:var(--ink)"><strong>${esc(o.label)}</strong><br><span class="muted">${esc(o.eta)}${o.codAllowed && c.codEnabled ? ' · pay on delivery available' : ''}</span></dt>
       <dd style="font-weight:700">${o.fee ? kes(o.fee) : 'Free'}</dd>`).join('')}</dl>` +
      (c.freeDeliveryOver ? `<p style="margin:14px 0 0"><strong>Free delivery</strong> in Nairobi and countrywide on orders over ${kes(c.freeDeliveryOver)}.</p>` : '');
  });
})();
