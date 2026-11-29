# AGENTS.md

## Stack
- Node.js with Express 4 and body-parser (CommonJS, `var` style, no build step)
- Storage: one JSON file, `data/db.json`, read and written whole by `lib/store.js`
- Frontend: static files in `public/` (`index.html`, `js/app.js`, `css/style.css`)
- No tests, no linter, no README today

## Module map
- `server.js`: mounts routers at `/api`, serves `public/`, `GET /orders/:id/invoice`
- `config.js`: port, admin key, shop details, GST HSN slabs, coupons, inventory settings
- `routes/products.js`: `GET /products`, `GET /coupons`
- `routes/orders.js`: list, get, place (`POST /orders`) and cancel (`POST /orders/:id/cancel`)
- `routes/customers.js`: `GET /customers`, `POST /customers/:id/settle`
- `routes/reports.js`: dashboard, GST reconciliation, pricing preview, admin export
- `lib/store.js`: read, write and audit log for `data/db.json`
- `lib/inventory.js`: find, sellable stock, check, reserve (deducts `stock`), restock (adds back to `stock`, used by cancel), release (lowers `reserved`, currently unused)
- `lib/orders.js`: add, get, cancel, list
- `lib/pricing.js`: subtotal and totals with coupon and per-line GST
- `lib/coupons.js`: coupon validation and discount calculation
- `lib/tax.js`: GST rate per item and CGST/SGST split
- `lib/ledger.js`: Khata charges, reversals and settlements
- `lib/invoice.js`: invoice figures and printable HTML
- `lib/reports.js`: dashboard summary and GST reconciliation
- `lib/dates.js`: DD/MM/YYYY helpers

## Commands
- Install: `npm install`
- Start: `npm start` (port 3000, or `PORT=3100 npm start`)
- Tests: `node --test`

## Rules
1. Write characterization tests before changing behaviour.
2. Change only the module(s) the ticket is about.
3. Tests never read or write `data/db.json`; they use in-memory data.
4. Add no dependencies.
5. Make the smallest fix that works.

## Current ticket
Cannot sell the last sellable unit in stock, and cancelling an order never restores stock.
Allowed files: `lib/inventory.js`, and `lib/orders.js` (cancel only). New tests go in `test/inventory.test.js`.
Do not commit `package-lock.json` or changes to `data/db.json`.
