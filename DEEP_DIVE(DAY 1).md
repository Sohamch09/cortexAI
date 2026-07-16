# CortexAI — Deep Dive Documentation

> **Purpose of this file:** A detailed technical deep-dive into the CortexAI project architecture and every implementation decision made from Day 1 through the current state. This is a living reference document for revision, interviews, and future contributors.

---

## 🧠 What Is CortexAI?

CortexAI is a **Multi-Agent AI Platform** — a full-stack web application where users will be able to deploy, orchestrate, and interact with autonomous AI agents. Think of it as a workspace for AI: you log in, and the platform gives you AI agents that can perform complex tasks on your behalf.

**Tech Stack:**
- **Frontend:** React 19, Vite, Tailwind CSS v4
- **Backend:** Node.js, Express.js (Microservices)
- **Database:** MongoDB (via Mongoose)
- **Cache / Session Store:** Redis (via ioredis, Docker)
- **Authentication:** Firebase Admin SDK + Google OAuth 2.0
- **Architecture Pattern:** Microservices with API Gateway

---

## 🏗️ WHY Microservices? (The Core Architecture Decision)

Before writing a single line of code, the project's most fundamental decision was: **Monolith or Microservices?**

A **Monolith** (traditional approach) means one single server handles everything — auth, AI logic, user data, etc. It is simpler to start with, but it has serious problems for an AI platform:

| Problem with a Monolith | Why It Matters for CortexAI |
|---|---|
| A crash in the AI agent logic crashes your auth too | Users get logged out randomly |
| Scaling the whole server just because AI is slow | Wastes compute resources |
| Hard to add different languages/runtimes (e.g. Python AI) | AI frameworks like LangGraph prefer Python |

**Microservices** solves all of this:

```
┌─────────────────────────────────────────────────────────┐
│                FRONTEND (Port 5173)                     │
│            React + Vite + Tailwind CSS                  │
│  Only talks to ONE address: http://localhost:8000        │
└──────────────────────────┬──────────────────────────────┘
                           │ All HTTP requests go here
                           ▼
┌─────────────────────────────────────────────────────────┐
│              API GATEWAY (Port 8000)                    │
│  • CORS enforcement                                     │
│  • Cookie parsing                                       │
│  • Session validation (protect middleware)              │
│  • Reverse Proxy → routes requests to correct service   │
└────────────┬───────────────────────────┬────────────────┘
             │                           │
             ▼                           ▼
┌────────────────────────┐    ┌──────────────────────────┐
│  AUTH SERVICE          │    │  AI AGENT SERVICE        │
│  (Port 8001)           │    │  (Future - Port 8002)    │
│  • Firebase token      │    │  • LangGraph workflows   │
│    verification        │    │  • Multi-agent chains    │
│  • MongoDB user sync   │    │  • Tool use / memory     │
│  • Session creation    │    └──────────────────────────┘
└────────────┬───────────┘
             │ Reads/Writes user sessions
             ▼
┌────────────────────────┐
│  Redis (Docker)        │  ← In-memory cache (lightning fast)
│  Port 6379             │
│  TTL: 7 days           │
└────────────────────────┘
             │ Permanent user profiles
             ▼
┌────────────────────────┐
│  MongoDB Atlas         │  ← Persistent database
│  Collections:          │
│  • users               │
└────────────────────────┘
```

**Key principle:** The frontend never knows where `Auth` or `AI` lives. It only ever talks to the Gateway. This means you can move, replace, or scale any service without touching the frontend at all.

---

## 📅 DAY 1 — Foundational Scaffolding

### Goal
Before writing any business logic, build the skeleton of the project. The skeleton must reflect the final architecture — so no restructuring is needed later.

### 1.1 Monorepo Directory Layout

```
cortexAI/                     ← Root of the entire project
├── backend/
│   ├── gateway/              ← API Gateway service lives here
│   ├── services/
│   │   └── auth/             ← Auth microservice lives here
│   └── shared/               ← Code shared between services (Redis client, utils)
└── frontend/                 ← React application
```

**Why this layout?**
- `backend/gateway` and `backend/services/*` are separate Node.js projects (each with their own `package.json`). They run as independent processes.
- `backend/shared/` is NOT a separate Node.js process. It is a folder containing utility files (like the Redis client) that are imported by multiple services using relative paths. This avoids duplicating code across services.
- `frontend/` is completely isolated from the backend — it communicates only through HTTP, never through shared code.

### 1.2 API Gateway — First Service Initialized

**File:** `backend/gateway/index.js`

The Gateway was the very first service to be written because every other piece of the architecture plugs into it.

```javascript
// backend/gateway/index.js (Day 1 state)
import express from "express"
import dotenv from "dotenv"
dotenv.config()

const app = express()
const port = process.env.PORT

app.get("/", (req, res) => {
    res.json({ message: "hello from gateway" })
})

app.listen(port, () => {
    console.log(`gateway started at port ${port}`)
})
```

**What each line does:**
- `import express` — brings in Express.js, the web framework that handles HTTP routes and middleware.
- `import dotenv` / `dotenv.config()` — loads `backend/gateway/.env` file into `process.env`. This is how the server reads configuration like `PORT=8000` without hardcoding it.
- `process.env.PORT` — the port comes from the `.env` file, not from code. This is a best practice: you can change the port without touching code.
- `app.get("/", ...)` — a health check endpoint. When you visit `http://localhost:8000/`, the gateway responds to confirm it's alive.
- `app.listen(port, ...)` — starts the HTTP server.

**Why `"type": "module"` in `package.json`?**
The project uses `import/export` (ES Module syntax) instead of `require()` (CommonJS). This is the modern JavaScript standard. Setting `"type": "module"` tells Node.js to treat all `.js` files as ES Modules.

**Why `nodemon`?**
During development, every time you save a file, `nodemon` automatically restarts the Node.js server. Without it, you'd have to manually `Ctrl+C` and re-run `node index.js` after every change.

---

## 📅 DAY 2 — Auth Microservice + MongoDB + Reverse Proxy

### Goal
Create the Auth microservice (its own independent Node.js server), connect it to MongoDB, design the User data model, and wire the Gateway to forward auth requests to it.

### 2.1 Auth Microservice Initialization

**File:** `backend/services/auth/index.js`

```javascript
import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"
import router from "./routes/auth.routes.js"

dotenv.config()
const port = process.env.PORT   // Port 8001 (from auth service .env)

const app = express()
app.use(express.json())         // Parse JSON request bodies
app.use("/", router)            // Mount all auth routes

app.listen(port, () => {
    console.log(`auth started at port ${port}`)
    connectDB()                 // Connect to MongoDB when server starts
})
```

**Why a completely separate server for Auth?**
The Auth service is responsible for *one thing only*: verifying identities and managing user accounts. By isolating it:
- If we ever want to switch from Firebase to Auth0 or a custom JWT system, we only change the Auth service.
- The AI service and Gateway never need to know how authentication works internally.

**Why `app.use(express.json())`?**
When the frontend sends a login request with `{ token: "eyJ..." }` in the request body, that data arrives as a raw string. `express.json()` is middleware that automatically parses that string and makes it available as a JavaScript object at `req.body`. Without this line, `req.body` would be `undefined`.

### 2.2 MongoDB Connection

**File:** `backend/services/auth/config/db.js`

```javascript
import mongoose from "mongoose"

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI)
        console.log("db connected")
    } catch (error) {
        console.log(`db error ${error}`)
    }
}

export default connectDB
```

**Why MongoDB?**
MongoDB is a NoSQL document database. Instead of tables and rows like SQL, it stores data as JSON-like documents. This is perfect for a project where the user profile shape might evolve — you can add new fields to documents without running database migrations.

**Why Mongoose?**
Mongoose sits on top of MongoDB and gives you:
1. **Schemas** — define the shape and types of your documents.
2. **Models** — JavaScript classes that represent collections (like tables).
3. **Built-in validation** and helpful query methods.

**Why is `connectDB()` called inside `app.listen()` callback?**
The callback of `app.listen()` fires only after the HTTP server is successfully running. This is a clean pattern: "Start listening for requests, then connect to the database." If the DB fails, the server is still running and can return a meaningful error rather than crashing entirely.

### 2.3 The User Data Model

**File:** `backend/services/auth/model/user.model.js`

```javascript
import mongoose from "mongoose"

const userSchema = new mongoose.Schema({
    firebaseUid: { type: String, unique: true },   // The bridge to Firebase
    name:   String,
    email:  String,
    avatar: String
}, { timestamps: true })

const User = mongoose.model("User", userSchema)
export default User
```

**Why `firebaseUid`?**
Firebase manages authentication (who the user is). MongoDB manages application data (what the user has). The `firebaseUid` is the *foreign key* that bridges these two systems. When a user logs in via Google:
- Firebase gives us `decoded.uid` (e.g., `"gcH37LOD2zcAGMdQ6OtQKDlQq042"`).
- We query MongoDB: `User.findOne({ firebaseUid: "gcH37LOD2zcAGMdQ6OtQKDlQq042" })`.
- If found → existing user, return their profile.
- If not found → create a new document with their Google profile data.

**Why `unique: true` on `firebaseUid`?**
This creates a unique index in MongoDB, ensuring the same Google account can never accidentally create two user records. If `User.create()` is called twice with the same `firebaseUid`, MongoDB throws a duplicate key error.

**Why `timestamps: true`?**
Mongoose automatically adds `createdAt` and `updatedAt` fields to every document. This is useful for analytics ("when did this user first sign up?") and debugging ("when was this record last modified?").

### 2.4 API Gateway Reverse Proxy

**File:** `backend/gateway/index.js` — updated on Day 2

```javascript
import proxy from "express-http-proxy"
// ...
app.use("/api/auth", proxy(process.env.AUTH_SERVICE))
// AUTH_SERVICE=http://localhost:8001 (in gateway .env)
```

**What is a Reverse Proxy and why do we need it?**

Without a Gateway, the frontend would need to know the addresses of ALL services:
```
// Without Gateway (BAD):
api.post("http://localhost:8001/login", ...)  // Auth
api.post("http://localhost:8002/chat", ...)   // AI Agent
api.post("http://localhost:8003/files", ...)  // File service
```

Every time a service moves, changes port, or gets added, the frontend code breaks. With the Gateway:
```
// With Gateway (GOOD):
api.post("http://localhost:8000/api/auth/login", ...)  // All go to Gateway
api.post("http://localhost:8000/api/ai/chat", ...)
api.post("http://localhost:8000/api/files/upload", ...)
```

The Gateway sees `/api/auth/...` and forwards it internally to `http://localhost:8001`. The frontend never knows Port `8001` exists.

**`express-http-proxy`** is the library that does this forwarding. It:
1. Receives the request at the Gateway.
2. Creates a new identical request to the target service.
3. Receives the target service's response.
4. Forwards that response back to the original caller (the browser).

---

## 📐 Day 1 & Day 2 — Architecture Summary

By the end of Day 2, the foundational plumbing of the entire backend was in place:

```
Day 2 State:

Frontend (not yet built)
  └──[POST /api/auth/login]──▶  Gateway (Port 8000)
                                  └──[forwards to]──▶  Auth Service (Port 8001)
                                                          ├── express.json() parses body
                                                          ├── (Future: verifyToken)
                                                          └── MongoDB connected ✅
```

**What was deliberately NOT built yet:**
- Firebase token verification (needs Firebase Admin SDK — Day 3)
- Session management (needs Redis — Day 6)
- The actual login controller (needs the model + Firebase + Redis all ready first)
- Frontend (needs backend to be stable first)

This "foundation first" approach is how professional engineers build systems: get the architecture right, then fill in the business logic.

---

## 🗂️ Reference: All Key Files

| File | Purpose |
|---|---|
| `backend/gateway/index.js` | Single entry point for all HTTP traffic |
| `backend/gateway/middleware/auth.middleware.js` | Redis session guard (`protect`) |
| `backend/gateway/controllers/user.controller.js` | Returns `req.user` from session |
| `backend/services/auth/index.js` | Auth microservice Express server |
| `backend/services/auth/config/db.js` | MongoDB connection |
| `backend/services/auth/config/firebase.js` | Firebase Admin SDK init |
| `backend/services/auth/model/user.model.js` | Mongoose User schema |
| `backend/services/auth/controllers/auth.controller.js` | login / logout logic |
| `backend/shared/redis/redis.js` | Shared ioredis client |
| `backend/docker-compose.yml` | Redis container orchestration |
| `frontend/utils/firebase.js` | Firebase client SDK |
| `frontend/utils/axios.js` | Pre-configured Axios HTTP client |
| `frontend/src/pages/Home.jsx` | Login UI + Google OAuth trigger |
| `frontend/src/features/getCurrentUser.js` | Fetch current session user |
