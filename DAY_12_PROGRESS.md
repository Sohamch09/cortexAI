# Day 12 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 12  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Chat Message Persistence, Conversation Update Controller, Route Wiring & Gateway `protect` Integration

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_12_PROGRESS.md           # [NEW] Today's Progress Note
├── README.md
├── backend/
│   ├── gateway/                 # API Gateway (Port: 8000)
│   │   ├── controllers/user.controller.js
│   │   ├── middleware/auth.middleware.js
│   │   ├── utils/proxyWithHeader.js
│   │   ├── .env
│   │   └── index.js             # [UPDATED] /api/chat now uses protect + proxyWithHeader
│   ├── services/
│   │   ├── auth/                # Auth Microservice (Port: 8001)
│   │   └── chat/                # Chat Microservice (Port: 8002)
│   │       ├── config/db.js
│   │       ├── controllers/
│   │       │   └── chat.controller.js  # [UPDATED] +updateConversation, +saveMessages, +getMessages
│   │       ├── models/
│   │       │   ├── conversation.model.js
│   │       │   └── message.model.js
│   │       ├── routes/
│   │       │   └── chat.routes.js      # [NEW] All 5 chat endpoints wired
│   │       ├── index.js                # [UPDATED] Mounted chat router
│   │       └── package.json
│   └── shared/redis/redis.js
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 12)

### 1. `updateConversation` Controller — Rename a Conversation

**Why was this needed?**
Every new conversation starts with the default title `"New Chat"`. But after the user sends their first message, the title should reflect the topic — for example, "Explain Quantum Computing" or "Write a Python Script." Without this controller, all conversations in the sidebar would be named "New Chat," making them impossible to distinguish.

```javascript
export const updateConversation = async (req, res) => {
    try {
        const { id, title } = req.body
        const conversation = await Conversation.findByIdAndUpdate(id, { title })
        return res.status(200).json(conversation)
    } catch (error) {
        return res.status(500).json({ message: `update conversation error ${error}` })
    }
}
```

**How it works:**
1. Frontend sends `POST /api/chat/update-conversation` with `{ id: "64abc...", title: "Explain Quantum Computing" }`.
2. `Conversation.findByIdAndUpdate(id, { title })` — Mongoose finds the document by its `_id` and updates only the `title` field. All other fields (`userId`, `createdAt`) remain untouched.
3. Returns the updated conversation document.

**Why `findByIdAndUpdate` instead of `findOneAndUpdate`?**
When you already have the document's `_id`, `findByIdAndUpdate` is the most direct and performant approach — it queries MongoDB's `_id` index directly, which is always present and always indexed.

---

### 2. `saveMessages` Controller — Persist Chat Messages

**Why was this needed?**
A conversation without messages is just an empty container. This controller is the core of the chat system — it takes a user's message (or an AI response) and permanently stores it in MongoDB, linked to the correct conversation.

```javascript
export const saveMessages = async (req, res) => {
    try {
        const { conversationId, role, content } = req.body
        const message = await Message.create({
            conversationId,
            content,
            role
        })
        return res.status(200).json(message)
    } catch (error) {
        return res.status(500).json({ message: `save messages error ${error}` })
    }
}
```

**How it works:**
1. Frontend sends `POST /api/chat/save-message` with:
   ```json
   { "conversationId": "64abc...", "role": "user", "content": "What is AI?" }
   ```
2. `Message.create(...)` inserts a new document into the `messages` collection.
3. The `role` field (`"user"` or `"assistant"`) determines who said the message — the human or the AI agent.
4. The `conversationId` links this message to its parent conversation via `ObjectId` reference.

**Why save both user AND assistant messages?**
When the AI model generates a response, it needs the full conversation history as context. By saving every message (both user and assistant), we can reconstruct the complete chat history and feed it to the AI model for each new request — this is how ChatGPT, Claude, and all modern AI chatbots maintain context.

---

### 3. `getMessages` Controller — Retrieve Chat History

**Why was this needed?**
When a user clicks on a past conversation in the sidebar, the frontend needs to load all the messages that belong to that conversation and display them chronologically in the chat window.

```javascript
export const getMessages = async (req, res) => {
    try {
        const messages = await Message.find({
            conversationId: req.params.conversationId
        }).sort({ createdAt: -1 })
        return res.status(200).json(messages)
    } catch (error) {
        return res.status(500).json({ message: `get messages error ${error}` })
    }
}
```

**How it works:**
1. Frontend sends `GET /api/chat/get-messages/64abc123...` (the `conversationId` is in the URL).
2. `req.params.conversationId` extracts the ID from the URL path.
3. `Message.find({ conversationId })` queries MongoDB for all messages that belong to this conversation.
4. `.sort({ createdAt: -1 })` orders them by time (newest first). The frontend can reverse this for display.

**Why `req.params` instead of `req.body`?**
GET requests should not have a body (many HTTP clients and proxies strip the body from GET requests). Using URL parameters (`/get-messages/:conversationId`) is the RESTful convention for fetching a specific resource by ID.

---

### 4. Chat Routes File (`backend/services/chat/routes/chat.routes.js`)

**Why was this needed?**
Controllers define *what* to do. Routes define *when* to do it — mapping HTTP methods and URL patterns to the correct controller function. Without routes, the controllers are just isolated functions with no way for the frontend to reach them.

```javascript
import express from "express"
import { createConversation, getConversation, getMessages,
         saveMessages, updateConversation } from "../controllers/chat.controller"

const router = express.Router()

router.get("create-conversation", createConversation)
router.get("get-conversation", getConversation)
router.post("update-conversation", updateConversation)
router.post("save-message", saveMessages)
router.get("get-messages/:conversationId", getMessages)

export default router
```

**Complete API endpoint table:**

| Method | Endpoint | Controller | Purpose |
|---|---|---|---|
| `GET` | `/create-conversation` | `createConversation` | Start a new conversation |
| `GET` | `/get-conversation` | `getConversation` | List all user's conversations (sidebar) |
| `POST` | `/update-conversation` | `updateConversation` | Rename a conversation title |
| `POST` | `/save-message` | `saveMessages` | Store a user or AI message |
| `GET` | `/get-messages/:conversationId` | `getMessages` | Load all messages for a conversation |

---

### 5. Gateway `protect` Middleware on `/api/chat` (`backend/gateway/index.js`)

**Why was this needed?**
In Day 11, we identified a gap: `proxyWithHeader` needs `SrcReq.user` to inject the `x-user-id` header, but `SrcReq.user` only exists after `protect` middleware runs. Without `protect` on the `/api/chat` route, the Chat service would receive no user identity.

```javascript
// Day 11 (old):
app.use("/api/chat", proxyWithHeader(process.env.CHAT_SERVICE))

// Day 12 (fixed):
app.use("/api/chat", protect, proxyWithHeader(process.env.CHAT_SERVICE))
```

Now the full chain is: `cookie → protect → redis session check → req.user set → proxyWithHeader reads req.user.userId → injects x-user-id header → Chat service receives user identity`.

### 6. Chat Service Router Mounting (`backend/services/chat/index.js`)

**Why was this needed?**
The routes file exports a router, but Express only processes routes that have been explicitly mounted on the app using `app.use()`. Without this, all 5 endpoints would be unreachable.

```javascript
import router from "./routes/chat.routes.js"
// ...
app.use("/", router)
```

---

## 🏗️ Complete Chat Service Architecture — Full Request Flow

```
╔═══════════════════════════════════════════════════════════════════════╗
║              CHAT SERVICE — COMPLETE IMPLEMENTATION MAP              ║
╚═══════════════════════════════════════════════════════════════════════╝

┌──────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (Port 5173)                              │
│                                                                      │
│  [Sidebar]                    [Chat Window]                          │
│  ┌──────────────────┐         ┌──────────────────────────────┐       │
│  │ • "New Chat" btn │─────┐   │  [User] What is AI?          │       │
│  │ • Past Chat 1    │     │   │  [Agent] AI stands for...    │       │
│  │ • Past Chat 2    │     │   │  [User] Tell me more         │       │
│  └──────────────────┘     │   │  ┌────────────────────────┐  │       │
│         │                 │   │  │  Type a message...  ▶  │  │       │
│         │ GET             │   │  └────────────────────────┘  │       │
│    /get-conversation      │   └──────────────────────────────┘       │
│         │                 │        │              │                   │
│         │     POST        │   POST /save-message  GET /get-messages  │
│         │  /create-conversation                   /:conversationId   │
└─────────┼────────┬────────┼────────┼──────────────┼──────────────────┘
          │        │        │        │              │
          ▼        ▼        ▼        ▼              ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    API GATEWAY (Port 8000)                            │
│                                                                      │
│  Route: /api/chat/* ──▶ protect ──▶ proxyWithHeader ──▶ Chat :8002  │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐    │
│  │ protect:                                                     │    │
│  │   cookies.season → redis.get("season-abc123")               │    │
│  │   → req.user = { userId:"6a53...", name, email }            │    │
│  │                                                              │    │
│  │ proxyWithHeader:                                             │    │
│  │   proxyReqOpts.headers["x-user-id"] = req.user.userId       │    │
│  │   → forwards request to http://localhost:8002                │    │
│  └──────────────────────────────────────────────────────────────┘    │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│               CHAT MICROSERVICE (Port 8002)                          │
│                                                                      │
│  ┌── Routes (chat.routes.js) ──────────────────────────────────┐     │
│  │                                                              │     │
│  │  GET  /create-conversation    → createConversation           │     │
│  │  GET  /get-conversation       → getConversation              │     │
│  │  POST /update-conversation    → updateConversation           │     │
│  │  POST /save-message           → saveMessages                 │     │
│  │  GET  /get-messages/:id       → getMessages                  │     │
│  └──────────────────────────────────────────────────────────────┘     │
│                                 │                                    │
│  ┌── Controllers (chat.controller.js) ─────────────────────────┐     │
│  │                                                              │     │
│  │  createConversation:                                         │     │
│  │    userId = req.headers["x-user-id"]                        │     │
│  │    → Conversation.create({ userId })                        │     │
│  │                                                              │     │
│  │  getConversation:                                            │     │
│  │    userId = req.headers["x-user-id"]                        │     │
│  │    → Conversation.find({ userId }).sort({ updatedAt: -1 })  │     │
│  │                                                              │     │
│  │  updateConversation:                                         │     │
│  │    { id, title } = req.body                                 │     │
│  │    → Conversation.findByIdAndUpdate(id, { title })          │     │
│  │                                                              │     │
│  │  saveMessages:                                               │     │
│  │    { conversationId, role, content } = req.body             │     │
│  │    → Message.create({ conversationId, role, content })      │     │
│  │                                                              │     │
│  │  getMessages:                                                │     │
│  │    conversationId = req.params.conversationId               │     │
│  │    → Message.find({ conversationId }).sort({ createdAt:-1 })│     │
│  └──────────────────────────────────────────────────────────────┘     │
│                                 │                                    │
│  ┌── Models ───────────────────────────────────────────────────┐     │
│  │                                                              │     │
│  │  conversation.model.js                                       │     │
│  │    { title: "New Chat", userId: String, timestamps }        │     │
│  │                                                              │     │
│  │  message.model.js                                            │     │
│  │    { conversationId: ObjectId, role: enum, content, ts }    │     │
│  └──────────────────────────────────────────────────────────────┘     │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│                        MongoDB Atlas                                 │
│                                                                      │
│   conversations:                          messages:                   │
│   ┌─────────────────────────┐             ┌─────────────────────┐    │
│   │ _id: ObjectId("64a...")│             │ _id: ObjectId       │    │
│   │ title: "Explain AI"    │◀─────ref────│ conversationId      │    │
│   │ userId: "6a53..."      │             │ role: "user"        │    │
│   │ createdAt, updatedAt   │             │ content: "What...?" │    │
│   └─────────────────────────┘             │ createdAt           │    │
│                                           └─────────────────────┘    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Errors Encountered Today & How They Were Fixed

*(No critical runtime errors today — Day 12 focused on building new controllers, routes, and completing the full CRUD for the chat service.)*

---

## 🗺️ Next Steps for Day 13

### AI Agent Integration — LangChain & LangGraph

**Why?**
Currently the Chat service can store and retrieve messages, but it has no intelligence — it cannot generate responses. The next step is integrating an AI model so that when a user sends a message, the system generates an intelligent response using LangChain/LangGraph.

**Plan:**
1. **Agent Service Scaffolding** — Create a new AI agent service or integrate LangChain directly into the Chat service.
2. **LangChain Setup** — Configure an LLM provider (OpenAI/Gemini) and create a conversational chain that maintains message history.
3. **LangGraph Workflow** — Design a multi-step agent graph where the AI can reason, use tools, and produce responses autonomously.
4. **Wire into `saveMessages`** — After saving a user message, call the AI agent, get the response, save it as an `assistant` message, and return it to the frontend.
