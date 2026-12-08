# CareShelf

Community sharing platform for Dhaka, Gazipur and Narayanganj: give (Free), sell (Paid, bKash via SSLCommerz sandbox), lend (Borrow) and ask (Wanted).

- `apps/web`: Next.js 16 frontend (port 3000). It forwards `/api/*` to the API.
- `apps/api`: NestJS API (port 4000).
- `packages/database`: Prisma schema, migrations and seed.
- `packages/contracts`: shared zod schemas and constants.

## Run locally (Windows, no Docker)

```powershell
pnpm install
copy .env.example .env      # then set SESSION_SECRET
pnpm db:start               # embedded PostgreSQL on port 5433 (keep this running)
pnpm db:deploy              # apply migrations
pnpm db:seed                # demo data
pnpm dev                    # web on http://localhost:3000, API on http://localhost:4000
```

To start again with a clean database, run `pnpm db:reset`.

## Automated tests

With the local database running (`pnpm db:start`), run:

```powershell
pnpm test
```

The 79 tests start the real API against a separate `careshelf_test` database (your demo data is never touched) and check the core rules: sign-up and the six-digit code, Google sign-in, password change and account deletion, the fair queue and 24-hour offer, two-sided handover and auto-complete, borrowing and returns, payments, reviews, chat, Wanted posts, search, notifications and Admin moderation. They are in `apps/api/test`.

## Demo accounts (seeded test data only)

| Role   | Email                                                   | Password  |
|--------|---------------------------------------------------------|-----------|
| Admin  | admin@careshelf.test                                    | Admin1234 |
| Member | rahim@careshelf.test, nadia@careshelf.test, karim@careshelf.test, tania@careshelf.test | Demo1234 |

## Optional integrations (all free tiers; each falls back when not set)

| Feature  | Variables in `.env`                                    | Fallback when not set                          |
|----------|--------------------------------------------------------|------------------------------------------------|
| Email    | `BREVO_API_KEY` (or `RESEND_API_KEY`), `EMAIL_FROM`    | Verification codes and reset links appear on screen |
| Images   | `CLOUDINARY_*`                                         | Files are saved to `apps/api/uploads`          |
| Google sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`          | The "Continue with Google" button is hidden |
| Payments | `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` (sandbox) | A demo bKash checkout page                |

Never commit `.env`.
