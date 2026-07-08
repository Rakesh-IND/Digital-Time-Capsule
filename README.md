# Digital Time Capsule

A React + Tailwind frontend with a FastAPI backend for creating locked digital time capsules. Supabase provides Auth, Postgres, and private Storage.

The important security rule is enforced in the backend: locked capsule responses omit message and media URL fields entirely until the server-side unlock time has passed.

## Structure

- `frontend/` - Vite React app with Supabase Auth
- `backend/` - FastAPI REST API that owns capsule data and Storage signing
- `supabase/migrations/` - Postgres schema and private Storage bucket setup

## Supabase Setup

1. Create a Supabase project.
2. Run `supabase/migrations/001_initial_schema.sql` in the SQL editor or with the Supabase CLI.
3. Keep the `service_role` key server-only. Never place it in `frontend/.env`.

The migration deliberately grants table access only to `service_role`. Browser clients authenticate with Supabase Auth, then call FastAPI with the Supabase access token.

## Backend

Create `backend/.env` from `backend/.env.example`, then:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Frontend

Create `frontend/.env` from `frontend/.env.example`, then:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown by the dev server.

## Deployment Notes

This repo is configured for Vercel Services:

- `frontend` is mounted at `/`
- `backend` is mounted at `/api`

Set these Vercel environment variables before production deploy:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_STORAGE_BUCKET`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

`SUPABASE_SERVICE_ROLE_KEY` must stay server-only. Do not prefix it with `VITE_`.
