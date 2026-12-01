# ShopSphere

Full-stack e-commerce app (React + Express + PostgreSQL) with OTP login by email or phone.

## Run it

Requirements: Node 18+ and PostgreSQL 13+ (local install, Docker, or a hosted database such as Neon or Supabase).

```bash
# 0. Create the database once
createdb shopsphere         # or: psql -U postgres -c "CREATE DATABASE shopsphere"
# Docker alternative:
# docker run -d --name shopsphere-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=shopsphere -p 5432:5432 postgres:16

# 1. Backend
cd backend
cp .env.example .env        # edit DATABASE_URL and JWT_SECRET
npm install
npm run db:init             # creates all tables from db/schema.sql
npm run seed                # sample categories and products
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

## OTP login

- Customer enters an email or a 10 digit mobile number, receives a 6 digit OTP, and is logged in (new users are created automatically).
- OTPs are stored hashed, expire after 5 minutes, allow 5 wrong attempts, and sending is rate limited.
- **Dev mode:** if SMTP / Twilio are not configured, the OTP is printed in the backend console.
- **Real delivery:** fill `SMTP_*` for email and `TWILIO_*` for SMS in `backend/.env`. For SMS in India, a DLT-registered sender is required.

## Admin access

Put your email in `ADMIN_EMAILS` in `.env`, then log in with that email via OTP. The account is created with the admin role and `/admin` opens.

## Database

Schema lives in `backend/db/schema.sql` (users, addresses, otps, categories, products, cart_items, orders, order_items, order_tracking). `npm run db:init` is safe to run again.
Orders are placed inside one transaction that locks the product rows, so two buyers cannot take the last item, and stock, order, items and cart always change together. For hosted databases that need SSL, set `PGSSL=true`.
`npm run seed -- --reset` wipes products, categories, carts and orders (development only).

## What is included

Customer: browse, search, filter by category and price, sort, pagination, product detail, cart, checkout (COD), order history with tracking steps, cancel before shipping, profile.
Admin: dashboard (revenue, orders, customers, 30-day chart, low stock), product CRUD with stock, categories, order status updates, customer block/unblock.
Security: JWT auth, role guard, helmet, CORS, rate limiting, hashed OTPs, parameterized SQL queries, CHECK constraints (no negative stock or prices), transactional stock reduction on order.

## Not built yet

- Online payments: the `ONLINE` option records the order as payment pending. Add Razorpay or Stripe (create payment in `routes/orders.js`, mark paid via a webhook).
- Image upload (products use image URLs), reviews, coupons, email order confirmations, automated tests.
