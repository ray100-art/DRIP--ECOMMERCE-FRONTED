/* Wishlist page. */
(function () {
  const { $, esc, products, productCard, Wishlist, skeletonCards } = Drip;

  async function render() {
    const ids = Wishlist.ids();
    if (!ids.length) {
      $('#grid').innerHTML = `<div class="empty-state" style="grid-column:1/-1"><i class="bi bi-heart"></i><h3>Your wishlist is empty</h3>
        <p>Tap the heart on any product to save it here.</p><a class="btn btn-dark" href="shop.html">Browse the shop</a></div>`;
      return;
    }
    $('#grid').innerHTML = skeletonCards(Math.min(ids.length, 4));
    try {
      const all = await products();
      const items = all.filter(p => ids.includes(p.id));
      $('#grid').innerHTML = items.length ? items.map(productCard).join('')
        : '<p class="muted">The items you saved are no longer available.</p>';
    } catch (e) {
      $('#grid').innerHTML = `<div class="notice notice-error"><i class="bi bi-wifi-off"></i><span>${esc(e.message)}</span></div>`;
    }
  }
  document.addEventListener('wishlist:change', render);
  render();
})();
