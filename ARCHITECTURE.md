# Twiggy Genie — System Architecture

## 1. Overview
Twiggy Genie connects a Next.js interface, Gemini AI, FastAPI commerce backend, and an MCP server.

## 2. High-Level Architecture

```text
USER
  |
  v
NEXT.JS FRONTEND
  |
  v
FASTAPI BACKEND
  |
  +---- Authentication
  +---- Commerce API
  +---- Gemini Genie API
              |
              v
          GEMINI AI
              |
              v
          MCP CLIENT
              |
              v
          MCP SERVER
              |
              v
          DATABASE
```

## 3. Backend Components

| File | Responsibility |
|---|---|
| app/main.py | FastAPI application |
| app/auth_api.py | Authentication endpoints |
| app/commerce.py | Cart operations and validation |
| app/genie_api.py | Gemini chat integration |
| app/mcp_server.py | MCP tools |
| app/simulator.py | Order status simulation |
| app/models.py | Database models |
| app/database.py | Database connection |
| app/schemas.py | Request schemas |

## 4. MCP Tools

- search_restaurants
- get_menu
- add_to_cart
- view_cart
- preview_order
- place_order
- track_order
- cancel_order

## 5. Order Workflow

1. User requests food.
2. Genie searches restaurants and menus.
3. User adds dishes to the cart.
4. Backend validates dietary preferences and allergens.
5. Genie generates an order preview.
6. User confirms the order.
7. Backend validates the confirmation ID and places the order.
8. User tracks order status.

## 6. Security

- Bearer-token authentication.
- User-specific carts and orders.
- Dietary and allergen validation.
- Expiring, single-use order confirmations.
- Additional acknowledgement for orders above Rs. 2,000.

## 7. Deployment Plan

- Frontend: Vercel
- Backend and MCP: Render
- Database: PostgreSQL
- AI: Google Gemini

## 8. Validation Status

Deployment and end-to-end validation are pending. Production readiness must be confirmed through testing.
