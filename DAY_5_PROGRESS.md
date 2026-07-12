# Day 5 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 5  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** End-to-End Full-Stack Authentication Pipeline, Debugging & Bug Resolution

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_1_PROGRESS.md
├── DAY_2_PROGRESS.md
├── DAY_3_PROGRESS.md
├── DAY_4_PROGRESS.md
├── DAY_5_PROGRESS.md            # [NEW] Today's Progress & Bug Fix Log
├── README.md
├── backend/
│   ├── gateway/                 # API Gateway Service (Port: 8000)
│   │   ├── .env                 # Corrected FRONTEND_URL=http://localhost:5173
│   │   ├── index.js             # Fixed cookieParser() execution & reverse proxying
│   │   └── package.json
│   ├── services/
│   │   └── auth/                # Authentication Microservice (Port: 8001)
│   │       ├── config/
│   │       │   ├── db.js        # MongoDB connection
│   │       │   └── firebase.js  # Exported app instance (`export const app = ...`)
│   │       ├── controllers/
│   │       │   └── auth.controller.js # Complete OAuth verification, MongoDB sync & session cookie
│   │       ├── model/
│   │       │   └── user.model.js
│   │       ├── routes/
│   │       │   └── auth.routes.js
│   │       ├── index.js
│   │       └── package.json
│   └── shared/
└── frontend/                    # Client Web Application (Port: 5173)
    ├── .env                     # Corrected VITE_SERVER_URL="http://localhost:8000"
    ├── src/
    │   └── App.jsx              # Imported api client & completed Google OAuth login flow
    └── utils/
        ├── axios.js             # Axios client instance configured with credentials
        └── firebase.js
```

---

## 🚀 What Was Accomplished Today (Day 5)

### 1. End-to-End Full-Stack Authentication Pipeline Completed
- Successfully connected the complete microservice chain from the client interface to MongoDB:
  1. **Frontend (`React + Firebase Client SDK`):** Acquires Google OAuth ID token via popup (`signInWithPopup`) and sends a `POST` request to `http://localhost:8000/auth/login`.
  2. **API Gateway (`backend/gateway`):** Validates CORS, parses cookies, and reverse-proxies incoming `/auth/login` requests to the Auth Microservice on Port `8001`.
  3. **Auth Microservice (`backend/services/auth`):**
     - Verifies the Firebase ID token using `getAuth(app).verifyIdToken(token)`.
     - Queries MongoDB to find existing user or creates a new user profile (`firebaseUid`, `name`, `email`, `avatar`).
     - Generates a secure session ID (`crypto.randomUUID()`) and sets an HTTP cookie (`res.cookie("season", ...)`).
     - Returns the persisted MongoDB user document to the React client:
       ```json
       {
         "firebaseUid": "gcH37LOD2zcAGMdQ6OtQKDlQq042",
         "name": "RSv",
         "email": "rsv513169@gmail.com",
         "avatar": "https://lh3.googleusercontent.com/...",
         "_id": "6a53cf3d583b7a04531bd0eb"
       }
       ```

---

## 🛠️ Errors Encountered Today & How They Were Fixed

During integration testing across all three running services, we encountered and resolved several critical errors:

### 1. Missing `crypto` Import in `auth.controller.js`
- **Error Encountered:** `ReferenceError: crypto is not defined` when generating session ID `crypto.randomUUID()`.
- **Root Cause:** Node.js required explicit module import for `crypto` inside ES module controllers.
- **Fix Applied:** Added `import crypto from "crypto"` at the top of `auth.controller.js`.

### 2. Cookie Option Spelling (`sameSite`)
- **Error Encountered:** Cookie configurations not adhering to strict Express options.
- **Root Cause:** Wrote `samesite: "strict"` in lowercase inside `res.cookie()`.
- **Fix Applied:** Corrected to camelCase `sameSite: "strict"`.

### 3. API Gateway Middleware Freeze (`cookieParser`)
- **Error Encountered:** Incoming requests through the Gateway hung indefinitely.
- **Root Cause:** In `gateway/index.js`, wrote `app.use(cookieParser)` without invoking the factory function.
- **Fix Applied:** Updated line to `app.use(cookieParser())` so the middleware executes correctly.

### 4. Unexported Firebase App Instance (`config/firebase.js`)
- **Error Encountered:** Server crash on startup:
  `SyntaxError: The requested module '../config/firebase.js' does not provide an export named 'app'`.
- **Root Cause:** `const app = initializeApp(...)` was defined but never exported.
- **Fix Applied:** Added the `export` keyword (`export const app = initializeApp(...)`).

### 5. Missing Axios API Client Import (`frontend/src/App.jsx`)
- **Error Encountered:** `ReferenceError: api is not defined` when clicking `continue to google`.
- **Root Cause:** Used `api.post("/auth/login", { token })` without importing the configured Axios helper.
- **Fix Applied:** Added `import api from '../utils/axios'` at the top of `App.jsx`.

### 6. SSL Protocol Error & Gateway CORS Rejection
- **Errors Encountered:**
  - `POST https://localhost:8000/auth/login net::ERR_SSL_PROTOCOL_ERROR`
  - `Access to XMLHttpRequest ... blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present`
- **Root Cause:**
  - `VITE_SERVER_URL` in `frontend/.env` was set to `https://` instead of `http://`.
  - `backend/gateway/.env` used a colon instead of equals (`FRONTEND_URL:"http://localhost:5173"`), causing CORS `origin` to evaluate to `undefined`.
  - Node.js `.env` variables don't reload automatically while a server process is running.
- **Fixes Applied:**
  - Updated `frontend/.env` to `VITE_SERVER_URL="http://localhost:8000"`.
  - Updated `backend/gateway/.env` to `FRONTEND_URL=http://localhost:5173`.
  - Restarted both the Gateway and Frontend dev terminals (`npm run dev`) to reload updated environment variables.

---

## 🗺️ Next Steps for Day 6

1. **Global Auth State Management in React:**
   - Store the authenticated user profile in React Context (`AuthContext`) or state management (Redux/Zustand) so user profile data is accessible across pages.
2. **AI Agent Microservice Scaffolding:**
   - Scaffold the dedicated AI microservice (`backend/services/ai` or `agent`) and configure reverse proxy routes (`/ai` or `/agent`) in the API Gateway.
3. **Protected Routes & Middleware:**
   - Build Gateway/Auth middleware to protect private API endpoints requiring valid authentication cookies or tokens.
