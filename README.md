# TOLIV

Premium extended-stay marketplace for Bengaluru. The platform covers property discovery, search, stay detail, enquiry submission, and a full back-office Operations Console (admin, staff, owner, corporate portals) with quotations, bookings, invoices and financial reporting.

Built with [Lovable](https://lovable.dev) and extended with a custom backend.

---

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React 19, TanStack Start (SSR), TanStack Router, Tailwind CSS v4 |
| UI components | shadcn/ui (Radix primitives) |
| Backend | Node.js, Express, Prisma ORM |
| Database | MongoDB Atlas (Replica Set required) |
| Auth | JWT, HTTP-only cookies, role + permission RBAC |
| Build | Vite + Nitro (node-server preset) |
| Testing | Vitest (frontend unit + backend unit + backend integration) |

### Frontend structure

```
src/
  features/
    admin/        # Operations Console — admin portal
    explore/      # Customer-facing property discovery and stay pages
    operations/   # Shared operations UI (bookings, invoices, quotes, reports)
    portals/      # Portal shells (corporate, owner, staff, customer)
    enquiries/    # Enquiry submission API
    auth/         # Auth API and hooks
    stay-request/ # Acquisition landing page (/stay-request)
  routes/         # TanStack Router file-based routes
  components/ui/  # shadcn/ui components
  lib/            # Utilities, error capture, metadata helpers
  assets/         # Catalogue seed asset JSON files
```

### Backend structure

```
backend/src/
  routes/       # Express routers (one file per resource)
  services/     # Business logic extracted from routes (dashboard, finance, inventory)
  schemas/      # Zod validation schemas
  auth/         # Session handling, permissions, RBAC
  middleware/   # requireAuth, requireRole, requireOperations, error handler
  config/       # Env validation (Zod)
  db/           # Prisma client singleton
  utils/        # Auth token helpers, slug utilities
```

---

## Local development

### Prerequisites

- Node.js 20+ and npm (or Bun)
- MongoDB replica set (local or Atlas). A local replica set is required for Prisma transactions.

### 1. Frontend

```sh
# Install dependencies
npm install

# Start dev server (SSR mode)
npm run dev
```

The frontend runs at **http://localhost:5173** by default.

### 2. Backend

```sh
# Install backend dependencies
npm install --prefix backend

# Copy and configure environment
cp backend/.env.example backend/.env
# Edit backend/.env — set DATABASE_URL and JWT_SECRET at minimum

# Generate Prisma client
npm run prisma:generate --prefix backend

# Seed the database (creates the initial admin account)
npm run seed --prefix backend

# Start the backend in dev mode
npm run dev:server
```

The backend API runs at **http://localhost:4000** by default.

### Environment variables (backend)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | MongoDB connection string (replica set) |
| `JWT_SECRET` | ✅ | Signing key, minimum 16 characters |
| `FRONTEND_ORIGIN` | ✅ | Allowed CORS origin, e.g. `http://localhost:5173` |
| `PORT` | — | Defaults to `4000` |
| `HOST` | — | Defaults to `127.0.0.1` |
| `JWT_EXPIRES_IN` | — | Defaults to `7d` |
| `COOKIE_NAME` | — | Defaults to `toliv_admin_token` |

---

## Testing

```sh
# Frontend unit tests
npm run test:frontend

# Backend unit tests (no DB required)
npm run test:backend

# All tests
npm run test:all

# Backend integration tests (requires TEST_DATABASE_URL pointing to a local replica set)
npm run test:integration
```

> Integration tests require a local MongoDB replica set database named `toliv_<suite>_test`. See `backend/tests/integration-safety.ts` for the enforced naming convention.

---

## Build

```sh
# Build backend
npm run build:server

# Build frontend (SSR, Nitro node-server)
npm run build:all

# Full validation (typecheck + tests + build)
npm run validate
```

---

## Production deployment

The backend is managed with PM2 (`ecosystem.config.cjs`). The frontend is a Nitro SSR server.

```sh
# Start backend with PM2
pm2 start ecosystem.config.cjs

# Start frontend (after build)
node .output/server/index.mjs
```

---

## Portals and routes

| Path | Portal |
|---|---|
| `/explore` | Customer — property discovery |
| `/stay-request` | Acquisition landing page |
| `/admin` | Admin portal (operations console) |
| `/staff` | Staff portal |
| `/owner` | Owner portal |
| `/corporate` | Corporate employee portal |

---

## Docs

Release notes and audit reports are in `docs/`.
