# Day 8 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 8  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Gateway Protected Route Wiring, `getCurrentUser` Feature & Session Awareness

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_8_PROGRESS.md            # [NEW] Today's Progress & Debug Log
├── README.md
├── backend/
│   ├── gateway/                 # API Gateway Service (Port: 8000)
│   │   ├── controllers/
│   │   │   └── user.controller.js  # [NEW] getCurrentUser controller (reads `req.user` from middleware)
│   │   ├── middleware/
│   │   │   └── auth.middleware.js  # Distributed Redis session guard (`protect`)
│   │   └── index.js               # [UPDATED] Wired `/api/me` → protect → getCurrentUser
│   ├── services/
│   │   └── auth/                  # Authentication Microservice (Port: 8001)
│   └── shared/redis/redis.js
└── frontend/
    └── src/
        ├── App.jsx                # [UPDATED] useEffect calls getCurrentUser on mount
        ├── features/
        │   └── getCurrentUser.js  # [NEW] Axios helper: GET /api/me
        └── pages/Home.jsx
```

---

## 🚀 What Was Accomplished Today (Day 8)

### 1. Gateway `getCurrentUser` Controller (`backend/gateway/controllers/user.controller.js`)

**Why was this needed?**
Up until now, the frontend had no way of knowing *who* the currently logged-in user is after a page refresh. Every full-page reload clears React state, so simply storing the user in a component's local `useState` is not enough — the user data must be *re-fetched from the backend* on app startup.

The `getCurrentUser` controller is the solution: it acts as a lightweight identity endpoint at the Gateway level. Because the Gateway's `protect` middleware already validates the `season` cookie against Redis and attaches the full user profile (`req.user`), the `getCurrentUser` controller just needs to return that:

```javascript
export const getCurrentUser = async (req, res) => {
    try {
        return res.status(200).json(req.user)
    } catch (error) {
        return res.status(500).json({ message: `getCurrentUser error ${error}` })
    }
}
```

This creates a clean **separation of concerns**: authentication (cookie validation, Redis lookup) stays in `protect` middleware, while the response logic stays in the controller.

---

### 2. Gateway Route Wiring (`backend/gateway/index.js`)

**Why was this needed?**
The `protect` middleware and `getCurrentUser` controller needed to be connected to an actual HTTP route that the frontend can call. By wiring `/api/me` with the `protect` middleware as a guard:

```javascript
app.use("/api/me", protect, getCurrentUser)
```

The result is a **protected identity endpoint**:
- Any request that arrives **without** a valid `season` cookie is blocked at the middleware level → `401 Unauthorized`.
- Any request that **does** carry a valid cookie triggers a Redis lookup → user profile deserialized → passed into `getCurrentUser` → sent back as JSON.

This pattern is the foundation for every other protected route in the system (future AI agent routes, workspace routes, etc.).

---

### 3. Frontend `getCurrentUser` Feature (`frontend/src/features/getCurrentUser.js`)

**Why was this needed?**
To implement a smooth user experience — where a logged-in user who refreshes the page doesn't get thrown back to the login screen — the frontend needs to query the backend for the current session on every app mount.

The `getCurrentUser.js` helper:
```javascript
import api from "../../utils/axios";

const getCurrentUser = async () => {
    try {
        const data = await api.get("/api/me")
        console.log(data);
    } catch (error) {
        console.log(error);
    }
}
export default getCurrentUser
```

This is intentionally kept minimal right now. In **Day 9**, this will be enhanced to dispatch the fetched user data into **Redux Toolkit** global state, so the entire React component tree can access who is logged in.

---

### 4. `App.jsx` — Session Check on App Mount (`frontend/src/App.jsx`)

**Why was this needed?**
The `useEffect` with an empty dependency array `[]` is the correct React pattern for running a side-effect exactly once when the application first loads. By calling `getCurrentUser()` here:

```javascript
useEffect(() => {
    const getUser = async () => {
        await getCurrentUser()
    }
    getUser()
}, [])
```

The app immediately checks whether the user has an active session the moment they open the app. This is the standard "auth persistence" pattern used by professional web applications to maintain login state across browser refreshes.

---

## 🛠️ Errors Encountered Today & How They Were Fixed

### 1. `AxiosError: Request failed with status code 400` on Page Load

- **Error Encountered:** As soon as the frontend React app loaded in the browser, the DevTools console showed:
  ```
  Failed to load resource: the server responded with a status of 400 (Bad Request)
  AxiosError: Request failed with status code 400 at getCurrentUser.js:10
  ```

- **Root Cause:** `App.jsx` calls `getCurrentUser()` (which hits `GET /api/me`) on every app startup via `useEffect`. Since the user had not yet logged in, there was no `season` cookie in the browser. The Gateway's `protect` middleware correctly detected this and returned `400 Unauthorized user`.

  The important insight here: **this was not a code bug** — the middleware was working exactly as designed. The issue was simply that the user was not yet authenticated.

- **Fix / Explanation:** Log in via Google OAuth first (which sets the `season` cookie), then refresh the page. After that, `GET /api/me` returns `200 OK` with your full user profile.

- **Best Practice Note:** The standard HTTP status code for "not authenticated / missing credentials" is **`401 Unauthorized`**, not `400 Bad Request`. Future refactoring should update the `protect` middleware to return `401` on missing or expired sessions.

---

## 🗺️ Next Steps for Day 9

### 1. Redux Toolkit — Global Auth State Management
**Why?** Currently, the fetched user profile is only logged to the console. There is no way to share it across React components (e.g., showing the user's avatar in a Navbar, or conditionally rendering a Dashboard vs. Login page). Redux Toolkit provides a centralized global state store to solve this.

**Plan:**
- Install `@reduxjs/toolkit` and `react-redux`.
- Create an `authSlice` with `setUser` and `clearUser` action reducers.
- Wrap the entire `App` in a `<Provider store={store}>`.
- After `getCurrentUser()` successfully fetches the user, `dispatch(setUser(data))` to update global state.
- Any component can then call `useSelector(state => state.auth.user)` to read the current user.

### 2. Protected React Routes (React Router)
**Why?** Without route protection, a user could manually type `/dashboard` in the browser URL bar and access the dashboard without being logged in. React Router's route guards will redirect unauthenticated users back to the Home login page automatically.
