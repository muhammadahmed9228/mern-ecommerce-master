# E-Commerce Template

A MERN store template: Express 5 and MongoDB in `backend/`, React 19, Vite and Tailwind v4 in `frontend/`.

## Setup

You need Node 22+, a MongoDB replica set (see [MongoDB](#mongodb)), and accounts for ImageKit, Resend, Google OAuth and Cloudflare Turnstile.

```sh
cd backend
npm install
cp .env.example .env     # fill in, see below
npm run seed             # first admin and store settings
npm run dev              # http://localhost:4000
```

```sh
cd frontend
npm install
cp .env.example .env
npm run dev              # http://localhost:5173
```

Sign in at `/admin/login` with the admin you seeded.

## MongoDB

Orders are saved in a transaction, which MongoDB only supports on a replica set. In production the server refuses to start without one; in development it starts with a warning, but orders fail.

- **Atlas**: every cluster, including the free tier, is already a replica set.
- **Local install**: start MongoDB with `mongod --replSet rs0 --dbpath <your data folder>`, then run `mongosh --eval "rs.initiate()"` once.
- **Docker**: `docker run -d --name mongo -p 27017:27017 mongo:8 --replSet rs0`, then `docker exec mongo mongosh --eval "rs.initiate()"` once.

For the last two, use `mongodb://localhost:27017/store?directConnection=true` as `MONGODB_URI`.

## Environment variables

Every variable is described in `backend/.env.example` and `frontend/.env.example`. The ones that commonly cause trouble:

| Variable | File | Note |
|---|---|---|
| `VITE_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | both | Must be a matching pair, or login and checkout fail. For local work, use Cloudflare's test pair: `1x00000000000000000000AA` and `1x0000000000000000000000000000000AA`. |
| `CORS_ORIGIN` | backend | Every storefront origin, comma-separated. Include the production URL, or product pages are not prerendered. |
| `EMAIL_FROM` | backend | Must be on a domain verified in Resend. Without it, email only reaches the Resend account owner. |
| `ADMIN_EMAIL` | backend | The seeded admin, and where new-order alerts go. |
| `VITE_BANK_ACCOUNT_NUMBER` | frontend | Bank transfer is hidden at checkout until this is set. |
| `VITE_META_PIXEL_ID`, `VITE_GA4_MEASUREMENT_ID` | frontend | Optional. Nothing is tracked until one is set and the visitor accepts the cookie banner. |
| `COOKIE_SAME_SITE` | backend | Optional. `none` in production by default, which works when the API and the store are on different domains. If both share a domain, such as `shop.com` and `api.shop.com`, use `lax`: it is safer, and some browsers block `none`. |
| `PRERENDER_ALLOW_OFFLINE` | frontend | The build fails if the API can't be reached, because product pages would lose their SEO tags. Set to `true` to build anyway. |
| `STORE_TIMEZONE` | backend | Optional, `Asia/Karachi` by default. Decides where a day starts in analytics, date filters and coupon expiry. |
| `STORE_COUNTRY`, `STORE_CURRENCY`, `VITE_STORE_COUNTRY`, `VITE_STORE_CURRENCY` | both | Pakistan and PKR by default. See [Country and currency](#country-and-currency). |

`VITE_*` values are public and are read at build time, so rebuild after changing them.

### Country and currency

For a store outside Pakistan, set the country and currency in **both** `.env` files before adding products, because prices aren't converted afterwards. A UK store:

```sh
# backend/.env
STORE_COUNTRY=United Kingdom
STORE_CURRENCY=GBP
STORE_PHONE_CODE=44
STORE_TIMEZONE=Europe/London
SHIPPING_FLAT_RATE=4.50

# frontend/.env
VITE_STORE_COUNTRY=United Kingdom
VITE_STORE_CURRENCY=GBP
VITE_STORE_CITIES=London,Manchester
VITE_STORE_COURIERS=Royal Mail,DPD
```

The build stops if the two currencies differ. Outside PKR, the free delivery threshold and bank transfer discount start at 0 (off), so set them at `/admin/settings`.

### Before going live

With `NODE_ENV=production`, the server lists every missing, placeholder or invalid setting and stops, including Cloudflare's test key and a misspelled `STORE_PLAN`. It can't check these:

- `TRUST_PROXY_HOPS` matches your host, or rate limits treat all visitors as one.
- `VITE_TURNSTILE_SITE_KEY` is the real key. The build prints a warning if it isn't.
- The policy texts in `frontend/src/config/policies.js` have been reviewed.
- The host serves `fallback.html` for addresses without a file (see [Addresses without a file](#addresses-without-a-file)).

## `npm run seed`

Creates the admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, and the `StoreSettings` document. It is safe to run again: existing admins and settings are never overwritten. It stops if `ADMIN_EMAIL` already belongs to a customer.

After seeding, the store name in emails comes from `StoreSettings`, not `STORE_NAME`.

## `STORE_PLAN` and feature flags

`STORE_PLAN` (`standard`, `pro` or `enterprise`) sets which features a store may use. A feature is on only when the plan includes it **and** its toggle in `StoreSettings` is on. Plans and defaults are defined in `backend/src/config/features.js`.

| Plan | Adds |
|---|---|
| `standard` | `coupons`, `announcements`, `wishlist`, `recentlyViewed` |
| `pro` | `shoppableLookbook`, `photoReviews`, `stockAlerts`, `abandonedCart` |
| `enterprise` | `bundleBuilder`, `multiCurrency`, `courierExport`, `advancedAnalytics` |

Admins turn features on and off, and set the free delivery threshold, at `/admin/settings`. Features above the store's plan are locked there. A store seeded before a feature was built has it stored as off, so turn it on there after upgrading. With several server instances, a change can take up to 30 seconds to reach all of them. Delivery is free once the cart subtotal reaches `freeShippingThreshold`; set it to `0` to always charge for delivery.

## Categories, bundles, gifts, reviews and stock alerts

- **Categories** (every plan): managed at `/admin/categories`, shown at `/category/:slug`. A category includes the products of its subcategories. Deleting one that is in use asks first, then leaves its products without a category.
- **Bundles** (`bundleBuilder`): managed at `/admin/bundles`, shown at `/bundles`. A percentage offer needs at least the minimum number of items; a set price covers exactly that many. The server checks and prices every bundle again at checkout.
- **Free gift** (every plan): set in `/admin/settings`. Customers get one gift each time the cart reaches the minimum spend again, up to the limit per order. The server adds it to the order at no charge and takes it out of stock.
- **Reviews** (`photoReviews`): every review waits for approval at `/admin/reviews`. A review counts as verified when a delivered order for that product has the same email or account. Guests' emails aren't confirmed, so check before approving. Photos are stored in `<IMAGEKIT_FOLDER>/reviews`.
- **Stock alerts** (`stockAlerts`): customers ask for an email about a sold out size, and get it when an admin adds stock or a cancelled order returns it. The email needs `RESEND_API_KEY`, `EMAIL_FROM` and `CLIENT_URL`.

Coupons, free delivery and the free gift are all worked out from the cart total after bundle savings.

## Orders and stock

- An order is accepted only at the total the customer saw. If a price or offer changed meanwhile, the checkout shows the new total and asks them to order again.
- The bank transfer discount is set at `/admin/settings`, Rs. 100 by default (0 in other currencies). Each order keeps the discount it was placed with.
- Cancelling an order returns its stock. Only cancelled orders can be deleted.
- Saving a product keeps its stock as it is unless the admin typed a new number. If units were sold while the form was open, the new number is refused and the form shows the current stock.

## Cart reminders

With `abandonedCart` on, the checkout saves the cart once the customer has typed an email address or phone number. Every 10 minutes the server emails customers whose cart has been untouched for an hour, with a link to `/recover-cart/:token` that puts the items back.

- Each email address gets at most one reminder in 7 days. Carts older than 72 hours, and customers who have ordered since, get none.
- If an email fails, it is tried again after 1 hour and then after 6 hours, three times in all, without holding up the others.
- Every email has an unsubscribe link to `/unsubscribe/:token`. Addresses that unsubscribe are kept in the `reminderoptouts` collection and never get another reminder. The link works for as long as the cart is kept.
- While this is on, the checkout says so next to the email field, and the privacy policy describes it.
- Carts with only a phone number are saved but not contacted.
- The email needs `RESEND_API_KEY`, `EMAIL_FROM` and `CLIENT_URL`, and the server has to stay running: on a host that sleeps or runs per request, the timer doesn't fire.
- Carts are deleted 90 days after their last change.

## Currencies

Prices are stored and charged in the store's currency (see [Country and currency](#country-and-currency)). With `multiCurrency` on, customers can also view them in PKR, USD, GBP or AED, and the cart and checkout state the amount they will be charged. Rates are set at `/admin/settings` and don't update by themselves. Emails, past orders and admin pages stay in the store's currency.

## Analytics and order export

- **Admin analytics** (`advancedAnalytics`), at `/admin/analytics`: revenue there counts every order placed in the period except cancelled ones. The dashboard's Delivered revenue counts delivered orders only, so the two differ.
- **Order export** (`courierExport`): Export CSV at `/admin/orders` downloads the orders matching the current filters. COD Amount is 0 for bank transfers, so check that the transfer arrived before shipping.
- **Meta Pixel and GA4**: page views, `ViewContent`, `AddToCart`, `InitiateCheckout`, `Search` and `Purchase`, with values in the store's currency.

Tracking asks first: with either ID set, a banner offers Accept and Decline, and nothing is loaded before Accept. Visitors can change their answer through Cookie choices in the footer. Expect these numbers to be lower than your order count, since visitors who decline aren't counted.

The privacy policy adapts to the tracking and reminders you turn on. It is default text, so have it reviewed.

## Sign-in sessions

Each device has its own session, up to 10 per account, so signing in on a phone doesn't sign out a laptop. Changing or resetting the password signs out every device.

## Order tracking

Customers check an order at `/track-order` with its number and the email or phone they used. The five steps they see come from the status set in `/admin/orders`: `Processing` shows as Confirmed, and `Shipped` as Dispatched.

## Rebranding

| What | Where |
|---|---|
| Name, contact, social links, bank details | `VITE_*` variables, or `frontend/src/config/storeConfig.js` |
| Country, currency, cities and couriers | `STORE_*` and `VITE_STORE_*` variables, see [Country and currency](#country-and-currency) |
| Colors and fonts | Top of `frontend/src/index.css` |
| Logo | `frontend/src/assets/logo.png` |
| Policy text | `frontend/src/config/policies.js` (have it reviewed for each client) |

## Addresses without a file

The build writes an HTML file with its own SEO tags for each product, collection and category. Other addresses, such as a product added since the last build, need `dist/fallback.html`, which has no page's tags. Serving `index.html` instead tells search engines those pages are the home page.

- **Netlify**: `public/_redirects` already does this.
- **Cloudflare Pages**: delete `public/_redirects`. There a catch-all rule also replaces real files, scripts included. Pages then serves `index.html` by default, so `fallback.html` needs a Pages Function.
- **nginx**: `try_files $uri $uri/index.html /fallback.html;`
- **Others**: rewrite everything that isn't a file to `/fallback.html`, with status 200.

## Tests and build

```sh
cd backend && npm test && npm run test:e2e   # e2e uses an in-memory MongoDB
cd frontend && npm test && npm run build     # the build needs the API running
```
