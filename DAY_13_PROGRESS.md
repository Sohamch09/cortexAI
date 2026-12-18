# Day 13 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 13  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Agent Microservice Scaffolding, Dedicated Port & Database Isolation, Gateway `/api/agent` Routing, and Chat + Agent System Architecture

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_13_PROGRESS.md               # [NEW] Today's Progress Note
├── README.md                        # [UPDATED] Added Day 13 progress log
├── backend/
│   ├── gateway/                     # API Gateway (Port: 8000)
│   │   ├── controllers/user.controller.js
│   │   ├── middleware/auth.middleware.js
│   │   ├── utils/proxyWithHeader.js
│   │   ├── .env                     # [UPDATED] Added AGENT_SERVICE=http://localhost:8003
│   │   └── index.js                 # [UPDATED] Added /api/agent protected proxy route
│   ├── services/
│   │   ├── auth/                    # Auth Microservice (Port: 8001)
│   │   ├── chat/                    # Chat Microservice (Port: 8002)
│   │   └── agent/                   # [NEW] Agent Microservice (Port: 8003)
│   │       ├── config/
│   │       │   └── db.js            # [NEW] Independent MongoDB connection helper
│   │       ├── .env                 # [NEW] PORT=8003, MONGODB_URI (.../agent)
│   │       ├── index.js             # [NEW] Express server entry point for Agent service
│   │       ├── package.json         # [NEW] ES Module setup + Express 5 + Mongoose 9
│   │       └── package-lock.json
│   └── shared/redis/redis.js
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 13)

### 1. Created the Dedicated Agent Microservice (`backend/services/agent/`)

**Why create a separate `agent` microservice instead of putting AI logic inside `chat`?**
In a multi-agent AI platform, **Chat** and **Agent Execution** have very different responsibilities and scaling characteristics:
- **Chat Service (Port 8002)** handles lightweight, fast CRUD operations — creating conversations, renaming titles, saving messages, and fetching history.
- **Agent Service (Port 8003)** will host **LangChain** and **LangGraph** workflows — LLM API calls, tool execution, state machines, multi-step reasoning, and long-running inferences.

Separating them follows the **Single Responsibility Principle** and gives major architectural benefits:
1. **Independent Scaling:** Heavy AI workloads can be scaled up (more Agent instances/workers) without scaling the Chat or Auth services.
2. **Fault Isolation:** If an LLM provider times out or a LangGraph workflow throws an error, it won't crash user authentication or prevent users from browsing their past chat history.
3. **Clean Tech Flexibility:** Later, the Agent service can easily introduce streaming, job queues, or specialized AI dependencies without bloating the Chat service.

---

### 2. Agent Service Configuration & Dependencies (`backend/services/agent/package.json` & `.env`)

**`package.json` setup:**
- Uses `"type": "module"` to match the Gateway, Auth, and Chat services so the entire backend shares modern ES Module (`import`/`export`) syntax.
- Configured `"dev": "nodemon index.js"` for consistent local hot-reloading across all services.
- Installed core server dependencies (`express`, `mongoose`, `dotenv`, `nodemon`) cleanly before layering AI packages (`langchain`, `@langchain/langgraph`) on Day 14.

**`.env` configuration:**
```env
PORT=8003
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster-host>/agent"
```

**Why give the Agent service Port `8003` and its own `/agent` database?**
- **Dedicated Port (`8003`):** Every microservice in CortexAI runs as its own independent HTTP server (`Gateway: 8000`, `Auth: 8001`, `Chat: 8002`, `Agent: 8003`) so they can run concurrently without port conflicts.
- **Dedicated Database (`/agent`):** Just as Auth uses `/auth` and Chat uses `/chat`, giving Agent its own logical database (`/agent`) ensures **database-per-service isolation**. Agent checkpoints, tool execution logs, or LangGraph state won't pollute user auth tables or chat message schemas.

---

### 3. Agent Express Server & Database Connection (`backend/services/agent/index.js` & `config/db.js`)

**`backend/services/agent/index.js`:**
```javascript
import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"

dotenv.config()

const port = process.env.PORT

const app = express()
app.use(express.json())

app.get("/", (req, res) => {
    res.json({ message: "hello from agent" })
})

app.listen(port, () => {
    console.log(`agent started at port ${port}`);
    connectDB()
})
```

**Why follow the exact same server & `db.js` pattern as Auth and Chat?**
- **Consistency across microservices:** Keeping `config/db.js`, `dotenv.config()`, `express.json()`, and a `GET /` health-check route identical across `auth`, `chat`, and `agent` reduces cognitive load and makes debugging predictable.
- **Health Check Verification:** Having `GET /` return `{ message: "hello from agent" }` gives an immediate way to verify the service is alive on Port `8003` before adding complex AI routes.
- **Router Placeholder Ready:** `index.js` already includes commented router import/mount lines ready for Day 14 when agent routes and LangGraph endpoints are added.

---

### 4. API Gateway Integration (`backend/gateway/.env` & `backend/gateway/index.js`)

**Why wire the Agent service into the Gateway immediately?**
The frontend and external clients never talk directly to internal ports (`8001`, `8002`, `8003`). Every request must enter through the **API Gateway (Port `8000`)** so authentication, CORS, and routing are enforced in one central place.

**Added to `backend/gateway/.env`:**
```env
AGENT_SERVICE=http://localhost:8003
```

**Added to `backend/gateway/index.js`:**
```javascript
app.use("/api/auth", proxy(process.env.AUTH_SERVICE))
app.use("/api/chat", protect, proxyWithHeader(process.env.CHAT_SERVICE))
app.use("/api/agent", protect, proxy(process.env.AGENT_SERVICE))
```

**Why put `protect` middleware on `/api/agent`?**
Calling LLMs and running multi-agent LangGraph workflows costs compute and API credits. Placing `protect` before the proxy guarantees that **only authenticated users with a valid Redis session** can invoke `/api/agent/*` endpoints—unauthenticated requests are blocked at the Gateway before ever reaching Port `8003`.

*(Note: Currently `/api/agent` uses `proxy(...)`; if the Agent service later needs `x-user-id` forwarded for per-user agent state or memory, it can be switched to `proxyWithHeader(process.env.AGENT_SERVICE)` just like `/api/chat`.)*

---

## 🏗️ Chat & Agent Services Architecture — How It's Implemented & How It Will Work

```
╔═══════════════════════════════════════════════════════════════════════════════╗
║         CORTEXAI MICROSERVICES — CHAT & AGENT EXECUTION ARCHITECTURE          ║
╚═══════════════════════════════════════════════════════════════════════════════╝

┌───────────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND CLIENT (Port 5173)                           │
│                                                                               │
│   1. Auth Flow     ──▶ POST /api/auth/login                                   │
│   2. Chat History  ──▶ GET  /api/chat/get-conversation & /get-messages/:id    │
│   3. Send Prompt   ──▶ POST /api/chat/save-message  +  POST /api/agent/...    │
└───────────────────────────────────────┬───────────────────────────────────────┘
                                        │  HTTP + Cookie (season=...)
                                        ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY (Port 8000)                             │
│                                                                               │
│  ┌─ /api/auth/*  ──▶ proxy(AUTH_SERVICE) ──────────────────────▶ Port 8001   │
│  │                                                                            │
│  ├─ /api/chat/*  ──▶ protect ──▶ proxyWithHeader(CHAT_SERVICE) ▶ Port 8002   │
│  │                    │             (injects x-user-id header)                │
│  │                    │                                                       │
│  └─ /api/agent/* ──▶ protect ──▶ proxy(AGENT_SERVICE) ─────────▶ Port 8003   │
│                       │                                                       │
│                       ▼                                                       │
│              Redis Session Store (Docker :6379)                               │
│              Validates season cookie → attaches req.user                      │
└──────────────┬────────────────────────┬────────────────────────┬──────────────┘
               │                        │                        │
               ▼                        ▼                        ▼
┌──────────────────────┐ ┌───────────────────────────┐ ┌────────────────────────┐
│  AUTH SERVICE (:8001)│ │   CHAT SERVICE (:8002)    │ │  AGENT SERVICE (:8003) │
│                      │ │                           │ │  [Created Today]       │
│  • Firebase token    │ │  Routes (chat.routes.js): │ │                        │
│    verification      │ │  • create-conversation    │ │  Today:                │
│  • User upsert       │ │  • get-conversation       │ │  • Express server      │
│  • Redis session     │ │  • update-conversation    │ │  • Health check GET /  │
│    creation          │ │  • save-message           │ │  • MongoDB (/agent)    │
│                      │ │  • get-messages/:id       │ │                        │
│                      │ │                           │ │  Day 14 (Upcoming):    │
│                      │ │  Stores user & assistant  │ │  • LangChain LLMs      │
│                      │ │  messages per conversation│ │  • LangGraph StateGraph│
│                      │ │                           │ │  • Tool / Agent nodes  │
└──────────┬───────────┘ └─────────────┬─────────────┘ └───────────┬────────────┘
           │                           │                           │
           ▼                           ▼                           ▼
┌───────────────────────────────────────────────────────────────────────────────┐
│                            MONGODB ATLAS CLUSTER                              │
│                                                                               │
│   Database: /auth              Database: /chat             Database: /agent   │
│   • users                      • conversations             • agent runs /     │
│                                • messages (ObjectId ref)     checkpoints      │
└───────────────────────────────────────────────────────────────────────────────┘
```

### How Chat & Agent Will Collaborate (End-to-End Flow)
1. **User sends a message** from the Frontend (`Port 5173`) to Gateway (`Port 8000`).
2. **Gateway verifies the session** via `protect` against Redis (`Port 6379`).
3. **Chat Service (`Port 8002`)** persists the user's message in MongoDB (`/chat`) and provides conversation history (`get-messages/:conversationId`).
4. **Agent Service (`Port 8003`)** receives the prompt + conversation context via `/api/agent`, executes a **LangGraph** multi-step workflow powered by **LangChain** LLMs/tools, and returns the AI response.
5. **Chat Service (`Port 8002`)** stores the `assistant` reply in `messages`, keeping persistent multi-turn history across sessions.

---

## 🛠️ Diagnostic Findings & Issues Investigated Today

During testing and verification today, two blocking issues were diagnosed in the backend services (code files left untouched per documentation-only workflow):

### 1. Why `agent` (and `auth`) logged `db error` on Startup
- **Symptom:** Running `connectDB()` in `backend/services/agent` printed:
  `db error Error: querySrv ENOTFOUND _mongodb._tcp.cluster0.oswuk4p.mongodb.net`
- **Root Cause:** DNS resolution checks against both local DNS (`192.168.29.1`) and Google DNS (`8.8.8.8`) returned `Non-existent domain` for `cluster0.oswuk4p.mongodb.net` (while `mongodb.net` itself resolved normally). The Atlas cluster hostname in `.env` no longer exists or was deleted/changed.
- **Resolution Path:** Create/verify the active cluster in MongoDB Atlas, allowlist the local IP in Network Access, and update `MONGODB_URI` in `agent/.env`, `chat/.env`, and `auth/.env`.

### 2. Why `npm run dev` in `backend/services/chat` Crashed Before Binding Port `8002`
- **Symptom:** Chat service failed immediately on startup before reaching `app.listen(8002)`.
- **Root Causes Identified:**
  1. `backend/services/chat/routes/chat.routes.js` imports `../controllers/chat.controller` without the `.js` extension (required under `"type": "module"`), causing `ERR_MODULE_NOT_FOUND`.
  2. Route paths in `chat.routes.js` (`"create-conversation"`, etc.) are missing the leading `/`.
  3. `backend/services/chat/controllers/chat.controller.js` does not import `Message` from `../models/message.model.js`, which will throw `ReferenceError: Message is not defined` in `saveMessages` and `getMessages`.

---

## 🗺️ Next Steps for Day 14

### Implementing LangChain & LangGraph in the Agent Service

**Why?**
With the `agent` microservice scaffolded on Port `8003` and wired to `/api/agent` behind Gateway authentication, the foundation is ready for the intelligence layer.

**Plan:**
1. **Fix Existing Startup Blockers** — Update `MONGODB_URI` across `.env` files to an active MongoDB Atlas cluster, and fix the `chat.routes.js` / `chat.controller.js` import & route-path issues.
2. **Install LangChain & LangGraph Packages** in `backend/services/agent` (`langchain`, `@langchain/langgraph`, `@langchain/core`, and LLM provider SDK).
3. **Define LangGraph Agent Architecture** — Create graph state, LLM nodes, conditional edges, and tool bindings inside `backend/services/agent`.
4. **Expose Agent Routes & Controllers** — Create `routes/` and `controllers/` in `backend/services/agent` and mount them in `agent/index.js` so the Gateway `/api/agent` route triggers real AI responses.
