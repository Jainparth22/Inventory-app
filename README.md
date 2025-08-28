# InventoryPro

Inventory management for a small business: products, sales orders, purchase orders and manufacturing batches, with a dashboard, order history and CSV export.

Next.js 16 (App Router), TypeScript, PostgreSQL, Prisma, `jose` for JWT sessions, Recharts.

**Live:** https://inventory-parth.vercel.app (single admin account; ask for access)

## How stock changes

| Flow | Stages | Stock effect |
|---|---|---|
| Sale | Quotation, Packing, Dispatch, Completed | Removed at **Dispatch** |
| Purchase | Received, Unpaid, Paid, Completed | Added at **Completed** |
| Manufacturing | In progress, Completed | Materials removed at start, outputs added at completion |

- Each stock change and its status change are one database transaction.
- The status is changed with `UPDATE ... WHERE status = <current>`, so of several simultaneous requests only one proceeds.
- Stock is removed with `UPDATE ... WHERE quantity >= <needed>`, so it cannot go below zero.
- A record that has moved stock cannot be edited or deleted. Cancelling a running batch returns its materials.
- Product quantity can also be corrected by hand on the product form.

## Security

- The middleware requires a signed, HTTP-only session cookie on every page and API path except the login ones, and each API handler checks it again.
- There is one admin account, set by environment variables. There is no default password.
- Not included: login rate limiting, multiple users or roles, an audit log, multiple tenants.

## Run locally

Needs Node 22 or newer and PostgreSQL (the compose file provides one).

```bash
docker compose up -d
cp .env.example .env
```

In `.env`, set `DATABASE_URL` and `DIRECT_URL` to `postgresql://postgres:localdev@localhost:5432/inventory`, and choose `JWT_SECRET` (a long random string) and `ADMIN_PASSWORD`.

```bash
npm ci
npm run db:push
npx prisma db seed   # sample data; deletes existing rows first
npm run dev
```

Open http://localhost:3000.

## Tests

The tests call a running server and create records, so point it at a disposable database.

```bash
npm run build && npm start
# in another terminal, with ADMIN_USERNAME, ADMIN_PASSWORD and BASE_URL set
npm test
```

They cover authentication on API paths, input validation, overselling, simultaneous advances, manufacturing and deletion rules.

## Deploy

Vercel with a PostgreSQL database such as Neon. Set `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `ADMIN_USERNAME` and `ADMIN_PASSWORD`. When the schema changes, run `npm run db:push` yourself; the build does not.

## Keyboard shortcuts

`Alt+P` products, `Alt+S` sales, `Alt+T` theme. The theme choice is remembered.

## Author

Parth Jain ([jain22parth@gmail.com](mailto:jain22parth@gmail.com))
