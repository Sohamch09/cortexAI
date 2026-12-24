# 🧠 CortexAI — Multi-Agent AI Platform

<div align="center">

**A Scalable, Microservice-Driven Multi-Agent AI Ecosystem**

[![Architecture: Microservices](https://img.shields.io/badge/Architecture-Microservices-blue.svg)](https://github.com/Sohamch09/cortexAI)
[![Stack: MERN](https://img.shields.io/badge/Stack-MERN%20%2F%20Node.js-339933.svg)](https://nodejs.org/)
[![Database: MongoDB](https://img.shields.io/badge/Database-MongoDB-47A248.svg)](https://www.mongodb.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## 🌟 Overview

**CortexAI** is a next-generation **Multi-Agent AI Platform** designed from the ground up using a clean **Microservices Architecture**. It enables autonomous AI agents to collaborate, process workflows, and interact with authenticated users through a robust, centralized gateway.

Rather than building a monolithic backend, CortexAI decouples core domain logic into lightweight, highly focused services orchestrated behind an enterprise-ready **API Gateway**.

---

## ✨ Key Features

- **🛡️ Centralized API Gateway:** Serves as the single entry point for all frontend client requests, routing traffic dynamically using `express-http-proxy`.
- **🔐 Dedicated Auth Microservice:** Manages user authentication and identity persistence in **MongoDB**, designed to integrate seamlessly with **Firebase Authentication**.
- **🤖 Multi-Agent Orchestration Ready:** Architected to support specialized autonomous AI agents (powered by LangGraph / LLM pipelines) running as independent microservices.
- **⚡ Modern ES Module Ecosystem:** Built with modern Node.js (`type: "module"`), Express 5, and Mongoose.
- **📈 Progressive & Tracked Development:** Comprehensive day-by-day architectural progress logs included in the repository.

---

## 🏗️ System Architecture

```
                       +-------------------------+
                       |    Frontend Client      |
                       |  (React / Next.js Web)  |
                       +------------+------------+
                                    |
                                    | HTTP / REST
                                    v
                       +-------------------------+
                       |       API Gateway       |
                       |      (Port: 8000)       |
                       +----+---------------+----+
                            |               |
            Proxy (/auth)   |               |   Proxy (/ai, /agent)
                            v               v
            +-------------------+       +-------------------+
            |  Auth Service     |       |  AI / Agent Svc   |
            |  (Port: 8001)     |       |  (Upcoming)       |
            +---------+---------+       +-------------------+
                      |
                      v
             +-----------------+
             |   MongoDB DB    |
             +-----------------+
```

---

## 📂 Project Structure

```
cortexAI/
├── README.md                    # Project Documentation
├── DAY_1_PROGRESS.md            # Day 1 Architectural Setup Note
├── DAY_2_PROGRESS.md            # Day 2 Auth & Gateway Integration Note
├── DAY_3_PROGRESS.md            # Day 3 Firebase Admin & MVC Layout Note
├── DAY_4_PROGRESS.md            # Day 4 React+Vite Frontend & Token Verification Note
├── DAY_5_PROGRESS.md            # Day 5 Full-Stack Auth Pipeline & Bug Resolution Note
├── DAY_6_PROGRESS.md            # Day 6 Docker Compose Redis & Session Caching Note
├── DAY_7_PROGRESS.md            # Day 7 Gateway Auth Middleware & Glassmorphic UI Note
├── DAY_8_PROGRESS.md            # Day 8 Protected Route Wiring & Session Awareness Note
├── DAY_9_PROGRESS.md            # Day 9 Redux Toolkit Global State & Reactive Login UI Note
├── DAY_10_PROGRESS.md           # Day 10 Chat Microservice Scaffolding & Conversation Model Note
├── DAY_11_PROGRESS.md           # Day 11 Chat Controllers, Message Model & Proxy Header Forwarding Note
├── DAY_12_PROGRESS.md           # Day 12 Chat Message Persistence, Route Wiring & Gateway Protect Integration Note
├── DAY_13_PROGRESS.md           # Day 13 Agent Microservice Scaffolding & Gateway /api/agent Routing Note
├── DAY_14_PROGRESS.md           # Day 14 LangChain/LangGraph Setup, Specialist Agents & StateGraph Architecture Note
├── DAY_15_PROGRESS.md           # Day 15 Multi-Provider LLM Factory, Conditional Routing & Compiled LangGraph Note
├── DAY_16_PROGRESS.md           # Day 16 Router Agent, chatAgent, Agent Controller & Route Wiring Note
├── backend/
│   ├── gateway/                 # 🌐 API Gateway Service
│   │   ├── index.js             # Gateway routes & microservice proxies
│   │   └── package.json
│   ├── services/
│   │   └── auth/                # 🔐 Authentication Microservice
│   │       ├── config/
│   │       │   ├── db.js        # MongoDB connection setup
│   │       │   └── firebase.js  # Firebase Admin SDK initialization
│   │       ├── controllers/
│   │       │   └── auth.controller.js # Auth controllers & verifyIdToken logic
│   │       ├── model/           # Mongoose schemas (user.model.js)
│   │       ├── routes/          # Express route definitions
│   │       ├── index.js         # Auth service API server
│   │       └── package.json
│   └── shared/                  # 🔗 Shared utilities & types across services
└── frontend/                    # 🖥️ Client Web Application (React 19 + Vite + Tailwind v4)
    ├── src/App.jsx              # Google OAuth login interface
    └── utils/firebase.js        # Firebase Client SDK & GoogleAuthProvider
```

---

## 🛠️ Technology Stack

| Component | Technologies |
| :--- | :--- |
| **Frontend Client** | React 19, Vite, Tailwind CSS v4, Firebase Client SDK v12 |
| **API Gateway** | Node.js, Express 5, `express-http-proxy`, `dotenv` |
| **Auth Service** | Node.js, Express 5, Mongoose (MongoDB ODM), `firebase-admin` |
| **Database** | MongoDB / MongoDB Atlas |
| **Identity** | Firebase Authentication (Frontend OAuth Popup + Backend verifyIdToken) |
| **AI Workflows** | LangGraph / LLM Orchestration *(Upcoming Services)* |

---

## 🚀 Getting Started (Local Development)

### Prerequisites
- **Node.js** (v18+ recommended)
- **MongoDB** instance (Local or MongoDB Atlas)

### 1. Clone the Repository
```bash
git clone https://github.com/Sohamch09/cortexAI.git
cd cortexAI
```

### 2. Configure Environment Variables
Create `.env` files in each service directory:

#### `backend/gateway/.env`
```env
PORT=5000
AUTH_SERVICE=http://localhost:5001
```

#### `backend/services/auth/.env`
```env
PORT=5001
MONGODB_URI=mongodb://localhost:27017/cortexAI
```

### 3. Run Microservices Concurrently

Open two terminal windows:

#### Terminal 1 — Start the API Gateway:
```bash
cd backend/gateway
npm install
npm run dev
```

#### Terminal 2 — Start the Auth Microservice:
```bash
cd backend/services/auth
npm install
npm run dev
```

### 4. Verify Services
- **Gateway Health Check:** `GET http://localhost:5000/`
- **Auth Proxy Request:** `GET http://localhost:5000/auth/` *(Proxies automatically to Auth service at port 5001)*

---

## 📅 Development Progress Log

We document our architecture decisions and milestones daily:
- [Day 1 Progress Note](./DAY_1_PROGRESS.md) — Foundational Scaffolding & Monorepo Layout
- [Day 2 Progress Note](./DAY_2_PROGRESS.md) — Auth Microservice Setup, MongoDB Integration & Gateway Reverse Proxying
- [Day 3 Progress Note](./DAY_3_PROGRESS.md) — Firebase Admin SDK Integration & MVC Auth Microservice Layout
- [Day 4 Progress Note](./DAY_4_PROGRESS.md) — Frontend React+Vite+Tailwind Setup & Firebase ID Token Verification Pipeline
- [Day 5 Progress Note](./DAY_5_PROGRESS.md) — End-to-End Full-Stack Authentication Pipeline & Bug Resolution Log
- [Day 6 Progress Note](./DAY_6_PROGRESS.md) — Docker Compose Redis Infrastructure, Shared `ioredis` Client & Distributed Session Caching Log
- [Day 7 Progress Note](./DAY_7_PROGRESS.md) — API Gateway Distributed Redis Auth Middleware & Premium Glassmorphic UI Redesign Log
- [Day 8 Progress Note](./DAY_8_PROGRESS.md) — Gateway Protected Route Wiring, getCurrentUser Controller & Frontend Session Awareness Log
- [Day 9 Progress Note](./DAY_9_PROGRESS.md) — Redux Toolkit Global Auth State, Session Persistence on Mount & Reactive Login UI Log
- [Day 10 Progress Note](./DAY_10_PROGRESS.md) — Chat Microservice Initialization, Conversation Data Model & Full Chat Architecture Diagram
- [Day 11 Progress Note](./DAY_11_PROGRESS.md) — Chat Conversation Controllers, Message Data Model & Gateway Proxy Header Identity Propagation
- [Day 12 Progress Note](./DAY_12_PROGRESS.md) — Chat Message Persistence (saveMessages, getMessages), updateConversation, Route Wiring & Full Chat Architecture Diagram
- [Day 13 Progress Note](./DAY_13_PROGRESS.md) — Agent Microservice Scaffolding (Port 8003), Gateway `/api/agent` Protected Proxy & Chat-Agent Architecture Diagram
- [Day 14 Progress Note](./DAY_14_PROGRESS.md) — LangChain & LangGraph Setup, Shared `agentState`, 6 Specialist Agent Modules & Multi-Agent `StateGraph` Topology
- [Day 15 Progress Note](./DAY_15_PROGRESS.md) — Multi-Provider LLM Factory (`Groq` & `Gemini`), Conditional Graph Edges, Terminal Edges & `workflow.compile()`
- [Day 16 Progress Note](./DAY_16_PROGRESS.md) — Router Agent Implementation, `chatAgent`, Agent Controller (`axios` + `graph.invoke`) & `/chat` Route Wiring

---

## 📄 License

This project is licensed under the MIT License.
