# Jhyaap Station

Delivery platform for a liquor store. Frontend apps live under `frontend/` and talk to the FastAPI backend:

- `frontend/nightowl/` customer app (browse products, cart, delivery map, chatbot, reviews)
- `frontend/admin/` admin panel for products, orders and riders
- `frontend/rider-panel/` the app riders use to see and follow deliveries
- `API/` a smaller React + Firebase client
- `shared/` shared frontend utilities and styles
- `backend/` FastAPI server using Supabase/Postgres

Frontends are React with Vite and Tailwind. The root `netlify.toml` deploys the customer, admin, and rider apps together.

## Running it locally

Clone and start with the backend:

```bash
git clone https://github.com/Sushmita-17/Jhyaap.git
cd Jhyaap/backend
python -m venv .venv
source .venv/bin/activate      # on Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` in `backend/` with your own `DATABASE_URL` and `SUPABASE_URL` (the full list is in `ENVIRONMENT_SETUP.md`), run `supabase_migrations.sql` on your database, then:

```bash
uvicorn app.main:app --reload --port 8001
```

`http://127.0.0.1:8001/health` should respond if it worked.

For each frontend (`frontend/nightowl`, `frontend/admin`, `frontend/rider-panel`) put a `.env` in its folder. Nightowl and admin need:

```
VITE_BACKEND_API_URL=http://127.0.0.1:8001
VITE_API_BASE_URL=http://127.0.0.1:8001
```

rider-panel needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Then:

```bash
cd frontend/nightowl
npm install
npm run dev
```

`node scripts/build-all.mjs` from the repository root builds the customer, admin, and rider apps together.
