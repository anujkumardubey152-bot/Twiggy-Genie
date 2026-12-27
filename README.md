# 🌿 Twiggy Genie
### Your AI-Powered Food Discovery & Ordering Assistant

<p align="center">
  <strong>Discover food. Talk naturally. Order intelligently.</strong>
</p>

<p align="center">
  <a href="https://twiggy-genie-z6dq.vercel.app/">
    <img src="https://img.shields.io/badge/🚀_Live_Demo-Try_Twiggy_Genie-8BC34A?style=for-the-badge" alt="Live Demo"/>
  </a>
  <a href="https://github.com/anujkumardubey152-bot/Twiggy-Genie">
    <img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="GitHub"/>
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-FastAPI-3776AB?style=flat-square&logo=python&logoColor=white"/>
  <img src="https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=flat-square&logo=google"/>
  <img src="https://img.shields.io/badge/Protocol-MCP-8BC34A?style=flat-square"/>
  <img src="https://img.shields.io/badge/Frontend-Next.js-black?style=flat-square&logo=next.js"/>
  <img src="https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=flat-square&logo=postgresql"/>
</p>

---

## ✨ What is Twiggy Genie?

**Twiggy Genie** is an AI-powered food discovery and ordering assistant that connects conversational AI with real backend operations through the **Model Context Protocol (MCP)**.

Instead of manually browsing restaurants, applying filters, and navigating menus, users can simply tell Twiggy what they want.

For example:

- "Find vegetarian restaurants in Bengaluru under ₹500."
- "Show me popular dishes near me."
- "Find Jain-friendly food without peanuts."
- "Add two paneer dishes to my cart."
- "Preview my order before confirming it."
- "Track my order."

Twiggy Genie uses Google Gemini to understand natural-language requests and select the appropriate tools to perform the requested operations.

**The goal:** Make food discovery and ordering more conversational, accessible, and intelligent.

## 🚀 Try the Live Application

**[🌿 Open Twiggy Genie](https://twiggy-genie-z6dq.vercel.app/)**

Visitors can explore the application through the guest demo without creating an account. Account registration and login are also available.

## 🎯 Key Features

### 🤖 Conversational AI
- Natural-language food discovery.
- Gemini-powered intent understanding.
- Context-aware conversational interaction.
- AI-driven selection of backend tools.

### 🍽️ Restaurant & Menu Discovery
- Search restaurants by city and preferences.
- Filter by cuisine, food type, budget, and rating.
- Explore restaurant menus and dishes.
- Support for vegetarian, Jain, eggetarian, and non-vegetarian preferences.

### 🛒 Smart Cart Management
- Add dishes to a cart.
- View cart contents.
- Maintain user-specific cart data.
- Preview order details before confirmation.

### 📦 Order Management
- Place orders after valid confirmation.
- Track order status.
- Cancel eligible orders.
- Simulate the order lifecycle.

Supported order statuses:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

### 🔐 Authentication & Safety
- JWT-based user authentication.
- Guest demo access.
- User-specific carts and orders.
- Dietary preference and allergen validation.
- Expiring order confirmation IDs.
- Protection against placing orders with an invalid or outdated preview.
- Additional acknowledgement for orders above ₹2,000.

### 🔌 MCP Integration
Twiggy Genie exposes eight structured backend tools through a remote Streamable HTTP MCP server.

This separates AI reasoning from commerce operations and makes the backend capabilities available to compatible MCP clients.

---

## 🧠 System Architecture

Twiggy Genie is organized into four main layers:

1. **Frontend:** Next.js and React provide the user-facing chat experience.
2. **AI Layer:** Google Gemini interprets messages and selects tools.
3. **MCP Layer:** The MCP server exposes structured commerce operations.
4. **Commerce Layer:** FastAPI and PostgreSQL handle business logic and persistent data.

### Architecture Diagram

```mermaid
flowchart TD
    U["User"]
    F["Next.js Frontend"]
    G["Genie API"]
    AI["Google Gemini"]
    MCP["MCP Server"]
    API["FastAPI Commerce API"]
    DB[("PostgreSQL Database")]

    U --> F
    F --> G
    G <--> AI
    G <--> MCP
    MCP --> API
    API <--> DB
    G --> F
    F --> U
```

### Example: Restaurant Search Workflow

When a user asks:

"Find vegetarian restaurants in Bengaluru under ₹500."

1. The frontend sends the message to the Genie API.
2. Gemini interprets the user's intent and parameters.
3. Gemini selects the `search_restaurants` tool.
4. The MCP server executes the tool with the authenticated user's context.
5. The commerce backend queries the restaurant database.
6. Structured results return to Gemini.
7. Gemini generates a natural-language response.
8. The frontend displays the results.

---

## 🔧 MCP Tools

Twiggy Genie provides eight core tools:

| Tool | Purpose |
|---|---|
| `search_restaurants` | Discover restaurants using filters. |
| `get_menu` | Retrieve restaurant menus and dishes. |
| `add_to_cart` | Add selected dishes to the cart. |
| `view_cart` | View the current user's cart. |
| `preview_order` | Generate an order preview and confirmation ID. |
| `place_order` | Place an order using valid confirmation. |
| `track_order` | Retrieve order status. |
| `cancel_order` | Cancel an eligible order. |

**MCP transport:** Streamable HTTP  
**MCP endpoint:** `/mcp`

---

## 🛡️ Safety & Validation

Safety checks are enforced in the backend rather than depending only on AI-generated responses.

| Safeguard | Implementation |
|---|---|
| Authentication | JWT-based identity verification |
| Data isolation | User ownership checks for carts and orders |
| Dietary restrictions | Backend validation |
| Allergen restrictions | Backend validation |
| Order confirmation | Preview confirmation ID |
| Confirmation expiry | Time-limited confirmation |
| Cart integrity | Cart fingerprint validation |
| High-value orders | Additional acknowledgement above ₹2,000 |
| Order cancellation | Status-based eligibility checks |

The application is designed to prevent invalid order placement and reduce the risk of dietary restriction violations.

---

## 🧰 Technology Stack

| Layer | Technologies |
|---|---|
| Programming Language | Python, TypeScript |
| AI Model | Google Gemini |
| AI Integration | Gemini Function Calling |
| Agent Tool Protocol | Model Context Protocol (MCP) |
| Backend | FastAPI |
| Frontend | Next.js, React |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Authentication | JWT |
| Backend Hosting | Render |
| Frontend Hosting | Vercel |

---

## 📁 Project Structure

```text
Twiggy-Genie/
│
├── app/
│   ├── core/
│   │   ├── auth.py
│   │   └── security.py
│   │
│   ├── auth_api.py
│   ├── commerce.py
│   ├── database.py
│   ├── genie_api.py
│   ├── main.py
│   ├── mcp_server.py
│   ├── models.py
│   ├── schemas.py
│   └── simulator.py
│
├── frontend/
│   ├── src/
│   │   └── app/
│   ├── package.json
│   └── ...
│
├── ARCHITECTURE.md
├── README.md
├── database_export.json
├── render.yaml
├── requirements.txt
└── seed_database.py
```

---

## ⚙️ Run Locally

### Prerequisites

- Python 3.11 or later
- Node.js and npm
- PostgreSQL (or a supported local database configuration)
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/anujkumardubey152-bot/Twiggy-Genie.git

cd Twiggy-Genie
```

### 2. Set up the backend

Create and activate a virtual environment:

```bash
python -m venv venv
```

Windows:

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file using `.env.example` as a reference.

Configure the required values:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

DATABASE_URL=your_database_url

JWT_SECRET=your_random_secret
SIMULATOR_KEY=your_simulator_secret

TWIGGY_MCP_URL=http://127.0.0.1:8000/mcp
```

Never commit your actual `.env` file or API keys.

### 4. Start the backend

```bash
uvicorn app.main:app --reload
```

Backend API documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Set up the frontend

Open another terminal:

```bash
cd frontend
npm install
```

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

---

## 🌍 Deployment

The project uses separate hosting services for the frontend and backend.

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | PostgreSQL |
| AI | Google Gemini |

The frontend uses `NEXT_PUBLIC_API_URL` to communicate with the deployed backend.

The backend requires its database connection, Gemini API key, JWT secret, simulator key, and MCP configuration to be set as environment variables.

---

## 🧪 Testing & Evaluation

Important workflows to validate include:

- Guest access and user authentication.
- Restaurant search and menu retrieval.
- Dietary and allergen restrictions.
- Cart creation and updates.
- Order preview and confirmation expiry.
- Order placement, tracking, and cancellation.
- MCP tool execution.
- Frontend-to-backend communication.

An extended evaluation should measure task success rate, policy violations, average tool calls, response latency, and model usage cost across representative user intents.

---

## 🔮 Future Improvements

- Voice-based food ordering.
- Improved conversational memory.
- More personalized restaurant recommendations.
- Real-time delivery partner integrations.
- More extensive automated evaluation.
- Improved observability and production monitoring.
- Expanded MCP client compatibility.

---

## 📚 Documentation

- **[Live Application](https://twiggy-genie-z6dq.vercel.app/)**
- **[GitHub Repository](https://github.com/anujkumardubey152-bot/Twiggy-Genie)**
- **[Architecture Documentation](./ARCHITECTURE.md)**

---

## 👨‍💻 Project

**Twiggy Genie — AI-Powered Food Ordering Assistant**

Built with Python, FastAPI, Google Gemini, MCP, Next.js, and PostgreSQL.

The project explores how conversational AI and standardized tool integration can make real-world application workflows more intuitive.

<p align="center">
  <strong>🌿 Discover smarter. Eat better. Order with Twiggy Genie.</strong>
</p>
