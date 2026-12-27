# Twiggy Genie

**Order food from any AI assistant using MCP.**

Twiggy Genie is an AI-powered food ordering platform connecting conversational AI with restaurant discovery, menus, carts, order previews, and order tracking.

## Architecture

1. Commerce API — FastAPI backend.
2. MCP Server — Eight tools over Streamable HTTP.
3. Genie Assistant — Gemini-powered conversational assistant.
4. Web Application — Next.js chat interface.

## MCP Tools

- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `view_cart`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`

## Safety Features

- User-specific authentication, carts, and orders.
- Dietary preference and allergen validation.
- Order preview and confirmation.
- Additional acknowledgement for orders above Rs. 2,000.
- Expiring order confirmation IDs.

## Technology Stack

- Python and FastAPI
- MCP Python SDK
- Google Gemini
- Next.js, React, TypeScript
- SQLAlchemy
- PostgreSQL / SQLite

## Local Setup

Install backend dependencies:

```bash
pip install -r requirements.txt
```

Configure environment variables using `.env.example`.

Start backend:

```bash
uvicorn app.main:app --reload
```

Start frontend:

```bash
cd frontend
npm install
npm run dev
```

## Deployment

- Backend: Render
- Frontend: Vercel
- Database: PostgreSQL

## Project Status

Deployment and end-to-end validation are in progress. Production readiness is not yet verified.

## Security

Never commit API keys, passwords, JWT secrets, or production environment files.
