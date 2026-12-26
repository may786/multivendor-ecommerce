# Marketlane — multi-vendor e-commerce

Original Next.js + React storefront with a Node SQLite backend, vendor filtering, a responsive cart, server-priced checkout, order line vendor attribution, and atomic stock updates. Six fictional products, three fictional vendors. No payment or delivery integrations; local demonstration only.

## Run
Node.js 22.13+ (SQLite built-in module):
```sh
npm install
npm run dev
npm test
```
Open http://localhost:3000. A local database is created on first API request. GET /api/products returns inventory; POST /api/orders accepts customer and items (id, quantity). Do not send real customer data to this demo. Domain and SQLite integration tests run without installing Next.

Architecture: React client in app/page.js, API routes in app/api, validation and catalog in lib/catalog.js, transactions in lib/db.js. The server ignores caller-provided prices, aggregates repeated product IDs, checks inventory, and rolls back an invalid order.

Future work: identity, vendor portal, order fulfillment, payment integration, tax, idempotency keys and rate limiting. AI-assisted portfolio starter.
