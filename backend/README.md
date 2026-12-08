# Jhyaap Station — Backend

FastAPI + Supabase (Postgres) backend for the Jhyaap Station liquor delivery platform.

## Setup
1. Copy `.env.example` to `.env` and fill in real values (never commit `.env`)
2. Create and activate the virtual environment (Python 3.11 recommended):
   - Windows: `py -3.11 -m venv .venv` then `.\.venv\Scripts\Activate.ps1`
   - macOS/Linux: `python3.11 -m venv .venv` then `source .venv/bin/activate`
3. Install dependencies: `pip install -r requirements.txt`
4. Run the dev server: `uvicorn app.main:app --reload`

## Health check
- `GET /` returns API status and the health-check path.
- `GET /health` checks database and Redis readiness.
- `GET /favicon.ico` returns `204 No Content`; this API does not serve a browser favicon.

## Render deployment
When Render's root directory is the repository root, use:
- Build command: `pip install -r requirements.txt`
- Start command: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
