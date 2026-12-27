# Marketlane — multi-vendor e-commerce

Original Next.js + React storefront with a Node SQLite backend, vendor filtering, a responsive cart, server-priced checkout, order line vendor attribution, and atomic stock updates. Six fictional products, three fictional vendors. Optional Stripe test-mode hosted Checkout; no live payments or delivery integrations. Local demonstration only.

## Run
Node.js 22.13+ (SQLite built-in module):
```sh
npm install
npm run dev
npm test
```
Open http://localhost:3000. A local database is created on first API request. GET /api/products returns inventory; POST /api/orders accepts customer and items (id, quantity). Do not send real customer data to this demo. Domain and SQLite integration tests run without installing Next.

Architecture: React client in app/page.js, API routes in app/api, validation and catalog in lib/catalog.js, transactions in lib/db.js. The server ignores caller-provided prices, aggregates repeated product IDs, checks inventory, and rolls back an invalid order.

Future work: authenticated buyer identities, vendor portal, order fulfillment, refund and reconciliation workflows, taxes, rate limiting and production infrastructure. AI-assisted portfolio starter.

## Continuous integration

[![CI](https://github.com/may786/multivendor-ecommerce/actions/workflows/ci.yml/badge.svg)](https://github.com/may786/multivendor-ecommerce/actions/workflows/ci.yml)

The GitHub Actions workflow is configured for pushes, pull requests and manual runs. To reproduce the automated verification locally after satisfying the setup prerequisites:

```sh
npm install && npm test && npm run build
```

A configured workflow is not evidence that a run succeeded; check the Actions tab for the latest result. This repository is a portfolio demonstration, not a production deployment.

## Stripe hosted Checkout — optional sandbox integration

Without credentials, the original local demo-order checkout is available. Enable test mode by supplying environment variables privately (never commit values):

- `STRIPE_SECRET_KEY`: your Stripe test secret (`sk_test_` prefix).
- `STRIPE_WEBHOOK_SECRET`: test webhook signing secret (`whsec_` prefix).
- `STRIPE_PUBLIC_ORIGIN`: exact local browser origin, normally `http://localhost:3000`.

After authenticating the Stripe CLI to your sandbox, use:

```sh
stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired --forward-to localhost:3000/api/payments/webhook
```

Set the secret printed by the CLI and start `npm run dev`. Select the test Checkout option on the cart. Only use test payment methods and fictional data. The payment page is hosted by Stripe; Marketlane never collects card details.

### Payment and inventory behavior

1. An opaque UUID request key identifies the anonymous demonstration checkout. Identical requests replay a stock reservation instead of making duplicate orders. Different carts using the same key are rejected.
2. Prices and stock are validated on the server; the SQLite payment record is created atomically with the inventory reservation. A stable Stripe idempotency key is derived from the server-generated order reference.
3. The SDK verifies the webhook's raw body and signature. Only test-mode events for this app with the correct reference, amount, currency and session can change payment state.
4. A signed paid event marks the payment confirmed. A return page is not payment confirmation. A signed expired unpaid event restores stock once, and repeated events cannot change inventory twice.
5. The browser retains the checkout capability in session storage and can resume the pending Checkout or request its status. Treat it as a local bearer capability; do not share it.

CI verifies the mocked Stripe session creation, signed webhook processing, state transitions and web application build. No call to a live or remote sandbox Stripe account was made. The correct sandbox account, API secret and webhook listener must be configured and tested by the operator. The multi-vendor catalog shares one test merchant checkout; it does not implement Stripe Connect seller payouts, onboarding, platform fees, settlements, refunds or production identity. A reservation that never receives a provider session or a webhook requires manual reconciliation; the demo has no automatic timeout scheduler. Test mode is not a production deployment. Before production, implement authenticated buyers, access controls, rate limits, reconciliation, refund flow, reliable persistence and concurrency/security review.
