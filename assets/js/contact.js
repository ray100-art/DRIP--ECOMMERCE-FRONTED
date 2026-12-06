/* Contact page: shows the shop's phone, WhatsApp, email and pickup location from the API. */
(function () {
  const { $, esc, storeConfig, whatsappLink } = Drip;
  storeConfig().then(c => {
    const rows = [
      c.phone && `<li><i class="bi bi-telephone"></i> Call or SMS: <a href="tel:${esc(c.phone)}"><strong>${esc(c.phone)}</strong></a></li>`,
      c.whatsapp && `<li><i class="bi bi-whatsapp"></i> WhatsApp: <a href="${whatsappLink(c.whatsapp, 'Hello! I have a question.')}" target="_blank" rel="noopener"><strong>Chat with us</strong></a></li>`,
      c.email && `<li><i class="bi bi-envelope"></i> Email: <a href="mailto:${esc(c.email)}"><strong>${esc(c.email)}</strong></a></li>`,
      c.pickupLocation && `<li><i class="bi bi-geo-alt"></i> Pickup point: <strong>${esc(c.pickupLocation)}</strong></li>`,
    ].filter(Boolean);
    $('#contactDetails').innerHTML = rows.length
      ? `<ul style="list-style:none;padding:0;margin:0;display:grid;gap:12px">${rows.join('')}</ul>`
      : '<p class="muted" style="margin:0">Contact details are coming soon.</p>';
  });
})();
