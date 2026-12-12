# DRIP Store — Storefront

The customer-facing website for **DRIP**, an online store in Kenya. Shoppers browse and
search the catalogue, keep a wishlist and a bag, and check out with **M-Pesa** or cash on
delivery. Guests can check out without an account and follow their order from a tracking
link. An admin page manages products, photos and orders.

It is plain HTML, CSS and JavaScript (no build step) on top of the
[DRIP REST API](https://github.com/briandungu/DRIP---ECOMMERCE-BACKEND).

## Pages

| Page | What it does |
|---|---|
| `index.html` | Home: featured categories and products |
| `shop.html` | Catalogue with category filter, search and sorting |
| `product.html` | Product detail, sizes/stock, add to bag or wishlist |
| `cart.html` | The bag |
| `checkout.html` | Delivery details, delivery fee, M-Pesa or cash on delivery |
| `order.html` | Order tracking and M-Pesa payment status (`?t=<tracking token>`) |
| `wishlist.html` | Saved items |
| `account.html` | Sign in, register, forgot/reset password and order history |
| `admin.html` | Dashboard, products, photo uploads, orders and customers (admins only) |
| `about.html`, `contact.html`, `delivery.html`, `privacy.html`, `terms.html` | Store information |
| `404.html` | Not-found page |

## How it works

- **Settings.** `assets/js/config.js` holds the API address. On `localhost` the site calls
  `LOCAL_API_URL` (`http://localhost:8080`); anywhere else it calls `API_URL`.
- **Store details.** Delivery fees, payment methods and contact details come from the API
  (`/api/store/config`), so they are changed on the server, not here.
- **Sign-in.** The token from `/api/auth/login` is kept in `localStorage` and sent as a
  Bearer token.
- **Bag and wishlist** live in `localStorage`, so they survive reloads.
- **Search engines.** Every page sets a canonical address; product pages add schema.org
  `Product` and breadcrumb data (price, currency, stock) and the home page adds the store's
  details, so Google can show rich results. `/sitemap.xml` is proxied to the API, which
  builds it from the live catalogue.
- **Payments.** Checkout creates the order, then asks the API to send an M-Pesa prompt to
  the customer's phone. The order page polls the payment status until it is paid.

## Running locally

1. Start the [backend](https://github.com/briandungu/DRIP---ECOMMERCE-BACKEND) on port 8080
   (`mvnw spring-boot:run -Dspring-boot.run.profiles=local` needs no database).
2. Serve this folder from its root, for example:
   ```bash
   python -m http.server 5500
   ```
3. Open http://localhost:5500.

## Deploying (Netlify)

1. Set `API_URL` in `assets/js/config.js` to the deployed API, e.g.
   `https://dripkenya-api.onrender.com`, and push.
2. On Netlify: **Add new site → Import from Git**, pick this repo. No build command; the
   publish directory is the repo root (`netlify.toml` sets this and the security headers).
3. Add the Netlify address to the API's `ALLOWED_ORIGINS` and `STORE_URL` settings.
4. If the API isn't at `dripkenya-api.onrender.com`, change the sitemap address in `netlify.toml`.
5. Add `Sitemap: https://<your-site>/sitemap.xml` to `robots.txt`, and submit the sitemap in
   [Google Search Console](https://search.google.com/search-console).

Product photo credits are in [`images/products/CREDITS.md`](images/products/CREDITS.md).

## License

[Apache 2.0](LICENSE)
