# Day 15 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 15  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Multi-Provider LLM Factory (`Groq` & `Gemini`), Routing State Channel (`agent`), Conditional Edges, Terminal Graph Edges, and `workflow.compile()`

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_15_PROGRESS.md                   # [NEW] Today's Progress Note
├── README.md                            # [UPDATED] Added Day 15 progress log
├── backend/
│   ├── gateway/                         # API Gateway (Port: 8000)
│   └── services/
│       ├── auth/                        # Auth Microservice (Port: 8001)
│       ├── chat/                        # Chat Microservice (Port: 8002)
│       └── agent/                       # Agent Microservice (Port: 8003)
│           ├── agents/                  # 6 specialist agent handlers
│           │   ├── chat.agent.js
│           │   ├── coding.agent.js
│           │   ├── imageGen.agent.js
│           │   ├── pdf.agent.js
│           │   ├── ppt.agent.js
│           │   └── search.agent.js
│           ├── config/
│           │   ├── db.js
│           │   └── llmModels.js         # [NEW] ChatGroq + ChatGoogleGenerativeAI factory
│           ├── graph/
│           │   ├── state.js             # [UPDATED] Added `agent` routing field
│           │   ├── router.js            # Router agent placeholder (Day 16 target)
│           │   └── graph.js             # [UPDATED] search node, conditional edges, END edges & compile()
│           ├── .env
│           ├── index.js
│           ├── package.json             # [UPDATED] Added @langchain/groq & @langchain/google-genai
│           └── package-lock.json
└── frontend/
```

---

## 🚀 What Was Accomplished Today (Day 15)

### 1. Installed Multi-Provider LLM SDKs (`backend/services/agent/package.json`)

Added two LangChain model provider packages:
- `@langchain/groq` (`^1.3.4`)
- `@langchain/google-genai` (`^2.3.12`)

**Why install two different LLM provider packages instead of just one?**
Different AI tasks benefit from different model strengths, latency profiles, and API rate/cost tradeoffs. Because both packages implement LangChain's standard chat-model interface, our specialist agents can swap between **Groq** and **Google Gemini** seamlessly without rewriting prompt or graph logic.

---

### 2. Created Centralized LLM Model Factory (`backend/services/agent/config/llmModels.js`)

```javascript
import { ChatGroq } from "@langchain/groq"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"

const groq = new ChatGroq({
    model: "openai/gpt-oss-120b",
})

const gemini = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-flash",
})

export const getModel = async (agent) => {
    switch (agent) {
        case "chat":
            return groq;
        case "search":
            return groq;
        case "search":
            return gemini;
        default:
            return groq;
    }
}
```

**Why centralize model initialization in `config/llmModels.js`?**
1. **Single Source of Truth:** Instead of instantiating `new ChatGroq(...)` or `new ChatGoogleGenerativeAI(...)` inside every agent file, all agents request a model through `getModel(agentName)`.
2. **Per-Agent Model Selection:** We can assign ultra-fast inference (`groq` with `openai/gpt-oss-120b`) to general/routing tasks while reserving `gemini` (`gemini-2.5-flash`) for agents that benefit from Gemini's capabilities—and change any assignment later in one place.
3. **Clean Fallback:** The `default` branch guarantees a valid model (`groq`) is always returned even if an unrecognized agent name is passed.

*(Note for Day 16 cleanup: `case "search":` currently appears twice in the `switch` statement—so the first `return groq` matches before `return gemini` is reached. Removing the duplicate `case "search": return groq;` will let `"search"` resolve to `gemini` as intended.)*

---

### 3. Extended Shared Graph State (`backend/services/agent/graph/state.js`)

```javascript
import { Annotation } from "@langchain/langgraph";

export const agentState = Annotation.Root({
    prompt: Annotation(),
    aiResponse: Annotation(),
    agent: Annotation()
})
```

**Why add `agent: Annotation()` to `agentState`?**
In LangGraph, a conditional edge routes execution based on values stored in the shared graph state. Adding the `agent` channel creates the communication bridge between the **Router Agent** and the **Graph Edges**:
- The `router` node will inspect `state.prompt` and return `{ agent: "<chosen_agent>" }`.
- `workflow.addConditionalEdges("router", ...)` reads `state.agent` to branch execution to the matching specialist node (`"chat"`, `"search"`, `"coding"`, `"pdf"`, `"ppt"`, or `"ImageGeneration"`).

---

### 4. Completed Graph Routing, Terminal Edges & Compilation (`backend/services/agent/graph/graph.js`)

Updated `graph.js` from a bare skeleton into a complete, compiled `StateGraph`:

1. **Registered the `search` node:**
   Added `workflow.addNode("search", searchAgent)` so all 6 specialist agents + `router` are registered in the workflow.

2. **Added Conditional Routing (`addConditionalEdges`):**
   ```javascript
   workflow.addConditionalEdges("router", (state) => {
       switch (state.agent) {
           case "chat":
               return "chat";
           case "search":
               return "search";
           case "coding":
               return "coding";
           case "pdf":
               return "pdf";
           case "ppt":
               return "ppt";
           case "ImageGeneration":
               return "ImageGeneration";
           default:
               return "chat";
       }
   }, {
       chat: "chat",
       search: "search",
       coding: "coding",
       pdf: "pdf",
       ppt: "ppt",
       ImageGeneration: "ImageGeneration"
   })
   ```
   **Why use `addConditionalEdges` with a `default: return "chat"` fallback?**
   - Unlike `addEdge` (which always goes to one fixed node), `addConditionalEdges` enables **dynamic runtime branching** based on the user's intent.
   - Having `default: return "chat"` acts as a safety net: if the router outputs an unexpected value or an ambiguous prompt, the graph still gracefully answers via `chatAgent` instead of crashing.

3. **Connected Outgoing & Terminal (`__end__`) Edges:**
   ```javascript
   workflow.addEdge("search", "chat")
   workflow.addEdge("chat", "__end__")
   workflow.addEdge("coding", "__end__")
   workflow.addEdge("pdf", "__end__")
   workflow.addEdge("ppt", "__end__")
   workflow.addEdge("ImageGeneration", "__end__")
   ```
   **Why wire `search` → `chat` → `__end__` and the rest → `__end__`?**
   - Specialist tasks like `coding`, `pdf`, `ppt`, and `ImageGeneration` produce a direct final output and terminate at `__end__`.
   - Connecting `search` → `chat` lets `searchAgent` gather raw search results while `chatAgent` formats them into a natural conversational response before reaching `__end__`. *(Or `search` can route directly to `__end__` later if `searchAgent` summarizes its own results.)*

4. **Compiled the Workflow (`workflow.compile()`):**
   ```javascript
   export const graph = workflow.compile()
   ```
   **Why is `workflow.compile()` essential?**
   Adding nodes and edges only defines the graph structure declaratively. Calling `workflow.compile()` validates that all referenced nodes and edges form a valid graph and returns an executable `CompiledStateGraph` (`graph.invoke(...)` / `graph.stream(...)`) ready to be called by Express controllers.

---

## 🏗️ Multi-Agent Graph & Chat Services Architecture

### 1. Compiled LangGraph Execution Flow (Day 15)

```
                                    ┌───────────┐
                                    │ __start__ │
                                    └─────┬─────┘
                                          │
                                          ▼
                                    ┌───────────┐
                                    │  router   │  ◀── Reads state.prompt
                                    │   agent   │      Sets state.agent (Day 16)
                                    └─────┬─────┘
                                          │
                        Conditional Edges (switch on state.agent)
       ┌──────────────┬──────────────┬────┴─────────┬──────────────┬──────────────┐
       ▼              ▼              ▼              ▼              ▼              ▼
 ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐ ┌─────────────────┐
 │   chat   │   │  search  │   │  coding  │   │   pdf    │   │   ppt    │ │ ImageGeneration │
 │  agent   │   │  agent   │   │  agent   │   │  agent   │   │  agent   │ │      agent      │
 └────┬─────┘   └────┬─────┘   └────┬─────┘   └────┬─────┘   └────┬─────┘ └────────┬────────┘
      │              │              │              │              │                │
      │◀─────────────┘ (chains      │              │              │                │
      │                 to chat)    │              │              │                │
      └──────────────┬──────────────┴──────────────┴──────────────┴────────────────┘
                     ▼
               ┌───────────┐
               │  __end__  │  ──▶ Returns final state (prompt, agent, aiResponse)
               └───────────┘
```

### 2. End-to-End Chat & Agent Microservices Architecture

```
╔══════════════════════════════════════════════════════════════════════════════════╗
║              CORTEXAI — CHAT & COMPILED AGENT WORKFLOW ARCHITECTURE              ║
╚══════════════════════════════════════════════════════════════════════════════════╝

[Frontend :5173]
   │  User submits message + Conversation ID (Cookie: season=...)
   ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY (Port 8000)                                │
│                                                                                  │
│  protect (Redis :6379) ──▶ Validates session cookie, populates req.user         │
│  ├── /api/chat/*  ──▶ proxyWithHeader (x-user-id) ──▶ Chat Service  (:8002)      │
│  └── /api/agent/* ──▶ proxy                       ──▶ Agent Service (:8003)      │
└───────────────────────────────┬─────────────────────────────┬────────────────────┘
                                │                             │
                                ▼                             ▼
┌─────────────────────────────────────────┐ ┌──────────────────────────────────────┐
│         CHAT SERVICE (Port 8002)        │ │       AGENT SERVICE (Port 8003)      │
│                                         │ │                                      │
│  • Stores & retrieves conversations     │ │  • config/llmModels.js:              │
│    (create / get / update-conversation) │ │    getModel() ─▶ Groq / Gemini       │
│                                         │ │                                      │
│  • Stores user & assistant messages     │ │  • graph/graph.js (Compiled):        │
│    (save-message / get-messages/:id)    │ │    graph.invoke({ prompt })          │
│                                         │ │    __start__ ─▶ router ─▶ specialist │
│                                         │ │    ─▶ __end__                        │
│                                         │ │                                      │
│  MongoDB: /chat                         │ │  MongoDB: /agent                     │
└─────────────────────────────────────────┘ └──────────────────────────────────────┘
```

**How Chat & Agent work together:**
1. **Save User Message:** Frontend sends the user's message through Gateway (`:8000`) → Chat Service (`:8002`) to persist `{ conversationId, role: "user", content }`.
2. **Invoke Compiled Graph:** The prompt enters Agent Service (`:8003`) via `/api/agent` and runs `graph.invoke({ prompt })`.
3. **Model Selection & Execution:** `router` picks the target `agent`, and the selected specialist calls `getModel(agent)` (`Groq` or `Gemini`) to produce `state.aiResponse`.
4. **Save AI Response:** The returned `aiResponse` is saved to Chat Service (`:8002`) as `{ conversationId, role: "assistant", content }` so full conversation history persists across reloads.

---

## 🛠️ Observations / Notes for Cleanup

*(Code files left untouched today per documentation-only rule; noted for Day 16 implementation:)*
1. **`config/llmModels.js` duplicate `case "search"`:** Lines 22–25 have two `case "search":` blocks (`groq` then `gemini`); the first matches first, so removing the duplicate will allow `search` to use `gemini`.
2. **`graph/graph.js` import casing:** `../agents/imagegen.agent.js` vs `agents/imageGen.agent.js` on disk should match casing for Linux/Docker deployments.

---

## 🗺️ Next Steps for Day 16

### Implementing the Router Agent (`graph/router.js`)

**Why?**
With the LLM factory (`llmModels.js`) and compiled workflow (`graph.js`) in place, `router.js` is the brain that brings the graph to life—deciding automatically whether a prompt needs general chat, web search, coding help, PDF analysis, PPT generation, or image creation.

**Plan:**
1. **Implement `router(state)` in `backend/services/agent/graph/router.js`:**
   - Fetch an LLM via `getModel("router")` (or default Groq model) in `config/llmModels.js`.
   - Prompt/instruct the model (using structured output or strict classification) to analyze `state.prompt` and return `{ agent: "<one_of_6_agents>" }`.
2. **Clean up `llmModels.js`** duplicate `case "search":` and ensure `.env` has `GROQ_API_KEY` / `GOOGLE_API_KEY`.
3. **Test `graph.invoke({ prompt: "..." })`** with sample prompts across all 6 categories to verify conditional routing works end-to-end.
