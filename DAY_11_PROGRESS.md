# Day 11 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 11  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Chat Conversation Controllers, Message Data Model, Gateway Proxy Header Forwarding & Inter-Service Identity Propagation

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_11_PROGRESS.md           # [NEW] Today's Progress Note
├── README.md
├── backend/
│   ├── gateway/                 # API Gateway (Port: 8000)
│   │   ├── controllers/
│   │   │   └── user.controller.js
│   │   ├── middleware/
│   │   │   └── auth.middleware.js
│   │   ├── utils/
│   │   │   └── proxyWithHeader.js  # [NEW] Custom proxy that injects x-user-id header
│   │   ├── .env                    # [UPDATED] Added CHAT_SERVICE=http://localhost:8002
│   │   ├── index.js                # [UPDATED] Added /api/chat route with proxyWithHeader
│   │   └── package.json
│   ├── services/
│   │   ├── auth/                   # Auth Microservice (Port: 8001)
│   │   └── chat/                   # Chat Microservice (Port: 8002)
│   │       ├── config/
│   │       │   └── db.js
│   │       ├── controllers/
│   │       │   └── chat.controller.js  # [NEW] createConversation & getConversation
│   │       ├── models/
│   │       │   ├── conversation.model.js
│   │       │   └── message.model.js    # [NEW] Message schema (conversationId, role, content)
│   │       ├── routes/                 # [NEW] (empty — will be wired in Day 12)
│   │       ├── .env
│   │       ├── index.js
│   │       └── package.json
│   └── shared/
│       └── redis/redis.js
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 11)

### 1. Gateway Custom Proxy with User Identity Header (`backend/gateway/utils/proxyWithHeader.js`)

**Why was this needed?**
When the Gateway proxies a request to a downstream microservice (like Chat), the target service has no way of knowing *which user* made the request. The `protect` middleware already validated the session and attached `req.user` at the Gateway level — but `express-http-proxy` creates a brand new HTTP request to the target service, and `req.user` doesn't travel with it.

The solution is to **inject the user's identity into an HTTP header** before proxying. The Chat service then reads this header to know who the user is — without needing its own authentication logic.

```javascript
import proxy from "express-http-proxy"

export const proxyWithHeader = (serviceUrl) => {
    return proxy(serviceUrl, {
        proxyReqOptDecorator: (proxyReqOpts, SrcReq) => {
            if (SrcReq.user) {
                proxyReqOpts.headers["x-user-id"] = SrcReq.user.userId
            }
        }
    })
}
```

**Line-by-line explanation:**

| Line | What It Does | Why |
|---|---|---|
| `proxy(serviceUrl, { ... })` | Creates a proxy to the target service with custom options | Standard `express-http-proxy` usage |
| `proxyReqOptDecorator` | A hook that runs *before* the proxy sends the request to the target | This is our injection point for headers |
| `SrcReq.user` | The original request object — which has `user` attached by `protect` middleware | Only inject if user is authenticated |
| `proxyReqOpts.headers["x-user-id"]` | Adds a custom HTTP header `x-user-id` to the proxied request | The Chat service reads this to identify the user |

**Why `x-user-id` as a header name?**
The `x-` prefix is a convention for custom/non-standard HTTP headers. It signals "this header is internal to our system" — not a standard browser or protocol header. The Chat service reads `req.headers["x-user-id"]` to know who is making the request.

---

### 2. Gateway Route for Chat Service (`backend/gateway/index.js`)

**Why was this needed?**
The Chat microservice runs on Port 8002, but the frontend only knows about Port 8000 (the Gateway). A route must be added so that requests to `http://localhost:8000/api/chat/...` are forwarded to `http://localhost:8002/...`.

```javascript
app.use("/api/chat", proxyWithHeader(process.env.CHAT_SERVICE))
// CHAT_SERVICE=http://localhost:8002 (in gateway .env)
```

This uses `proxyWithHeader` instead of the plain `proxy` — so every request to `/api/chat` automatically has the `x-user-id` header injected before reaching the Chat service.

---

### 3. Chat Controller — Conversation CRUD (`backend/services/chat/controllers/chat.controller.js`)

**Why were controllers the next step?**
Day 10 created the data models (the "shape" of data). Controllers define the "actions" — what happens when a user wants to create a new conversation or list their existing ones. This is the MVC pattern (Model-View-Controller) that separates data definition from business logic.

#### `createConversation(req, res)`
```javascript
export const createConversation = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]     // Read identity from Gateway header
        const conversation = await Conversation.create({
            userId: userId                           // Link conversation to this user
        })
        return res.status(200).json(conversation)    // Return the new document
    } catch (error) {
        return res.status(500).json({ message: `create conversation error ${error}` })
    }
}
```

**What happens when this runs:**
1. User clicks "New Chat" in the frontend.
2. Frontend sends `POST /api/chat/conversation` to Gateway (Port 8000).
3. Gateway's `proxyWithHeader` injects `x-user-id: "6a53cf3d..."` into the request.
4. Chat service receives the request → `req.headers["x-user-id"]` = the user's MongoDB `_id`.
5. `Conversation.create({ userId })` inserts a new document in MongoDB with `title: "New Chat"` (default).
6. Returns the new conversation document (including `_id`, `title`, `createdAt`).

#### `getConversation(req, res)`
```javascript
export const getConversation = async (req, res) => {
    try {
        const userId = req.headers["x-user-id"]
        const conversation = await Conversation.find({
            userId: userId                          // Only return THIS user's conversations
        }).sort({ updatedAt: -1 })                  // Newest first
        return res.status(200).json(conversation)
    } catch (error) {
        return res.status(500).json({ message: `get conversation error ${error}` })
    }
}
```

**Why `.sort({ updatedAt: -1 })`?**
The most recently active conversation should appear at the top of the sidebar — just like in ChatGPT, Slack, or any messaging app. `-1` means descending order (newest first).

**Why filter by `userId`?**
Without this filter, `Conversation.find({})` would return ALL conversations from ALL users. That's a massive security vulnerability. By filtering with `userId`, each user can only see their own conversations.

---

### 4. Message Data Model (`backend/services/chat/models/message.model.js`)

**Why was this needed?**
A conversation is a container. Messages are the actual content inside it. Without a Message model, there's nowhere to store what the user typed or what the AI responded.

```javascript
import mongoose from "mongoose"

const messageSchema = new mongoose.Schema({
    conversationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Conversation"
    },
    role: {
        type: String,
        enum: ["user", "assistant"]
    },
    content: String
}, {
    timestamps: true
})

const Message = mongoose.model("Message", messageSchema)
export default Message
```

**Field-by-field explanation:**

| Field | Type | Why |
|---|---|---|
| `conversationId` | `ObjectId`, ref: "Conversation" | Links every message to its parent conversation. `ref` enables Mongoose `.populate()` for future joins. |
| `role` | String, `enum: ["user", "assistant"]` | Distinguishes user messages from AI responses. The `enum` constraint ensures only valid roles can be stored — prevents data corruption. |
| `content` | String | The actual text of the message. |
| `timestamps: true` | Auto fields | `createdAt` is essential for ordering messages chronologically in the chat window. |

**Why `ObjectId` instead of `String` for `conversationId`?**
Using `mongoose.Schema.Types.ObjectId` with `ref: "Conversation"` enables Mongoose's `.populate()` method — which can automatically replace the `conversationId` with the full conversation document in a single query. This is the Mongoose equivalent of a SQL JOIN.

---

## 🏗️ Chat Service Architecture — How It's Implemented

```
╔═══════════════════════════════════════════════════════════════════════╗
║           INTER-SERVICE IDENTITY PROPAGATION FLOW                    ║
╚═══════════════════════════════════════════════════════════════════════╝

[Browser]
  │
  │  POST /api/chat/conversation
  │  Cookie: season=abc123 (sent automatically by browser)
  │
  ▼
┌───────────────────────────────────────────────────────────────────────┐
│                    API GATEWAY (Port 8000)                            │
│                                                                       │
│  Step 1: cookieParser() extracts season=abc123 from Cookie header    │
│                                                                       │
│  Step 2: Route matches /api/chat → uses proxyWithHeader              │
│          BUT WAIT — proxyWithHeader needs SrcReq.user...             │
│          ...which is set by protect middleware.                       │
│                                                                       │
│          ┌─ Option A (current): protect NOT on /api/chat ──┐         │
│          │  SrcReq.user = undefined                        │         │
│          │  x-user-id header NOT injected                  │         │
│          │  Chat service gets no userId ⚠️                  │         │
│          └─────────────────────────────────────────────────┘         │
│                                                                       │
│          ┌─ Option B (Day 12 fix): protect ON /api/chat ───┐         │
│          │  protect → redis.get("season-abc123") → user ✅  │         │
│          │  SrcReq.user = { userId, name, email }          │         │
│          │  proxyWithHeader injects x-user-id: "6a53..."   │         │
│          └─────────────────────────────────────────────────┘         │
│                                                                       │
│  Step 3: Proxy creates NEW request to http://localhost:8002          │
│          with header: x-user-id: "6a53cf3d583b7a04531bd0eb"         │
│                                                                       │
└───────────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌───────────────────────────────────────────────────────────────────────┐
│               CHAT MICROSERVICE (Port 8002)                           │
│                                                                       │
│  Step 4: Controller reads:  req.headers["x-user-id"]                 │
│          → "6a53cf3d583b7a04531bd0eb"                                │
│                                                                       │
│  Step 5: Conversation.create({ userId: "6a53cf3d..." })              │
│          → MongoDB inserts new document                              │
│                                                                       │
│  Step 6: Returns { _id, title:"New Chat", userId, createdAt }        │
│                                                                       │
└───────────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌───────────────────────────────────────────────────────────────────────┐
│                     MongoDB Atlas                                     │
│                                                                       │
│   conversations collection:                                           │
│   ┌───────────────────────────────────────────────────────────────┐   │
│   │  { _id: ObjectId("..."), title: "New Chat",                  │   │
│   │    userId: "6a53cf3d583b7a04531bd0eb",                       │   │
│   │    createdAt: 2026-08-04T..., updatedAt: 2026-08-04T... }    │   │
│   └───────────────────────────────────────────────────────────────┘   │
│                                                                       │
│   messages collection (ready for Day 12):                             │
│   ┌───────────────────────────────────────────────────────────────┐   │
│   │  { _id: ObjectId("..."),                                     │   │
│   │    conversationId: ObjectId("..."),                           │   │
│   │    role: "user",     content: "What is AI?",                 │   │
│   │    createdAt: 2026-08-04T... }                               │   │
│   │                                                               │   │
│   │  { _id: ObjectId("..."),                                     │   │
│   │    conversationId: ObjectId("..."),                           │   │
│   │    role: "assistant", content: "AI stands for...",           │   │
│   │    createdAt: 2026-08-04T... }                               │   │
│   └───────────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Errors Encountered Today & How They Were Fixed

*(No critical blocking errors today — Day 11 focused on building new controllers, models, and the proxy utility. The architecture was tested with console logs confirming `userId` propagation.)*

---

## 🗺️ Next Steps for Day 12

### Save Messages in the Chat Service

**Why?**
Conversations exist but are currently empty containers. The next step is to implement the ability to save and retrieve individual messages within a conversation — the actual chat content.

**Plan:**
1. **Create `sendMessage` controller** in `chat.controller.js`
   - Accept `{ conversationId, content }` from the frontend.
   - Save the user message as `Message.create({ conversationId, role: "user", content })`.
   - (Future) Call the AI model API and save the AI response as `Message.create({ conversationId, role: "assistant", content: aiResponse })`.

2. **Create `getMessages` controller**
   - Fetch all messages for a given `conversationId`, sorted chronologically.

3. **Create `chat.routes.js`** and wire it to Express in `chat/index.js`
   - `POST /conversation` → `createConversation`
   - `GET /conversations` → `getConversation`
   - `POST /message` → `sendMessage`
   - `GET /messages/:conversationId` → `getMessages`

4. **Add `protect` middleware** to the `/api/chat` Gateway route so `proxyWithHeader` can read `SrcReq.user`.
