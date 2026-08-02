# CortexAI — Deep Dive Documentation (Day 2)

> **Continuation of:** `DEEP_DIVE(DAY 1).md`
> **Covers:** Days 3 & 4 — Firebase Admin SDK integration, MVC architecture, frontend scaffolding with React + Vite + Tailwind v4, Firebase Client SDK, Google OAuth flow, and the start of the full-stack token verification pipeline.
> **Purpose:** A detailed technical deep-dive into every implementation decision, every "why", every line that matters — from Day 3 through Day 4. Living reference for revision and interviews.

---

## 🗺️ Where We Left Off (End of Day 2)

By the end of Day 2 (covered in `DEEP_DIVE(DAY 1).md`), the project state was:

```
cortexAI/
├── backend/
│   ├── gateway/
│   │   ├── index.js        ← Express server + /api/auth reverse proxy
│   │   ├── .env            ← PORT=8000, FRONTEND_URL, AUTH_SERVICE
│   │   └── package.json
│   ├── services/
│   │   └── auth/
│   │       ├── config/
│   │       │   └── db.js   ← MongoDB connection (mongoose.connect)
│   │       ├── model/
│   │       │   └── user.model.js  ← User schema (firebaseUid, name, email, avatar)
│   │       ├── index.js    ← Auth Express server (Port 8001)
│   │       └── package.json
│   └── shared/             ← Empty placeholder (Redis to come later)
└── frontend/               ← Does not exist yet
```

**What was working:**
- The API Gateway (Port 8000) received requests and reverse-proxied `/api/auth/*` to the Auth service (Port 8001).
- The Auth service connected to MongoDB Atlas on startup.
- The `User` Mongoose model was defined with `firebaseUid`, `name`, `email`, `avatar`, `timestamps`.

**What was missing:**
- No Firebase token verification (no way to validate who the user is).
- No controller logic (no actual login handler).
- No routes (no URL-to-controller mapping).
- No frontend whatsoever (no UI, no OAuth flow).
- No session management.

Days 3 and 4 fill the next two critical gaps: **backend Firebase integration** and **frontend scaffolding**.

---

## 📅 DAY 3 — Firebase Admin SDK + MVC Architecture Expansion

### Goal
Install and configure the Firebase Admin SDK so the backend can securely verify Google OAuth tokens. Establish the clean MVC folder structure for the Auth service before writing any business logic.

---

### 3.1 Understanding the Two Firebase SDKs

Before writing a line of code, the most important concept to understand is that Firebase has **two completely separate SDKs** that serve opposite roles:

```
┌─────────────────────────────────────────────────────────┐
│                     FIREBASE AUTH SYSTEM                │
│                                                         │
│  ┌──────────────────────┐    ┌───────────────────────┐  │
│  │   Client SDK         │    │   Admin SDK           │  │
│  │   (browser / app)    │    │   (server / backend)  │  │
│  │                      │    │                       │  │
│  │  firebase/app        │    │  firebase-admin        │  │
│  │  firebase/auth       │    │                       │  │
│  │                      │    │  Purpose:             │  │
│  │  Purpose:            │    │  • Verify ID tokens   │  │
│  │  • Show Google popup │    │  • Confirm token is   │  │
│  │  • Get ID token      │    │    genuine (not fake) │  │
│  │  • Send token to     │    │  • Needs a Service    │  │
│  │    backend           │    │    Account Key        │  │
│  └──────────────────────┘    └───────────────────────┘  │
│           │                            ▲                │
│           │      ID Token (JWT)        │                │
│           └───────────────────────────┘                │
│                                                         │
│  Flow: Client gets token → sends to backend → Admin     │
│        SDK verifies it is authentic → user confirmed    │
└─────────────────────────────────────────────────────────┘
```

On Day 3, the **Admin SDK** was the focus — this runs exclusively on the server and never touches the browser.

---

### 3.2 The Service Account Key

**File:** `backend/services/auth/serviceAccountKey.json`

Before the Admin SDK can be initialized, Firebase requires a **Service Account Key** — a JSON file downloaded directly from the Firebase project console (Project Settings → Service Accounts → Generate new private key).

This file contains:
- `project_id` — which Firebase project this key belongs to.
- `private_key` — a cryptographic RSA private key used to sign requests.
- `client_email` — the service account email that identifies the server to Google.

**Why is this needed?**
Google's token verification works on the principle: *"Only a server that Firebase trusts can verify tokens."* By presenting the private key, the backend proves its identity to Google's servers before being allowed to verify any user token. This is the same principle as SSH keys — you prove who you are before getting access.

**Why must it be in `.gitignore`?**
This key is equivalent to an admin password for your entire Firebase project. Anyone who has it can:
- Create and delete users.
- Read all authentication records.
- Impersonate any user.

It must **never** be committed to Git. The `.gitignore` entry `serviceAccountKey.json` (or `*.json` inside `auth/`) ensures it stays local.

---

### 3.3 Firebase Admin SDK Configuration

**File:** `backend/services/auth/config/firebase.js`

```javascript
import admin from "firebase-admin"
import { cert, initializeApp } from "firebase-admin"
import serviceAccount from "../serviceAccountKey.json" with { type: "json" }

export const app = initializeApp({
    credential: cert(serviceAccount)
})
```

**Line-by-line explanation:**

**`import admin from "firebase-admin"`**
Imports the entire `firebase-admin` package. While `admin` itself is not directly used in the final code (the named imports are used instead), this line ensures the package is loaded into Node.js's module system.

**`import { cert, initializeApp } from "firebase-admin"`**
Named imports from the same package:
- `cert()` — a function that reads the service account JSON and creates a **credential object** from it.
- `initializeApp()` — initializes the Firebase Admin App instance, similar to how you'd "connect" to a service. Returns a `FirebaseApp` object.

**`import serviceAccount from "../serviceAccountKey.json" with { type: "json" }`**

This line has a critical detail: `with { type: "json" }`.

In Node.js ES Modules (ESM), importing a `.json` file requires an explicit **import assertion** telling Node.js how to interpret the file. Without `with { type: "json" }`, Node.js throws:
```
TypeError: Unknown file extension ".json"
```
because ESM doesn't assume JSON files should be parsed as JSON — you must declare it explicitly. CommonJS (`require()`) handled this automatically, but ESM does not.

**`export const app = initializeApp({ credential: cert(serviceAccount) })`**

- `cert(serviceAccount)` converts the JSON object (with `private_key`, `client_email`, etc.) into a Firebase `Credential` object.
- `initializeApp({ credential: ... })` creates and registers the Firebase Admin App.
- `export const app` — the result is exported so other files can import and use it.

**Why `export const app` and not just `initializeApp()` without exporting?**
The `app` instance is needed by `getAuth(app)` in the controller. `getAuth()` requires a reference to which Firebase App to use (in case you ever have multiple). If `app` is not exported, the controller crashes:
```
SyntaxError: The requested module '../config/firebase.js' does not provide an export named 'app'
```
This was actually encountered and fixed — see Day 5 bug log in the next document.

---

### 3.4 Auth Service Package — New Dependency

**File:** `backend/services/auth/package.json`

```json
{
  "name": "auth",
  "type": "module",
  "scripts": {
    "dev": "nodemon index.js"
  },
  "dependencies": {
    "dotenv": "^17.4.2",
    "express": "^5.2.1",
    "firebase-admin": "^14.1.0",
    "mongoose": "^9.7.4",
    "nodemon": "^3.1.14"
  }
}
```

**Why `firebase-admin` version `^14.x`?**
The `^` prefix means "compatible with 14.x but allow minor/patch updates". The Admin SDK at v14 supports the modular import pattern (`import { getAuth } from "firebase-admin/auth"`) which is the modern tree-shakeable API. Older versions used a namespace pattern (`admin.auth()`) that's heavier and less explicit.

---

### 3.5 Auth Controller Scaffold

**File:** `backend/services/auth/controllers/auth.controller.js` (Day 3 state)

On Day 3, the controller was scaffolded with the structure and import plan, but not yet fully implemented:

```javascript
import { getAuth } from "firebase-admin/auth"
import { app } from "../config/firebase.js"
import User from "../model/user.model.js"

export const login = async (req, res) => {
    try {
        const { token } = req.body
        const decoded = await getAuth(app).verifyIdToken(token)
        // MongoDB sync + session logic → Day 5
    } catch (error) {
        return res.status(500).json({ message: `login error ${error}` })
    }
}
```

**Why `import { getAuth } from "firebase-admin/auth"`?**

The Firebase Admin SDK uses a **subpath export** pattern. Instead of importing everything from `firebase-admin`, you import specific modules:
- `firebase-admin/auth` — authentication functions.
- `firebase-admin/firestore` — Firestore functions.
- `firebase-admin/storage` — Cloud Storage functions.

This is called **tree-shaking** — only the code you actually use gets bundled. `getAuth` specifically returns the Auth service instance for the given Firebase app.

**What does `getAuth(app).verifyIdToken(token)` do?**
1. Receives a JWT string (the ID token from the browser).
2. Calls Google's public key API to retrieve current signing keys.
3. Cryptographically verifies the JWT signature using those keys — confirms Google issued this token.
4. Checks the token's expiry time (`exp` claim in the JWT payload).
5. Returns the decoded payload: `{ uid, name, email, picture, iat, exp, ... }` — or throws if invalid.

This is the **single most important security check** in the entire application. Nothing reaches MongoDB unless Firebase has confirmed the token is real.

**Why `async/await` in the controller?**
`getAuth(app).verifyIdToken(token)` is an **asynchronous** operation — it makes a network call to Google. Similarly, all Mongoose database operations are async. Using `async/await` makes the code read sequentially, top-to-bottom, even though it's non-blocking. The alternative (`.then()` chains) is harder to read and reason about.

**Why `try/catch` wrapping the entire handler?**
Any step inside the controller can throw — Firebase can reject a bad token, MongoDB can time out, etc. Without `try/catch`, an unhandled rejection crashes the process. The `catch` block returns a `500 Internal Server Error` so the client gets a meaningful error response instead of a hanging connection.

---

### 3.6 MVC Directory Structure — Fully Expanded

After Day 3, the Auth service had its complete MVC folder structure in place:

```
backend/services/auth/
├── config/
│   ├── db.js               ← ONE responsibility: connect to MongoDB
│   └── firebase.js         ← ONE responsibility: initialize Firebase Admin
├── controllers/
│   └── auth.controller.js  ← ONE responsibility: handle login/logout logic
├── model/
│   └── user.model.js       ← ONE responsibility: define User data shape
├── routes/
│   └── (auth.routes.js)    ← ONE responsibility: map URLs to controllers
│                              [created Day 5]
├── serviceAccountKey.json  ← Firebase credentials (gitignored)
├── index.js                ← Service entry point
└── package.json
```

**Why structure it this way before any logic is written?**

Professional engineering practice: **establish the architecture first, fill in business logic second**. If you start writing logic in a flat structure (everything in `index.js`) and then try to refactor later:
- Import paths change across dozens of files.
- Git history becomes a mess of refactoring commits.
- Other developers can't onboard because there's no consistent pattern.

By defining the MVC structure on Day 3 (even with empty directories), every subsequent file has a predetermined home. The structure is the contract.

**The single-responsibility breakdown:**

| Directory | What Goes In | What Does NOT Go In |
|---|---|---|
| `config/` | DB connections, SDK initializations | Business logic, route definitions |
| `controllers/` | Request handlers (`req`, `res`, `next`) | Route paths, schema definitions |
| `model/` | Mongoose schemas and models | HTTP logic, service calls |
| `routes/` | `router.get/post(path, controller)` | Any business logic |

---

### 3.7 Auth Service Entry Point — Day 3 State

**File:** `backend/services/auth/index.js`

```javascript
import express, { Router } from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"
import router from "./routes/auth.routes.js"

dotenv.config()

const port = process.env.PORT   // 8001 from auth .env

const app = express()
app.use(express.json())         // Parse JSON request bodies
app.use("/", router)            // Mount auth routes at root

app.get("/", (req, res) => {
    res.json({ message: "hello from auth" })
})

app.listen(port, () => {
    console.log(`auth started at port ${port}`)
    connectDB()
})
```

**Why `app.use("/", router)` at root instead of `/auth`?**
The Gateway already handles the URL prefix. When the Gateway reverse-proxies a request for `/api/auth/login` to the Auth service, it strips the matched prefix — the Auth service only sees `/login` (relative to its own root). So inside the Auth service, routes are defined from `/` — not from `/api/auth/`.

This is a key microservices principle: **each service is unaware of how it's exposed externally**. The Gateway's routing is the Auth service's concern. The Auth service just defines its own internal routes.

**Why `connectDB()` inside `app.listen()` callback?**
The callback fires only after the HTTP server successfully begins listening on the port. This ensures the server is ready to accept connections before attempting the database connection. If the DB connection is attempted before the server starts and fails, you'd have no running server to return error responses.

---

### 3.8 Day 3 Architecture State

```
Day 3 End State:

Frontend: ❌ Does not exist yet

Gateway (Port 8000):
  → /api/auth/* → proxy → Auth Service :8001

Auth Service (Port 8001):
  ├── MongoDB: connected ✅
  ├── Firebase Admin SDK: initialized ✅ (firebase.js)
  ├── User model: defined ✅ (user.model.js)
  ├── Controller: scaffolded ✅ (auth.controller.js — imports ready)
  └── Routes: not yet defined ❌ (auth.routes.js — Day 5)

Nothing end-to-end yet:
  - No frontend to send tokens
  - No route registered for /login
  - No MongoDB sync logic
  - No session/cookie logic
```

**What was deliberately left for later:**
- The complete `login` body (needs Redis + session logic) — Day 5 & 6.
- The `logout` handler — Day 5.
- Route definitions — Day 5.
- Frontend (needs a stable backend first) — Day 4.

---

## 📅 DAY 4 — Frontend Scaffolding + Firebase Client SDK + Google OAuth

### Goal
Build the React frontend from scratch using Vite + React 19 + Tailwind CSS v4. Configure the Firebase Client SDK to get Google OAuth tokens. Build the Google login button and the `handleLogin` function. Begin the backend token verification pipeline so all three layers can be tested together for the first time.

---

### 4.1 Why Build the Frontend Now?

After Day 3, the backend had Firebase Admin SDK ready to verify tokens — but there was no source of tokens to verify. The only way to test the backend auth pipeline is to have a frontend that can:
1. Trigger the Google OAuth popup.
2. Capture the resulting ID token.
3. POST it to the backend.

Without a frontend, you cannot complete or even test the auth flow. Day 4 solves this by building the minimal frontend needed to get tokens flowing.

---

### 4.2 Frontend Project Initialization

The frontend was created using Vite with the React template. The final `package.json` shows the exact technology choices:

**File:** `frontend/package.json`

```json
{
  "name": "frontend",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint .",
    "preview": "vite preview"
  },
  "dependencies": {
    "@reduxjs/toolkit": "^2.12.0",
    "@tailwindcss/vite": "^4.3.2",
    "axios": "^1.18.1",
    "firebase": "^12.16.0",
    "react": "^19.2.7",
    "react-dom": "^19.2.7",
    "react-icons": "^5.7.0",
    "react-redux": "^9.3.0",
    "tailwindcss": "^4.3.2"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^6.0.3",
    "vite": "^8.1.1"
    // ...eslint deps
  }
}
```

**Why `"type": "module"` in the frontend `package.json`?**
Consistent with the backend — this project uses ES Module syntax (`import/export`) throughout. Node.js (used by Vite's build process) needs this flag to treat `.js` files as ESM.

**Technology choices explained:**

| Package | Why This Choice |
|---|---|
| `react@19` | Latest stable React with Concurrent Features, improved `useEffect` semantics, and performance improvements |
| `vite@8` | Extremely fast dev server using native browser ESM. No bundling step during development — HMR is near-instant |
| `tailwindcss@4` | Completely rethought architecture — no config file needed, CSS-native, scans files automatically |
| `firebase@12` | Firebase Client SDK — needed for `signInWithPopup` and `getIdToken` in the browser |
| `axios@1` | HTTP client — provides a pre-configurable instance with `baseURL` and `withCredentials` (critical for cookies) |
| `@reduxjs/toolkit@2` | Global state management — for auth state shared across components (used starting Day 9) |

---

### 4.3 Vite Configuration

**File:** `frontend/vite.config.js`

```javascript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
    plugins: [react(), tailwindcss()],
})
```

**Why two plugins?**

- **`@vitejs/plugin-react`** — Transforms JSX syntax (the `<Component />` HTML-like syntax in React files) into valid JavaScript that browsers can execute. Also enables React Fast Refresh (HMR that preserves component state across file saves).

- **`@tailwindcss/vite`** — This is Tailwind v4's official Vite integration. Unlike v3 (which needed PostCSS and a `tailwind.config.js`), v4 plugs directly into Vite's build pipeline. Tailwind scans all source files for class names and generates only the CSS that's actually used.

**Why Tailwind v4 over v3?**
```
Tailwind v3:
  tailwind.config.js    ← Had to configure content paths, theme, plugins
  postcss.config.js     ← Had to wire PostCSS
  @tailwind base;       ← Had to add directives in CSS

Tailwind v4:
  vite.config.js        ← Just add the plugin
  @import "tailwindcss" ← One line in CSS (that's it)
```
v4 is dramatically simpler to set up and faster in build because it uses a new CSS-native engine.

---

### 4.4 Tailwind CSS Entry

**File:** `frontend/src/index.css`

```css
@import "tailwindcss";
```

That's the **entire CSS file**. In Tailwind v4, this single line:
1. Activates the Tailwind CSS engine for this project.
2. Injects Tailwind's base reset styles (normalizes browser defaults).
3. Makes all utility classes (`flex`, `text-white`, `bg-indigo-500`, etc.) available in JSX files.

In Tailwind v3, you needed three `@tailwind` directives. In v4, one `@import` does all of it.

---

### 4.5 The HTML Entry Point

**File:** `frontend/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CortexAI — Multi-Agent Platform</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

**Why does Vite use `index.html` as the entry point instead of a JS file?**
Vite treats HTML as the native entry point (unlike Webpack, which uses JS). Vite parses the `<script type="module" src="...">` tag and uses that as the starting point for its module graph. This mirrors how the browser actually works — the browser loads HTML first, discovers scripts, then loads modules.

**`<div id="root"></div>`** — This empty `div` is where React mounts. `ReactDOM.createRoot(document.getElementById('root'))` targets this element. React takes over this div and renders the entire component tree inside it.

**`<title>CortexAI — Multi-Agent Platform</title>`** — Updated from the Vite default (`Vite + React`). The browser tab title is the first thing a user sees when switching tabs — it should reflect the product.

---

### 4.6 Firebase Client SDK Configuration

**File:** `frontend/utils/firebase.js`

```javascript
// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app"
import { getAuth, GoogleAuthProvider } from "firebase/auth"

// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
    authDomain: "cortexai-d1548.firebaseapp.com",
    projectId: "cortexai-d1548",
    storageBucket: "cortexai-d1548.firebasestorage.app",
    messagingSenderId: "1011286011526",
    appId: "1:1011286011526:web:fa3ac2d50a7b936aaaeb07"
}

// Initialize Firebase
const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
```

**Why is this file in `frontend/utils/` and not `frontend/src/utils/`?**
`utils/` is at the project root of `frontend/` rather than inside `src/`. This was an intentional architectural choice: utility/config files that are not React components live outside `src/`. (This later caused a relative import issue in Day 7 — see that document.)

**`import.meta.env.VITE_FIREBASE_APIKEY` — why only the API key is in `.env`:**

The `firebaseConfig` object is taken directly from the Firebase console. Only the `apiKey` was moved to `.env`. The other values (`authDomain`, `projectId`, `appId`, etc.) are public identifiers — they appear in the browser's network requests anyway, so there's no security benefit to hiding them. The `apiKey` was moved to `.env` as a convention (and to allow different keys in different environments), not because it's a strict secret.

**Why `VITE_` prefix on the environment variable?**
Vite only exposes environment variables prefixed with `VITE_` to the browser bundle. This is a security boundary: variables without the prefix (like `SECRET_DB_PASSWORD`) stay server-side only, even if they're in the same `.env` file. Vite reads `.env` at build/dev time and substitutes `import.meta.env.VITE_FIREBASE_APIKEY` with the actual string value.

**`export const auth = getAuth(app)`**

`getAuth(app)` returns the Firebase Auth service instance for this specific Firebase app. This is what you pass to `signInWithPopup()`, `signOut()`, and other auth methods.

**Why export it?** Every component that needs auth (`Home.jsx`, `App.jsx`) needs the same instance. Defining it once here and exporting ensures a single initialized instance — not multiple conflicting instances.

**`export const googleProvider = new GoogleAuthProvider()`**

`GoogleAuthProvider` is Firebase's OAuth provider for Google. It tells Firebase: "I want to authenticate with Google specifically." You can also create `new GithubAuthProvider()`, `new FacebookAuthProvider()`, etc. for other OAuth providers.

**Why export it?** Same reason as `auth` — one instance, shared across components.

---

### 4.7 The Google OAuth Frontend Flow

**File:** `frontend/src/App.jsx` (Day 4 state)

```javascript
import { signInWithPopup } from 'firebase/auth'
import React from 'react'
import { auth, googleProvider } from '../utils/firebase'
import api from '../utils/axios'
import Home from './pages/Home'
import { useEffect } from 'react'
import getCurrentUser from './features/getCurrentUser'
import { useDispatch } from 'react-redux'
import { setUserData } from './redux/UserSlice'

const App = () => {
    const dispatch = useDispatch()
    useEffect(() => {
        const getUser = async () => {
            const data = await getCurrentUser()
            dispatch(setUserData(data))
        }
        getUser()
    }, [dispatch])

    return (
        <>
            <Home />
        </>
    )
}

export default App
```

Note: `App.jsx` in its final form (shown above) includes Redux — that comes in Day 9. On Day 4, the core Google OAuth logic was being established in what would become `Home.jsx`. Here is the critical auth function:

```javascript
// In Home.jsx (or early App.jsx) — the Google OAuth trigger
const googleLogin = async () => {
    const data = await signInWithPopup(auth, googleProvider)
    const token = await data.user.getIdToken()
    console.log(token)     // JWT string: "eyJhbGciOiJSUzI1NiIs..."
    await handleLogin(token)
}
```

**`signInWithPopup(auth, googleProvider)` — what actually happens:**

1. Firebase opens a new browser popup window to `accounts.google.com`.
2. The user sees Google's standard consent screen (account picker).
3. The user clicks their account.
4. Google authenticates them and issues a credential.
5. Firebase intercepts the credential and exchanges it with Firebase Auth servers.
6. The popup closes.
7. `signInWithPopup` resolves with a `UserCredential` object.

**Why `signInWithPopup` over `signInWithRedirect`?**

| | `signInWithPopup` | `signInWithRedirect` |
|---|---|---|
| UX | Opens a new window, main page stays | Navigates away from the page, then back |
| State | React state preserved | State lost — must be restored after redirect |
| Complexity | Simple — `await` returns result directly | Complex — must call `getRedirectResult()` on next load |
| Mobile | May be blocked by popup blockers | Better for mobile browsers |
| Our choice | ✅ Simpler for a SPA | ❌ Extra complexity not needed |

For a single-page application where we want simplicity, `signInWithPopup` is clearly better.

**`data.user.getIdToken()` — what this returns:**

`signInWithPopup` returns a `UserCredential` object. The structure looks like:
```
UserCredential {
    user: FirebaseUser {
        uid: "gcH37LOD2zcAGMdQ6OtQKDlQq042",
        displayName: "...",
        email: "...",
        photoURL: "...",
        getIdToken(): Promise<string>  ← This is what we call
    },
    providerId: "google.com",
    operationType: "signIn"
}
```

The ID token is **not directly on the result** — it's accessed by calling `.getIdToken()` on the `user` object. This method:
1. Checks if the current token is still valid (not expired).
2. If expired, automatically refreshes it with Firebase servers.
3. Returns a JWT string (~1000+ characters) like `"eyJhbGciOiJSUzI1NiIsImtpZCI6..."`.

This JWT is what gets sent to the backend for verification. The backend cannot just trust any string — it uses the Admin SDK to cryptographically confirm this JWT was issued by Google.

---

### 4.8 The `handleLogin` Function — Frontend to Backend Bridge

```javascript
// In Home.jsx
const handleLogin = async (token) => {
    try {
        const { data } = await api.post("/api/auth/login", { token })
        dispatch(setUserData(data))
        console.log(data)
    } catch (error) {
        console.log(error)
    }
}
```

**What `api.post("/api/auth/login", { token })` does:**

This sends an HTTP `POST` request to `http://localhost:8000/api/auth/login` with a JSON body:
```json
{ "token": "eyJhbGciOiJSUzI1NiIs..." }
```

The Gateway receives this, matches the `/api/auth` prefix, and reverse-proxies it to `http://localhost:8001/login`.

The Auth service's `login` controller receives `req.body.token` and passes it to `getAuth(app).verifyIdToken(token)`.

**The complete request journey on Day 4:**
```
Browser
  → POST http://localhost:8000/api/auth/login
      body: { token: "eyJ..." }
      ↓
API Gateway (Port 8000)
  → matches /api/auth prefix
  → express-http-proxy forwards to http://localhost:8001
      ↓
Auth Service (Port 8001)
  → express.json() parses body → req.body.token = "eyJ..."
  → login controller: getAuth(app).verifyIdToken("eyJ...")
  → Firebase Admin SDK calls Google API to verify
  → Returns decoded: { uid, name, email, picture }
  → [MongoDB + Redis logic — Day 5 & 6]
  → response back through Gateway → browser
```

---

### 4.9 Frontend Auth Controller — Day 4 State of Backend

By Day 4, the backend auth controller had the token extraction and verification code in place:

**File:** `backend/services/auth/controllers/auth.controller.js` (Day 4 state)

```javascript
import { getAuth } from "firebase-admin/auth"
import { app } from "../config/firebase.js"
import User from "../model/user.model.js"
import { createConnection } from "mongoose"   // ← unused import (will be cleaned)
import crypto from "crypto"
import redis from "../../../shared/redis/redis.js"
import { log } from "console"

export const login = async (req, res) => {
    try {
        const { token } = req.body
        const decoded = await getAuth(app).verifyIdToken(token)
        // decoded.verifyIdToken(token)  ← commented-out wrong attempt

        // MongoDB sync logic → being prepared
        // Redis session logic → Day 5 & 6
    } catch (error) {
        return res.status(500).json({ message: `login error ${error}` })
    }
}
```

The imports at the top (`createConnection`, `{ log }`) are visible in the real file — these are artifacts of experimentation (trying different approaches) and will be cleaned up in subsequent days. Professional code evolves iteratively; the commented line `// decoded.verifyIdToken(token)` shows an incorrect first attempt (you call `.verifyIdToken` on `getAuth(app)`, not on `decoded`).

---

### 4.10 Full-Stack Concurrent Testing — All Three Layers Running

By Day 4, all three layers of the application were running simultaneously for the first time:

```
Terminal 1 (frontend/):
  $ npm run dev
  → Vite dev server starts on http://localhost:5173
  → HMR enabled — changes reflect instantly

Terminal 2 (backend/gateway/):
  $ npm run dev
  → nodemon watches index.js
  → API Gateway starts on http://localhost:8000
  → Reverse proxy: /api/auth → :8001

Terminal 3 (backend/services/auth/):
  $ npm run dev
  → nodemon watches index.js
  → Auth service starts on http://localhost:8001
  → MongoDB Atlas: connected ✅
  → Firebase Admin: initialized ✅
```

**Why three separate terminals?**
Each service is an independent Node.js process. They cannot share a terminal because each one occupies the terminal with its own stdout (console logs) and signal handling (Ctrl+C). Running them separately also mirrors production — in production, each would be a separate container or process manager instance.

---

### 4.11 Day 4 Architecture State

```
Day 4 End State:

Frontend (Port 5173) — React 19 + Vite + Tailwind v4
  ├── index.html           → entry point, mounts React to <div id="root">
  ├── src/main.jsx         → createRoot + renders <App />
  ├── src/App.jsx          → renders <Home />
  ├── src/pages/Home.jsx   → Google login button + googleLogin handler
  ├── utils/firebase.js    → Firebase Client SDK (auth, googleProvider)
  └── utils/axios.js       → Axios instance (baseURL: :8000, withCredentials: true)
        │
        │ POST /api/auth/login { token: "eyJ..." }
        ▼
API Gateway (Port 8000)
        │
        │ express-http-proxy forwards to Auth Service
        ▼
Auth Service (Port 8001)
  ├── Firebase Admin SDK: initialized ✅
  ├── verifyIdToken(): wired ✅ (decodes and validates JWT)
  ├── MongoDB User sync: ❌ not yet (Day 5)
  ├── Redis session: ❌ not yet (Day 5 & 6)
  └── Cookie set: ❌ not yet (Day 5)
```

**What works end-to-end on Day 4:**
- Clicking "Continue with Google" triggers the popup ✅
- Google popup appears, user selects account ✅
- `signInWithPopup` returns with a `UserCredential` ✅
- `getIdToken()` produces a valid JWT ✅
- `POST /api/auth/login` reaches the Gateway ✅
- Gateway proxies to Auth service ✅
- `verifyIdToken(token)` successfully decodes the JWT ✅ (Firebase confirms the token is genuine)

**What does NOT work yet:**
- No MongoDB user document created (controller body is incomplete)
- No Redis session stored
- No cookie set in browser
- No response payload (returns undefined or 500)
- Frontend cannot tell if login succeeded

---

## 🏗️ Days 3 & 4 — Architecture Summary

By the end of Day 4, the critical security boundary was established: the backend can now validate that a Google login is genuine. The remaining work (Days 5–6) is "connecting the plumbing" — storing the session, creating the user record, and sending a response.

```
┌──────────────────────────────────────────────────────────────┐
│  WHAT WAS BUILT (Days 3 & 4)                                │
│                                                              │
│  Backend (Day 3):                                            │
│  ✅ Firebase Admin SDK initialized with Service Account Key  │
│  ✅ MVC folder structure established                         │
│  ✅ auth.controller.js scaffolded with verifyIdToken wired   │
│  ✅ routes/ directory created (auth.routes.js → Day 5)       │
│                                                              │
│  Frontend (Day 4):                                           │
│  ✅ Vite + React 19 + Tailwind v4 scaffolded                 │
│  ✅ Firebase Client SDK configured (auth, googleProvider)    │
│  ✅ Google OAuth popup trigger (signInWithPopup)             │
│  ✅ getIdToken() captures JWT from Google                    │
│  ✅ Axios client with baseURL + withCredentials              │
│  ✅ POST /api/auth/login sends token to backend              │
│  ✅ All three layers running concurrently                    │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  WHAT COMES NEXT (Day 5)                                    │
│                                                              │
│  □ Complete login controller body:                           │
│      → MongoDB findOne / create user document                │
│      → crypto.randomUUID() session ID                        │
│      → redis.set() session with 7-day TTL                    │
│      → res.cookie() HTTP-only session cookie                 │
│      → return res.json(user)                                 │
│  □ Create auth.routes.js (POST /login, GET /logout)          │
│  □ Fix all integration bugs (6 bugs discovered in Day 5)     │
└──────────────────────────────────────────────────────────────┘
```

---

## 🗂️ Reference: All Key Files (Days 3 & 4)

| File | Added On | Purpose |
|---|---|---|
| `backend/services/auth/config/firebase.js` | Day 3 | Firebase Admin SDK initialization — exports `app` instance |
| `backend/services/auth/serviceAccountKey.json` | Day 3 | Firebase private credentials (gitignored) |
| `backend/services/auth/controllers/auth.controller.js` | Day 3 | Login handler scaffold — `verifyIdToken` wired |
| `backend/services/auth/package.json` | Day 3 (updated) | Added `firebase-admin@14` dependency |
| `frontend/` | Day 4 | Entire frontend project created |
| `frontend/package.json` | Day 4 | React 19, Vite 8, Tailwind v4, Firebase, Axios |
| `frontend/vite.config.js` | Day 4 | Vite + React plugin + Tailwind v4 plugin |
| `frontend/index.html` | Day 4 | HTML entry point — `<div id="root">` |
| `frontend/src/index.css` | Day 4 | `@import "tailwindcss"` — only line needed for v4 |
| `frontend/src/main.jsx` | Day 4 | `createRoot` — mounts `<App />` |
| `frontend/src/App.jsx` | Day 4 | Root React component, renders `<Home />` |
| `frontend/utils/firebase.js` | Day 4 | Firebase Client SDK, exports `auth` + `googleProvider` |
| `frontend/utils/axios.js` | Day 4 | Pre-configured Axios with `baseURL` and `withCredentials` |
| `frontend/src/pages/Home.jsx` | Day 4 | Login UI + `googleLogin` / `handleLogin` handlers |
