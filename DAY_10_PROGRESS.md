# Day 10 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 10  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Chat Microservice Initialization, Conversation Data Model & Chat Architecture Design

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_10_PROGRESS.md           # [NEW] Today's Progress Note
├── README.md
├── backend/
│   ├── gateway/                 # API Gateway (Port: 8000)
│   ├── services/
│   │   ├── auth/                # Auth Microservice (Port: 8001)
│   │   └── chat/                # [NEW] Chat Microservice (Port: 8002)
│   │       ├── config/
│   │       │   └── db.js        # [NEW] MongoDB connection (same pattern as Auth)
│   │       ├── models/
│   │       │   └── conversation.model.js  # [NEW] Conversation Mongoose schema
│   │       ├── .env             # [NEW] PORT=8002, MONGODB_URI
│   │       ├── index.js         # [NEW] Express server entry point for Chat service
│   │       └── package.json     # [NEW] ES Module setup + dependencies
│   └── shared/
│       └── redis/redis.js
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 10)

### 1. Chat Microservice Initialization (`backend/services/chat/`)

**Why a separate microservice for Chat?**
Chat is a fundamentally different domain from Authentication. In the future:
- Chat will need **WebSocket connections** for real-time message streaming.
- Chat will need **AI model API calls** (OpenAI/Claude) that are slow and compute-heavy.
- Chat will need its own **message queue** or **streaming pipeline**.

Putting all this inside the Auth service would violate the Single Responsibility Principle and create a bloated, hard-to-maintain service. By isolating it, the Chat service can be scaled independently (e.g., spin up 5 Chat instances during peak usage while Auth stays at 1).

**`backend/services/chat/index.js`** — Chat Express Server:
```javascript
import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"

dotenv.config()
const port = process.env.PORT   // Port 8002

const app = express()
app.use(express.json())

app.get("/", (req, res) => {
    res.json({ message: "hello from chat" })
})

app.listen(port, () => {
    console.log(`chat started at port ${port}`)
    connectDB()
})
```
This follows the exact same structural pattern as the Auth service — intentionally. Consistent patterns across microservices make the codebase easier to understand and onboard new developers.

---

### 2. MongoDB Connection (`backend/services/chat/config/db.js`)

**Why does Chat have its own `db.js`?**
Each microservice manages its own database connection independently. Even though both Auth and Chat connect to the same MongoDB Atlas cluster, having separate connection instances means:
- A database error in Chat doesn't propagate to Auth.
- Each service can have its own connection pool settings in the future.
- Services could point to completely different databases if needed (e.g., separate MongoDB clusters for different compliance regions).

---

### 3. Conversation Data Model (`backend/services/chat/models/conversation.model.js`)

**Why was this the first model to create?**
Before implementing any controller or route, you must first define the data shape. The Conversation model answers: "What does a conversation look like in the database?"

```javascript
import mongoose from "mongoose"

const conversationSchema = new mongoose.Schema({
    title: {
        type: String,
        default: "New Chat"     // Auto-generated title for each new chat
    },
    userId: {
        type: String            // Links the conversation to a specific user
    }
}, {
    timestamps: true            // Auto adds createdAt, updatedAt
})

const conversation = mongoose.model("conversation", conversationSchema)
export default conversation
```

**Field-by-field explanation:**

| Field | Type | Why |
|---|---|---|
| `title` | String (default: "New Chat") | Displays in the sidebar chat list. Will be auto-generated from the first message in Day 11. |
| `userId` | String | Every conversation must belong to a user. This is the foreign key linking to the `firebaseUid` or MongoDB `_id` from the User model in the Auth service. Without this, any user could read anyone else's conversations. |
| `timestamps: true` | Auto fields | `createdAt` sorts conversations chronologically in the sidebar. `updatedAt` lets us show "last active" time. |

**What will be added later?**
- `messages: [{ role, content, timestamp }]` — embedded message array, OR a separate `Message` collection linked by `conversationId`.
- `agentType: String` — which AI model/agent is handling this conversation.

---

## 🏗️ Chat Service Architecture — How It Works

```
╔═══════════════════════════════════════════════════════════════════╗
║                    COMPLETE CHAT FLOW                             ║
╚═══════════════════════════════════════════════════════════════════╝

┌──────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Port 5173)                          │
│                   React + Vite + Redux                           │
│                                                                  │
│  ┌─────────────────────────────────────────────────┐             │
│  │               Chat UI Page (future)             │             │
│  │  ┌──────────────┐   ┌────────────────────────┐  │             │
│  │  │  Sidebar     │   │  Chat Window           │  │             │
│  │  │  • New Chat  │   │  • Message bubbles     │  │             │
│  │  │  • Past      │   │  • Input box           │  │             │
│  │  │    Chats     │   │  • Send button         │  │             │
│  │  └──────────────┘   └────────────────────────┘  │             │
│  └─────────────────────────────────────────────────┘             │
└───────────────────────────┬──────────────────────────────────────┘
                            │ HTTP requests (with session cookie)
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│                  API GATEWAY (Port 8000)                         │
│                                                                  │
│  Route: POST /api/chat/conversation  ──▶ protect ──▶ Chat :8002  │
│  Route: GET  /api/chat/conversations ──▶ protect ──▶ Chat :8002  │
│  Route: POST /api/chat/message       ──▶ protect ──▶ Chat :8002  │
│                                                                  │
│  [protect middleware validates Redis session before proxying]    │
└───────────────────────────┬──────────────────────────────────────┘
                            │
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│               CHAT MICROSERVICE (Port 8002)                      │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │  Routes (Day 11)                                        │     │
│  │  POST /conversation  → createConversation controller    │     │
│  │  GET  /conversations → getUserConversations controller  │     │
│  │  POST /message       → sendMessage controller           │     │
│  └──────────────────────────────┬──────────────────────────┘     │
│                                 │                                │
│  ┌──────────────────────────────▼──────────────────────────┐     │
│  │  Controllers (Day 11)                                   │     │
│  │  createConversation()                                   │     │
│  │    → Conversation.create({ userId, title:"New Chat" })  │     │
│  │    → return new conversation document                   │     │
│  │                                                         │     │
│  │  sendMessage()                                          │     │
│  │    → Save user message to DB                            │     │
│  │    → Call AI model API (OpenAI/Gemini)                  │     │
│  │    → Save AI response to DB                             │     │
│  │    → Return AI response to frontend                     │     │
│  └──────────────────────────────┬──────────────────────────┘     │
│                                 │                                │
│  ┌──────────────────────────────▼──────────────────────────┐     │
│  │  Models (TODAY ✅)                                       │     │
│  │  conversation.model.js                                  │     │
│  │    → { title, userId, timestamps }                      │     │
│  │                                                         │     │
│  │  message.model.js (Day 11)                              │     │
│  │    → { conversationId, role, content, timestamp }       │     │
│  └──────────────────────────────┬──────────────────────────┘     │
└───────────────────────────────┬─┘                                 
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     MongoDB Atlas                               │
│                                                                 │
│   Collection: conversations                                     │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  { _id, title: "New Chat", userId: "gcH37...",          │   │
│   │    createdAt, updatedAt }                               │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│   Collection: messages (Day 11)                                 │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │  { _id, conversationId: ObjectId, role: "user",         │   │
│   │    content: "Hello!", timestamp }                       │   │
│   │  { _id, conversationId: ObjectId, role: "assistant",    │   │
│   │    content: "Hi! How can I help?", timestamp }          │   │
│   └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

### Complete Request Lifecycle — "User Sends a Message"

```
1. [Frontend]
   User types "What is AI?" and clicks Send
   → POST /api/chat/message { conversationId, content: "What is AI?" }
   → Cookie: season=abc123 (sent automatically)

2. [Gateway :8000]
   → Matches route /api/chat/message
   → protect middleware runs:
       redis.get("season-abc123") → { userId, name, email } ✅
       req.user = { userId, name, email }
   → Proxies request to Chat service :8002

3. [Chat Service :8002]
   → sendMessage controller runs
   → Saves user message to MongoDB:
       Message.create({ conversationId, role:"user", content:"What is AI?" })
   → Calls AI API (OpenAI/Gemini):
       openai.chat.completions.create({ messages: [...history] })
   → Receives AI response: "AI stands for Artificial Intelligence..."
   → Saves AI response to MongoDB:
       Message.create({ conversationId, role:"assistant", content:"AI stands for..." })
   → Returns response to Gateway

4. [Frontend]
   Receives { role: "assistant", content: "AI stands for..." }
   → Renders as a chat bubble in the UI
```

---

## 🛠️ Errors Encountered Today & How They Were Fixed

*(No critical blocking errors today — Day 10 focused on scaffolding and model design.)*

---

## 🗺️ Next Steps for Day 11

### Create Chat Controllers & Routes

**Why Controllers next?**
The model defines *what* data looks like. The controller defines *what to do* with that data — the actual business logic. Now that the Conversation model exists, the controllers can import and use it.

**Plan:**
1. **Create `backend/services/chat/controllers/chat.controller.js`**
   - `createConversation(req, res)` — creates a new `Conversation` document in MongoDB with `userId` from the session.
   - `getUserConversations(req, res)` — fetches all conversations belonging to the logged-in user.
   - `sendMessage(req, res)` — saves a user message and returns an AI agent response.

2. **Create `backend/services/chat/models/message.model.js`**
   - Schema: `{ conversationId, role: "user" | "assistant", content, timestamp }`.

3. **Create `backend/services/chat/routes/chat.routes.js`**
   - Wire controllers to HTTP routes.

4. **Wire Chat to Gateway (`backend/gateway/index.js`)**
   - Add: `app.use("/api/chat", protect, proxy(process.env.CHAT_SERVICE))`
