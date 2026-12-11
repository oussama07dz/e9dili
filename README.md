# Eqdili (اقضيلي)

Eqdili is a mobile-first local services marketplace connecting households and businesses in Algeria with local service professionals. The pilot targets Biskra, with geographic availability controlled by database configuration.

## Project structure

- `backend/` — NestJS API, Prisma schema, migrations, and seed data.
- `frontend/` — Next.js web app.
- `supabase/` — Supabase CLI configuration for local development.
- `data/` — Algeria wilaya and commune datasets.

## Requirements

- Git
- Node.js 20 or newer and npm
- Docker Desktop (or another Docker-compatible runtime) for local Supabase
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

## Local setup

### 1. Clone the repository

```bash
git clone https://github.com/oussama07dz/e9dili.git
cd e9dili
```

### 2. Start the local database

Make sure Docker is running, then start the Supabase stack from the repository root:

```bash
supabase start
```

The project config uses PostgreSQL port `54322`. The local Supabase Studio is normally available at <http://localhost:54323>.

### 3. Configure the backend

Copy the example environment file and use local database connection URLs. For PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

For macOS/Linux:

```bash
cp backend/.env.example backend/.env
```

Set `DATABASE_URL` and `DIRECT_URL` in `backend/.env` to:

```text
postgresql://postgres:postgres@localhost:54322/postgres?schema=public
```

Set `JWT_SECRET` to a unique random value of at least 32 characters. The other integrations (Google sign-in, Chargily, Resend, and Web Push) need their own credentials to use those features. Never commit `.env` files or share production credentials.

Install dependencies, apply the checked-in Prisma migration, and optionally load starter data:

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run seed
```

`migrate deploy` applies the schema already tracked in `backend/prisma/migrations/`. The seed script is safe to rerun and loads the wilayas, communes, categories, and services.

### 4. Configure the frontend

In a second terminal, from the repository root, copy the frontend environment example:

```powershell
Copy-Item frontend/.env.example frontend/.env.local
```

For macOS/Linux:

```bash
cp frontend/.env.example frontend/.env.local
```

The example points the app at the local backend (`http://localhost:3000`) and Socket.IO (`http://localhost:3000/chat`). Set a Google client ID only if you want to enable Google sign-in.

Install dependencies and start the frontend:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3001>. Start the API in another terminal:

```bash
cd backend
npm run start:dev
```

The API listens on <http://localhost:3000>; Swagger documentation is available at <http://localhost:3000/api/docs>.

## Database notes

The Prisma schema and migration are in GitHub. Database contents and credentials are not. For a new local database, run the migration and seed steps above. If you change the Prisma schema, create and review a migration in development before committing it.

## Useful commands

| From | Command | Purpose |
| --- | --- | --- |
| `backend/` | `npm run build` | Build the API |
| `backend/` | `npm test` | Run backend unit tests |
| `backend/` | `npm run test:e2e` | Run the backend flow simulation |
| `backend/` | `npm run prisma:studio` | Open Prisma Studio |
| `frontend/` | `npm run lint` | Lint the frontend |
| `frontend/` | `npm run build` | Build the frontend |
| Repository root | `supabase stop` | Stop the local Supabase stack |

## Security

Environment files, uploaded files, dependencies, and build output are excluded by `.gitignore`. Keep API secrets in local environment files or a secrets manager. Frontend variables prefixed with `NEXT_PUBLIC_` are exposed to browsers, so they must never contain private keys.
