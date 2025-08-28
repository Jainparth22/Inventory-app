# Changelog

## Security and stock correctness

- Fixed a login bypass: any path containing a dot skipped authentication. API handlers now check the session too.
- Stock and status changes happen in one transaction with conditional updates, so stock cannot go negative and a repeated "advance" cannot deduct twice.
- Orders and batches that have already moved stock cannot be edited or deleted.
- Input is validated; bad requests return 400 or 409 instead of 500.
- Order numbers no longer collide after a deletion. Search ignores case.
- The pages now show why an action was refused.
- Removed published default credentials and invented figures from the login page and README.
- Upgraded Next.js to 16.4.6.
- `npm run build` no longer changes the database; use `npm run db:push`.
- Added API tests, GitHub Actions and a local PostgreSQL compose file.
