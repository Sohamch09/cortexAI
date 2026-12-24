# Day 16 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 16  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Router Agent Implementation, `chatAgent` LLM Integration, `agent.controller.js` (Inter-Service `axios` + `graph.invoke`), Agent Route Wiring (`/chat`), and End-to-End Chat–Agent Architecture

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_16_PROGRESS.md                   # [NEW] Today's Progress Note
├── README.md                            # [UPDATED] Added Day 16 progress log
├── backend/
│   ├── gateway/                         # API Gateway (Port: 8000)
│   └── services/
│       ├── auth/                        # Auth Microservice (Port: 8001)
│       ├── chat/                        # Chat Microservice (Port: 8002)
│       └── agent/                       # Agent Microservice (Port: 8003)
│           ├── agents/
│           │   ├── chat.agent.js        # [UPDATED] Implemented LLM invocation & aiResponse return
│           │   ├── coding.agent.js
│           │   ├── imageGen.agent.js
│           │   ├── pdf.agent.js
│           │   ├── ppt.agent.js
│           │   └── search.agent.js
│           ├── config/
│           │   ├── db.js
│           │   └── llmModels.js
│           ├── controller/              # [NEW]
│           │   └── agent.controller.js  # [NEW] Saves user msg via axios & invokes LangGraph
│           ├── graph/
│           │   ├── state.js
│           │   ├── router.js            # [UPDATED] Implemented LLM prompt + single-word routing
│           │   └── graph.js
│           ├── routes/                  # [NEW]
│           │   └── agent.route.js       # [NEW] POST /chat route
│           ├── .env                     # [UPDATED] Added GROQ_API_KEY, GOOGLE_API_KEY, CHAT_SERVICE
│           ├── index.js                 # [UPDATED] Mounted agent router at "/"
│           ├── package.json             # [UPDATED] Installed axios (^1.23.0)
│           └── package-lock.json
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 16)

### 1. Implemented the Router Agent (`backend/services/agent/graph/router.js`)

Replaced the empty placeholder with an LLM-based intent classifier that evaluates `state.prompt` and selects the right specialist agent:

- **Model Selection:** Calls `await getModel("router")` from `config/llmModels.js`.
- **Structured Routing Rules:** Lists all 6 available agents (`chat`, `search`, `coding`, `pdf`, `ppt`, `ImageGeneration`) with explicit domain rules for each (e.g., real-time info → `search`, code/debugging → `coding`, slide decks → `ppt`, etc.).
- **Single-Word Output Constraint:** Instructs the LLM to return **only one word** matching one of the available agent names without punctuation or explanation.
- **State Update:** Trims and normalizes the LLM response and returns `{ ...state, agent: ... }` so LangGraph's `addConditionalEdges` can branch automatically.

**Why implement routing with an LLM prompt instead of keyword `if/else` rules?**
Users phrase requests in countless ways ("make a deck about AI" vs "create slides for my pitch" vs "outline a PowerPoint"). Hardcoded keyword matching is brittle and misses intent. Using an LLM router with clear rules generalizes across natural phrasing while keeping output strictly constrained to a single agent token.

---

### 2. Implemented the Chat Specialist Agent (`backend/services/agent/agents/chat.agent.js`)

```javascript
export const chatAgent = async (state) => {
    const llm = getModel("chat")
    const prompt = "You are CortexAI, an intelligent AI Asssitant"
    const response = await llm.invoke([
        { role: "system", content: "prompt" },
        { role: "human", content: state.prompt }
    ])
    return {
        ...state,
        aiResponse: response.content
    }
}
```

**Why implement `chatAgent` first among the 6 specialists?**
`chatAgent` serves two critical roles in `graph.js`:
1. It handles all general conversational queries (`"chat"` route + `default` fallback).
2. It acts as the final synthesis step for `"search"` (`search` → `chat` → `__end__`).

Getting `chatAgent` producing `aiResponse` makes the primary graph path (`__start__` → `router` → `chat` → `__end__`) functional end-to-end.

---

### 3. Created the Agent Controller (`backend/services/agent/controller/agent.controller.js`)

Installed `axios` (`^1.23.0`) and added `CHAT_SERVICE="http://localhost:8002"` (alongside `GROQ_API_KEY` and `GOOGLE_API_KEY`) in `backend/services/agent/.env`.

```javascript
export const agent = async (req, res) => {
    try {
        const { prompt, conversationId } = req.body
        await axios.post(`${process.env.CHAT_SERVICE}/save-message`, {
            conversationId, role: "user", content: prompt
        })
        const result = await graph.invoke({
            prompt, conversationId
        })
        const response = result.aiResponse
        return res.status(200).json(response)
    } catch (error) {
        return res.status(500).json({ message: `agent error ${error}` })
    }
}
```

**Why does `agent.controller.js` call the Chat Service via `axios` instead of writing directly to MongoDB?**
Because CortexAI follows **microservice database isolation**:
- The **Chat Service (`:8002`)** owns the `conversations` and `messages` collections in `/chat`.
- The **Agent Service (`:8003`)** owns AI orchestration in `/agent`.

Instead of coupling Agent directly to Chat's database models, Agent communicates over HTTP (`axios.post(${process.env.CHAT_SERVICE}/save-message, ...)`)—keeping service boundaries clean so each service can evolve or scale independently.

**Why invoke `graph.invoke({ prompt, conversationId })` inside the controller?**
The Express controller acts purely as the HTTP adapter: it validates/extracts inputs (`prompt`, `conversationId`), saves the user's message, delegates AI reasoning to the compiled LangGraph workflow (`graph.invoke(...)`), and returns `result.aiResponse` to the client.

---

### 4. Created & Mounted Agent Routes (`backend/services/agent/routes/agent.route.js` & `index.js`)

- **`routes/agent.route.js`:** Defined `router.post("/chat", agent)`.
- **`index.js`:** Imported and mounted `app.use("/", router)`.

**Why expose `/chat` under the Agent service?**
Through the API Gateway (`app.use("/api/agent", protect, proxy(process.env.AGENT_SERVICE))`), a frontend request to `POST http://localhost:8000/api/agent/chat` is authenticated via Redis (`protect`) and forwarded cleanly to `POST http://localhost:8003/chat`.

---

## 🏗️ Chat & Agent Services Architecture — How It's Implemented & Works

### 1. End-to-End Chat & Agent Microservices Diagram

```
╔══════════════════════════════════════════════════════════════════════════════════╗
║            CORTEXAI — CHAT & AGENT SERVICES COMPLETE ARCHITECTURE                ║
╚══════════════════════════════════════════════════════════════════════════════════╝

[Frontend Client :5173]  (Upcoming Day 17 UI)
   │
   │  POST /api/agent/chat  { prompt, conversationId }
   │  Cookie: season=...
   ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY (Port 8000)                                │
│                                                                                  │
│  1. protect middleware ──▶ Redis (:6379) verifies session & attaches req.user    │
│  2. /api/chat/*   ──▶ proxyWithHeader (x-user-id) ──▶ Chat Service  (:8002)      │
│  3. /api/agent/*  ──▶ proxy                       ──▶ Agent Service (:8003)      │
└───────────────────────────────┬─────────────────────────────┬────────────────────┘
                                │                             │
                                │                             ▼
                                │          ┌───────────────────────────────────────┐
                                │          │       AGENT SERVICE (Port 8003)       │
                                │          │                                       │
                                │          │  index.js ─▶ routes/agent.route.js    │
                                │          │             (POST /chat)              │
                                │          │                  │                    │
                                │          │                  ▼                    │
                                │          │     controller/agent.controller.js    │
                                │          │       1) axios.post ──────────────────┼──┐
                                │          │       2) graph.invoke({ prompt })     │  │
                                │          │                  │                    │  │
                                │          │                  ▼                    │  │
                                │          │     LangGraph (graph/graph.js):       │  │
                                │          │       __start__ ─▶ router.js          │  │
                                │          │                    │                  │  │
                                │          │       ┌────┬───────┼───┬────┬──────┐  │  │
                                │          │       ▼    ▼       ▼   ▼    ▼      ▼  │  │
                                │          │     chat search coding pdf ppt imgGen │  │
                                │          │       │    │                          │  │
                                │          │       │◀───┘                          │  │
                                │          │       ▼                               │  │
                                │          │     __end__ ─▶ returns aiResponse     │  │
                                │          └───────────────────────────────────────┘  │
                                │                                                     │
                                ▼                                                     │
┌──────────────────────────────────────────────────────────────────────────────────┐  │
│                          CHAT SERVICE (Port 8002)                                │◀─┘
│                                                                                  │
│  Endpoints (chat.routes.js):                                                     │
│  • /create-conversation   • /get-conversation   • /update-conversation           │
│  • /save-message  ◀── Called via axios from agent.controller.js                  │
│  • /get-messages/:conversationId                                                 │
│                                                                                  │
│  MongoDB (/chat):  conversations  &  messages (linked by conversationId)         │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 2. Step-by-Step Request Lifecycle (`POST /api/agent/chat`)

1. **Client Request & Auth:** Frontend sends `{ prompt, conversationId }` to `POST /api/agent/chat`. Gateway's `protect` middleware validates the Redis `season` cookie.
2. **Route & Controller:** Gateway proxies `/chat` to Agent Service (`:8003`), hitting `agent.route.js` → `agent.controller.js`.
3. **User Message Persistence:** Controller sends `axios.post("http://localhost:8002/save-message", ...)` so the user prompt is stored in Chat Service's MongoDB (`/chat`).
4. **Graph Invocation:** Controller runs `await graph.invoke({ prompt, conversationId })`.
5. **Intent Classification:** `router.js` invokes `getModel("router")` and outputs the target agent name into `state.agent`.
6. **Specialist Execution & Reply:** LangGraph branches to the selected agent (e.g., `chat.agent.js`), generates `aiResponse`, terminates at `__end__`, and the controller returns `result.aiResponse` as JSON.

---

## 🛠️ Observations / Cleanup Items Noted for Next Session

*(Code files left untouched per documentation-only rule; noted here so they are caught before end-to-end testing:)*

1. **`agents/chat.agent.js`:**
   - Line 1 imports `"../config/llmModels"` without `.js` (needed under `"type": "module"`).
   - Line 4 calls `getModel("chat")` without `await` (`getModel` is `async`, so without `await` it returns a Promise instead of the LLM instance).
   - Line 9 passes literal `"prompt"` instead of the variable `prompt` as the system message `content`.
2. **`graph/router.js`:**
   - `.toLowerCase()` turns `"ImageGeneration"` into `"imagegeneration"`, which won't match `case "ImageGeneration":` in `graph.js` (it will fall back to `"chat"`). Re-enabling the `VALID_AGENTS` lookup map preserves exact casing.
3. **`controller/agent.controller.js`:**
   - Line 1 imports `conversation` from `../../chat/models/conversation.model.js`, which is unused and crosses service boundaries.
   - `result.aiResponse` can also be saved to `/save-message` with `role: "assistant"` (and `conversationId: Annotation()` declared in `state.js` if specialist nodes need it).
4. **`config/llmModels.js`:**
   - Duplicate `case "search":` (`groq` before `gemini`) can be cleaned up so `search` uses `gemini`.

---

## 🗺️ Next Steps for Day 17

### Designing & Building the Frontend Chat Interface

**Why?**
With Auth, Chat persistence, and the Multi-Agent LangGraph pipeline scaffolded and wired on the backend, the next step is building the **Frontend UI** so users can actually interact with CortexAI in the browser.

**Plan:**
1. **Chat Layout & Sidebar:** Design the main chat workspace in `frontend/` (conversation history sidebar, "New Chat" button, active chat header).
2. **Message Thread & Composer:** Build the scrollable chat message list (distinguishing `user` vs `assistant` bubbles, loading/thinking states) and prompt input box.
3. **Wire Frontend ↔ Gateway APIs:** Connect UI actions to `/api/chat/*` (create/list/load conversations) and `/api/agent/chat` (send prompts & render AI replies), alongside resolving the small backend cleanup items above for live testing.
