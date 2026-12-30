# 🌿 Twiggy Genie
### AI-Powered Conversational Food Discovery & Ordering Assistant

<p align="center">
  <strong>Discover food. Talk naturally. Explore menus. Order intelligently.</strong>
</p>

<p align="center">
  <a href="https://twiggy-genie-z6dq.vercel.app/">
    <img src="https://img.shields.io/badge/🚀_LIVE_DEMO-Try_Twiggy_Genie-8BC34A?style=for-the-badge" alt="Live Demo"/>
  </a>
  <a href="https://github.com/anujkumardubey152-bot/Twiggy-Genie">
    <img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="GitHub"/>
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-FastAPI-3776AB?style=flat-square&logo=python&logoColor=white"/>
  <img src="https://img.shields.io/badge/AI-Google_Gemini-4285F4?style=flat-square&logo=google"/>
  <img src="https://img.shields.io/badge/Protocol-MCP-7C3AED?style=flat-square"/>
  <img src="https://img.shields.io/badge/Frontend-Next.js-black?style=flat-square&logo=next.js"/>
  <img src="https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=flat-square&logo=postgresql"/>
  <img src="https://img.shields.io/badge/Deployment-Vercel_%7C_Render-111111?style=flat-square"/>
</p>

---

## 🚀 Live Application

**[🌿 Experience Twiggy Genie](https://twiggy-genie-z6dq.vercel.app/)**

Explore food discovery and conversational ordering through the live application. Guest demo access is available, with account-based access also supported.

---

## 💡 What is Twiggy Genie?

**Twiggy Genie** is an AI-powered conversational food discovery and ordering assistant built to make food exploration and ordering more natural, intelligent, and accessible.

Instead of manually searching through restaurants, applying filters, and browsing multiple menus, users can simply describe what they want in everyday language.

Twiggy Genie combines **Google Gemini, Model Context Protocol (MCP), FastAPI, and Next.js** to transform natural-language requests into structured application operations.

### Example conversations

- "Find vegetarian restaurants in Bengaluru under ₹500."
- "Show me Jain-friendly dishes without peanuts."
- "Find restaurants with highly rated paneer dishes."
- "Add two dishes to my cart."
- "Show my cart and calculate the total."
- "Preview my order before confirming it."
- "Track my order."

**Core idea:** Move beyond an AI chatbot that only generates text and build an assistant that can interact with real application workflows through structured tools.

---

## ✨ Key Features

### 🤖 1. Gemini-Powered Conversational AI

- Natural-language understanding.
- Context-aware conversational interaction.
- AI-powered intent interpretation.
- Intelligent tool selection.
- Structured backend tool execution.
- Natural-language responses based on tool results.

### 🍽️ 2. Smart Restaurant & Food Discovery

- Restaurant search by city.
- Cuisine-based discovery.
- Budget and rating filters.
- Vegetarian, Jain, eggetarian, and non-vegetarian preferences.
- Restaurant menu exploration.
- Dish recommendations and food imagery.

### 🎙️ 3. Voice Interaction

- Browser-based speech recognition.
- Voice input support.
- English (India) and Hindi (India) language options.
- Text-to-speech responses.
- Hands-free conversational experience where supported by the browser.

### 🔐 4. Authentication

- Guest demo access.
- Account registration.
- Email/password login.
- Google sign-in integration.
- JWT-based authentication.
- User-specific application data.

Google sign-in requires the appropriate OAuth client configuration.

### 🛒 5. Smart Cart Management

- Add dishes to cart.
- Manage quantities.
- View cart contents.
- User-specific cart management.
- Cart validation before ordering.

### 📦 6. Intelligent Order Management

- Order preview before placement.
- Explicit user confirmation.
- Order confirmation ID.
- Order status tracking.
- Eligible order cancellation.
- Simulated order lifecycle.

Supported status flow:

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

### 🛡️ 7. Backend-Enforced Safety

- User ownership validation.
- Dietary restriction checks.
- Allergen validation.
- Single-use order confirmation IDs.
- Confirmation expiry.
- Cart fingerprint validation.
- Additional acknowledgement for orders above ₹2,000.

Business rules are enforced by backend logic rather than relying exclusively on AI-generated responses.

---

## 🧠 System Architecture

Twiggy Genie follows a layered architecture that separates the user interface, AI reasoning, tool execution, and commerce operations.

### Architecture Diagram

```mermaid
flowchart TD
    U[User]
    FE[Next.js Frontend]
    API[FastAPI Backend]
    AUTH[Authentication Layer]
    GENIE[Genie API]
    GEMINI[Google Gemini]
    CLIENT[MCP Client]
    MCP[MCP Server]
    TOOLS[Commerce Tools]
    DB[(PostgreSQL)]

    U <--> FE
    FE <--> API
    API --> AUTH
    API --> GENIE
    GENIE <--> GEMINI
    GENIE <--> CLIENT
    CLIENT <--> MCP
    MCP --> TOOLS
    TOOLS <--> DB
```

### How It Works

1. The user sends a request through the Next.js frontend.
2. The frontend communicates with the FastAPI backend.
3. The Genie API sends the request to Google Gemini.
4. Gemini interprets the user's intent and selects the appropriate tool.
5. The MCP client communicates with the MCP server.
6. The MCP server executes the requested commerce operation.
7. The backend validates the operation and interacts with PostgreSQL.
8. Structured results return to the AI orchestration layer.
9. Gemini generates a conversational response.
10. The frontend displays the response and relevant results.

---

## 🔌 Model Context Protocol (MCP) Integration

One of Twiggy Genie's core engineering components is its integration with the **Model Context Protocol (MCP)**.

MCP provides a structured way for AI applications to discover and invoke tools instead of depending entirely on manually written conversational responses.

Twiggy Genie exposes eight commerce tools:

| MCP Tool | Responsibility |
|---|---|
| `search_restaurants` | Search restaurants using supported filters. |
| `get_menu` | Retrieve restaurant menus and dishes. |
| `add_to_cart` | Add dishes to the user's cart. |
| `view_cart` | Retrieve current cart contents. |
| `preview_order` | Validate the cart and generate confirmation. |
| `place_order` | Place an order using valid confirmation. |
| `track_order` | Retrieve order status. |
| `cancel_order` | Cancel eligible orders. |

**Transport:** Streamable HTTP  
**MCP Endpoint:** `/mcp`

### Why MCP?

- Separates AI reasoning from application operations.
- Provides structured tool interfaces.
- Makes backend capabilities accessible to compatible MCP clients.
- Improves modularity and maintainability.
- Reduces dependence on unstructured AI-generated actions.

---

## 🔐 Secure Order Confirmation Workflow

Order placement follows a controlled two-stage process.

### Stage 1 — Preview

The backend validates the cart and generates a time-limited confirmation ID.

### Stage 2 — Explicit Confirmation

The user must explicitly approve the order before the placement operation is executed.

### Additional safeguards

| Safeguard | Purpose |
|---|---|
| Confirmation ID | Validates order approval. |
| Five-minute expiry | Prevents stale confirmations. |
| Single-use confirmation | Prevents confirmation reuse. |
| Cart fingerprint | Detects cart modifications after preview. |
| User ownership | Restricts access to the user's own orders. |
| High-value acknowledgement | Requires additional approval above ₹2,000. |

This design keeps critical commerce validation in the backend.

---

## 🧰 Technology Stack

| Component | Technology |
|---|---|
| Programming Languages | Python, TypeScript |
| Frontend | Next.js 15, React 19 |
| Styling | Tailwind CSS |
| Backend | FastAPI |
| AI Model | Google Gemini |
| AI Integration | Google Gen AI SDK |
| Agent Tool Protocol | Model Context Protocol |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Authentication | JWT, Google Identity Services |
| Voice | Web Speech API |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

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
│   │       ├── page.tsx
│   │       └── GoogleSignInButton.tsx
│   └── package.json
│
├── ARCHITECTURE.md
├── database_export.json
├── render.yaml
├── requirements.txt
├── seed_database.py
└── README.md
```

---

## ⚙️ Run Locally

### Prerequisites

- Python 3.11+
- Node.js and npm
- PostgreSQL database
- Google Gemini API key
- Google OAuth Web Client ID (for Google sign-in)

### 1. Clone the repository

```bash
git clone https://github.com/anujkumardubey152-bot/Twiggy-Genie.git

cd Twiggy-Genie
```

### 2. Set up the backend

```bash
python -m venv venv
```

Windows:

```powershell
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Configure backend environment

Create a root `.env` file:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

DATABASE_URL=your_database_url

JWT_SECRET_KEY=your_random_secret

TWIGGY_MCP_URL=http://127.0.0.1:8000/mcp

GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

Use the exact environment variable names expected by the application code. Never commit real credentials or API keys.

### 4. Start the backend

```bash
uvicorn app.main:app --reload
```

Backend:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

Health check:

`http://127.0.0.1:8000/health`

### 5. Set up the frontend

Open another terminal:

```bash
cd frontend

npm install
```

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000

NEXT_PUBLIC_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

Use the same Google OAuth Web Client ID on the frontend and backend.

### 6. Run the frontend

```bash
npm run dev
```

Open:

`http://localhost:3000`

---

## ☁️ Deployment Architecture

Twiggy Genie uses separate deployment services.

| Service | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | PostgreSQL |
| AI Inference | Google Gemini |

### Frontend Environment Variables

```env
NEXT_PUBLIC_API_URL=your_render_backend_url
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

### Backend Environment Variables

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
DATABASE_URL=your_postgresql_database_url
JWT_SECRET_KEY=your_secret
TWIGGY_MCP_URL=your_mcp_endpoint
GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

Configure secrets through the respective hosting dashboards, not inside source code.

---

## 🧪 Testing & Validation

Important workflows to validate:

- [ ] Frontend loads successfully.
- [ ] Backend health check responds successfully.
- [ ] Guest demo works.
- [ ] Account registration and login work.
- [ ] Google sign-in works with configured OAuth credentials.
- [ ] Restaurant search returns results.
- [ ] Menu retrieval works.
- [ ] Voice input works in a supported browser.
- [ ] Assistant speech output works.
- [ ] Cart operations work correctly.
- [ ] Dietary and allergen restrictions are enforced.
- [ ] Order preview generates a confirmation ID.
- [ ] Expired and reused confirmation IDs are rejected.
- [ ] Explicit confirmation is required before placing an order.
- [ ] High-value order acknowledgement is enforced.
- [ ] Order tracking and eligible cancellation work.

A successful frontend build does not, by itself, prove that every backend or end-to-end workflow works.

---

## 🔮 Future Scope

- Real restaurant and delivery-provider integrations.
- Payment gateway integration.
- More advanced conversational memory.
- Personalized food recommendations.
- Improved multilingual voice interaction.
- Automated end-to-end testing.
- Performance monitoring and observability.
- Expanded MCP client compatibility.

---

## 📚 Project Resources

- 🌐 **Live Application:** https://twiggy-genie-z6dq.vercel.app/
- 💻 **GitHub Repository:** https://github.com/anujkumardubey152-bot/Twiggy-Genie
- 🏗️ **Architecture Documentation:** [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## 👨‍💻 About the Project

**Twiggy Genie — AI-Powered Conversational Food Discovery & Ordering Assistant**

Built by **Anuj Kumar Dubey**.

This project explores the practical application of generative AI, tool calling, MCP integration, backend validation, and full-stack development to build an AI assistant that can perform structured application tasks.

The central engineering goal is to bridge the gap between conversational AI and useful real-world workflows.

<p align="center">
  <strong>🌿 Discover smarter. Eat better. Order with Twiggy Genie.</strong>
</p>
