# E-Commerce Template

A MERN store template: Express 5 and MongoDB in `backend/`, React 19, Vite and Tailwind v4 in `frontend/`.

## Setup

You need Node 22.12 or later, a MongoDB replica set (see [MongoDB](#mongodb)), and accounts for ImageKit, Resend, Google OAuth and Cloudflare Turnstile.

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
- If you take online payments: `SAFEPAY_ENV` is `production`, all three keys are the live ones, and the webhook is registered for the live API address (see [Online payments](#online-payments)).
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
| `enterprise` | `bundleBuilder`, `multiCurrency`, `courierExport`, `advancedAnalytics`, `onlinePayments`, `courierBooking`, `whatsappNotifications`, `blog` |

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

## Online payments

`onlinePayments` adds "Online Payment (Card / Wallet)" to the checkout, using [Safepay](https://getsafepay.com)'s hosted payment page. The option only shows while the feature is on, the three Safepay keys are set and the store charges in PKR or USD. Customers have to be signed in.

1. In the Safepay dashboard (use the sandbox one first), copy the API key and secret key into `SAFEPAY_API_KEY` and `SAFEPAY_SECRET_KEY`.
2. Under Developers > Endpoints, add `https://<your API>/api/v1/payments/webhook/safepay` and put its shared secret in `SAFEPAY_WEBHOOK_SECRET`. It must be a public HTTPS address; locally, use a tunnel.
3. Restart the backend, switch the feature on in Admin > Settings and place a test order.
4. To go live, replace all three keys with the live ones and set `SAFEPAY_ENV=production`. With `NODE_ENV=production` and sandbox keys, online payments stay off, because test cards would be free orders. For a test store, `SAFEPAY_ALLOW_SANDBOX=true` allows it.

Before going live, check these in the sandbox, as they can't be tested without an account: a paid order becomes `Confirmed`, a declined card can be tried again, the webhook is answered with 200, and a refund shows on the order.

How it works:

- An online order takes its stock and waits as `Pending`. It can't be prepared, booked or shipped before it is paid. COD and bank transfer orders are not affected.
- Neither the return page nor a webhook marks an order as paid. Both make the server ask Safepay, and the payment id, order number, amount, currency and state all have to match. Only then does the order become `Confirmed` and the confirmation go out, once.
- Open payments are checked again every 10 to 15 minutes, so a lost webhook only means a delay. For orders that were cancelled this goes on every six hours for a week, in case money still arrives.
- A payment can be started for an hour after ordering. Every five minutes a job looks for unpaid orders older than that whose payment link has expired, asks Safepay one last time, cancels them and returns the stock. If Safepay can't be reached, or the money is on hold at the customer's bank, the order is left alone. The job runs inside the backend, so use a host that doesn't put it to sleep.
- Anything that doesn't add up, such as a wrong amount, a dispute or a payment for a cancelled order, is never applied. It is shown on the order in the admin panel and emailed to `ADMIN_EMAIL`.
- Refunds are made in the Safepay dashboard. A full refund then shows on the order; a partial one is only flagged. Cancelling a paid order flags it as due for a refund. "Check payment" on an order asks Safepay again, in case a webhook was lost.

PayFast is not connected: `payfast.provider.js` holds the interface and lists what is needed from PayFast to finish it.

## Courier booking

`courierBooking` adds booking, labels and tracking to each order in Admin > Orders, using PostEx. Set `POSTEX_API_TOKEN` and `POSTEX_PICKUP_ADDRESS_CODE` (both from the PostEx merchant portal). `COURIER_PROVIDER=mock` tries the whole flow without PostEx; it is refused in production.

Booking marks the order as `Shipped`. The rider collects the total for COD orders and nothing for the others. "Sync tracking" can only move an order forward; returned parcels are shown but left for you to decide. If PostEx doesn't answer a booking, the server looks for the order number among PostEx's unbooked orders and uses the shipment it finds. If there is none, look in the portal before booking again, as it may still exist. Cancelling an order here doesn't cancel its shipment.

## WhatsApp order updates

`whatsappNotifications` adds an unticked "Receive order updates on WhatsApp." box to the checkout, and messages only the customers who tick it. Set `WHATSAPP_TOKEN` (a permanent system user token) and `WHATSAPP_PHONE_NUMBER_ID` from your Meta app, then create these templates in WhatsApp Manager and have them approved:

| Template | Sent when | Variables in the body, in order |
| --- | --- | --- |
| `order_placed` | the order is placed, or paid if it's an online order | name, order number, total |
| `order_dispatched` | it is shipped and has a courier and tracking number | name, order number, courier, tracking number |
| `order_delivered` | it is delivered | name, order number |

Names and language can be changed in `backend/.env`. Only Pakistani mobile numbers are messaged. Each message is sent once and never tried again; the result is in the `whatsappmessages` collection. Meta retires API versions after about two years, so raise `WHATSAPP_API_VERSION` in time.

"Accepted" only means that WhatsApp took the message. To also see whether it was delivered, set `WHATSAPP_APP_SECRET` (from the Meta app's basic settings) and `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (any word you choose), restart the backend, enter `https://<your API>/api/v1/whatsapp/webhook` and the same word in the Meta app under WhatsApp > Configuration, and subscribe to `messages`.

## Journal

`blog` adds articles at `/journal`, written in Admin > Journal. HTML is cleaned on the server when an article is saved. Rebuild the storefront after publishing, so that search engines get the new article's own page and it joins the built sitemap. Rebuild it after withdrawing, deleting or renaming an article too: until then, the old page and its text stay public.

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

## Changing the admin password

Run this in `backend`, against the database set in `MONGODB_URI`:

```sh
npm run admin:password                          # the admin in ADMIN_EMAIL
npm run admin:password -- someone@example.com   # another admin
```

It asks for the new password twice without showing it, signs that admin out on every device and cancels reset links that were sent before. The store can stay online. Do this whenever a password may have been seen by someone else, and when a person with access leaves.

Then remove `ADMIN_PASSWORD` from `backend/.env` and from your host's settings. Only the first `npm run seed` uses it, and changing it there does not change the password of an existing admin.

An admin who knows the current password can also change it at `/profile`.

## Order tracking

Customers check an order at `/track-order` with its number and the email or phone they used. The five steps they see come from the status set in `/admin/orders`: `Processing` shows as Confirmed, and `Shipped` as Dispatched.

## Rebranding

| What | Where |
|---|---|
| Name, contact, social links, bank details | `VITE_*` variables, or `frontend/src/config/storeConfig.js` |
| Country, currency, cities and couriers | `STORE_*` and `VITE_STORE_*` variables, see [Country and currency](#country-and-currency) |
| Design preset | `VITE_STORE_THEME`, see [Design presets](#design-presets) |
| Colors and fonts | The preset's block in `frontend/src/index.css` (fonts also in `frontend/index.html`) |
| Logo | `frontend/src/assets/logo.png` |
| Policy text | `frontend/src/config/policies.js` (have it reviewed for each client) |

## Design presets

The storefront has three designs. They share every component, page, route and API call; only the look and the homepage's layout differ.

| Preset | Character |
| --- | --- |
| `standard` | Clean and minimal: Instrument Sans, neutral grays, bordered cards, split hero, no scroll animation |
| `pro` | Premium editorial: Cormorant Garamond with DM Sans, warm paper, a centered masthead, a tall picture facing a paper panel, three large collection pictures, a brand story card, a dark lookbook |
| `enterprise` | High-end flagship: Mona Sans, deep green bands, a full-screen hero with chapters, headings as the first tile of a ruled product grid, a collection mosaic, a footer wordmark |

The first valid choice wins, and a mistyped name is skipped:

1. `VITE_STORE_THEME` in `frontend/.env` (or the host's build settings)
2. `themePreset` in `frontend/src/config/storeConfig.js`
3. The backend's `STORE_PLAN`, whose names match the presets
4. `standard`

A preset is only a look. It never changes `STORE_PLAN`, feature flags or permissions, so a `standard` store can use the `enterprise` design and the other way round. The admin looks the same with every preset.

The preset is written into the HTML when the site is built, so rebuild after changing it. If you rely on `STORE_PLAN`, the build asks the API for it. When the API can't be reached during the build, pages open in `standard` and switch once the settings arrive; setting `VITE_STORE_THEME` avoids that.

- **Colors, type, spacing, corners and card shapes** are CSS variables in `frontend/src/index.css`, one block per preset. Keep text at a contrast of 4.5:1 or more.
- **Layouts** that differ per preset are in `frontend/src/storefront.css`, selected by `data-theme` on `<html>`.
- **Settings CSS can't express**, such as products per slide, whether homepage cards show a second picture on hover, and where the offers appear, are in `frontend/src/config/theme.js`. Components read them with `useThemeLayout()`; they never check the preset's name.
- **Entrances on scroll** come from `revealOnScroll` in `frontend/src/utils/reveal.js`. It never hides content first, and visitors who prefer reduced motion get none.

To add a preset, add its name and layout to `theme.js`, a variables block to `index.css` and any layout rules to `storefront.css`.

### Pictures

Uploads are served by ImageKit at the size the screen needs, as AVIF or WebP where the browser supports it (`frontend/src/utils/image.js`). For sharp results, upload hero pictures at least 1600 px wide. A small script in `index.html` asks for the hero slides and preloads the first picture while the app is still loading, so it always follows what the admin has set. If you change how wide a preset's hero is, update its `heroImageSizes` in `theme.js`.

The second picture on a product card comes from the product's variant images.

The homepage also shows the offers set in the admin's settings (free delivery, free gift, bank transfer discount), and in `pro` and `enterprise` a brand story made from the store's tagline and `about` text in `storeConfig.js`.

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
