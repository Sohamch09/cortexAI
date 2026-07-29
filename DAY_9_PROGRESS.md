# Day 9 Progress Note — CortexAI (Multi-Agent AI Platform)

**Date:** Day 9  
**Project:** CortexAI — Multi-Agent AI Platform (MERN, Microservices, LangGraph, Docker)  
**Focus:** Redux Toolkit Global State Management, Auth State Persistence & Reactive Login UI

---

## 📂 Updated Project File Structure

```
cortexAI/
├── DAY_9_PROGRESS.md            # [NEW] Today's Progress & Debug Log
├── README.md
├── frontend/
│   └── src/
│       ├── App.jsx              # [UPDATED] Dispatches user data to Redux on mount
│       ├── features/
│       │   └── getCurrentUser.js  # [FIXED] Returns data.data instead of full Axios response
│       ├── pages/
│       │   └── Home.jsx         # [UPDATED] Conditional rendering based on Redux userdata
│       └── redux/
│           ├── store.js         # [NEW] Redux store with user reducer
│           └── UserSlice.js     # [NEW] User slice with setUserData action
```

---

## 🚀 What Was Accomplished Today (Day 9)

### 1. Redux Toolkit — Global Auth State (`frontend/src/redux/`)

**Why was this needed?**
Previously, after a user logged in via Google OAuth, the user data existed only inside the local `handleLogin` function — it was printed to the console and then discarded. This meant:
- Refreshing the page lost all knowledge of who was logged in.
- Other React components (like a Navbar, Dashboard, or Profile page) had no way to access the logged-in user's name, email, or avatar.

Redux Toolkit solves this by creating a **single centralized global store** — one place that holds the entire application state. Any component anywhere in the React tree can read from or write to this store using `useSelector` (to read) and `useDispatch` (to write).

**`frontend/src/redux/store.js`** — The Redux Store:
```javascript
import { configureStore } from '@reduxjs/toolkit'
import UserReducer from "./UserSlice"

export const store = configureStore({
  reducer: {
    user: UserReducer   // state.user → managed by UserSlice
  },
})
```
`configureStore` creates the store. The `reducer` object maps slice names to their reducers. `state.user` will hold everything from `UserSlice`. This store is provided to the entire React app via `<Provider store={store}>` in `main.jsx`.

**`frontend/src/redux/UserSlice.js`** — The User Slice:
```javascript
import { createSlice } from "@reduxjs/toolkit"

const UserSlice = createSlice({
    name: "user",
    initialState: { userdata: null },
    reducers: {
        setUserData: (state, action) => {
            state.userdata = action.payload
        }
    }
})

export const { setUserData } = UserSlice.actions
export default UserSlice.reducer
```
- `initialState: { userdata: null }` — on first load, no user is logged in.
- `setUserData` is an **action** — when dispatched with a user payload, Immer (built into Redux Toolkit) updates the state immutably.
- `state.userdata` will be `null` when logged out, or a plain object `{ userId, name, email, avatar }` when logged in.

---

### 2. Auth Session Persistence on App Startup (`frontend/src/App.jsx`)

**Why was this needed?**
React state (including Redux state) is wiped clean on every page refresh. But the user's session is still valid in Redis and the `season` cookie is still in their browser. So on every app startup, we need to **re-hydrate** the Redux store by asking the backend: "Who is currently logged in?"

The `useEffect` with `[]` runs exactly once when the app mounts:
```javascript
useEffect(() => {
    const getUser = async () => {
        const data = await getCurrentUser()  // GET /api/me → checks session cookie
        dispatch(setUserData(data))          // populate Redux store
    }
    getUser()
}, [dispatch])
```
- If the user has a valid session cookie → `GET /api/me` returns their profile → `dispatch(setUserData(data))` sets `state.user.userdata`.
- If the user is not logged in → the request returns `400/401` → `getCurrentUser()` returns `null` → `dispatch(setUserData(null))` → store stays empty.

This pattern is how every professional web app (GitHub, Notion, etc.) maintains login state across browser refreshes.

---

### 3. Reactive Login UI — Conditional Rendering (`frontend/src/pages/Home.jsx`)

**Why was this needed?**
The login card (glassmorphic modal) should only be visible when the user is NOT logged in. After they click "Continue with Google" and authentication succeeds, the login card should automatically disappear without requiring a page refresh.

This is achieved with JSX conditional rendering:
```jsx
// In Home.jsx return block:
{!userdata && <LoginCardJSX />}   // Show login card ONLY if not logged in
{userdata && <WelcomeMessageJSX />}  // Show welcome ONLY if logged in
```

After login, `dispatch(setUserData(data))` updates the Redux store → React re-renders → `userdata` is now truthy → `!userdata` is `false` → login card disappears instantly.

The `useSelector` hook subscribes `Home` to the Redux store:
```javascript
const { userdata } = useSelector(state => state.user)
```
Every time `state.user.userdata` changes in the store, React automatically re-renders `Home` with the new value.

---

## 🛠️ Errors Encountered Today & How They Were Fixed

### 1. Redux Non-Serializable Value Warning (`AxiosHeaders` in store)
- **Error Encountered:**
  ```
  A non-serializable value was detected in an action, in the path: `payload.headers`.
  Value: AxiosHeaders { content-length: '188', content-type: 'application/json; ...' }
  ```
- **Root Cause:** In `getCurrentUser.js`, the entire Axios response object was being returned and dispatched into Redux:
  ```javascript
  const data = await api.get("/api/me")
  return data   // ← WRONG: returns { data, status, headers, config, request }
  ```
  Axios wraps the server's JSON response inside a response object. The `headers` property is an `AxiosHeaders` class instance — a non-plain object — which Redux cannot serialize. Redux requires all values in the store to be plain, serializable JavaScript objects.
- **Fix Applied:** Destructured only `data` from the Axios response before returning:
  ```javascript
  const { data } = await api.get("/api/me")
  return data   // ← CORRECT: returns the plain JSON body { userId, name, email, avatar }
  ```

### 2. Selector Key Mismatch (`userData` vs `userdata`)
- **Error Encountered:** `console.log(userData)` always printed `undefined`. The login card never disappeared even after dispatch.
- **Root Cause:** The Redux slice defines the state key as `userdata` (lowercase `d`):
  ```javascript
  initialState: { userdata: null }
  ```
  But the `useSelector` in `Home.jsx` was destructuring `userData` (uppercase `D`) — a different name that doesn't exist in the state, so JavaScript returns `undefined`.
- **Fix Applied:** Changed the selector to match the exact key name in the slice:
  ```javascript
  const { userdata } = useSelector(state => state.user)  // lowercase 'd'
  ```

### 3. Missing `dispatch(setUserData())` After Login
- **Error Encountered:** Logging in successfully via Google didn't update the Redux store, so the login card never disappeared.
- **Root Cause:** The `handleLogin` function in `Home.jsx` received the user data from the backend but never dispatched it to Redux — it only `console.log`'d it.
- **Fix Applied:** Added `dispatch(setUserData(data))` immediately after the successful API call, and imported `useDispatch` and `setUserData`.

### 4. Invalid JSX Conditional Syntax
- **Error Encountered:** Attempting to write `if(!userData && <div>)` directly inside JSX caused a syntax error — the component couldn't render.
- **Root Cause:** JSX does not support JavaScript `if` statements inline. JSX is an expression-only environment.
- **Fix Applied:** Used the correct JSX short-circuit conditional pattern:
  ```jsx
  {!userdata && <div className='...'> ... </div>}
  ```

---

## 🗺️ Next Steps for Day 10

### Chat Service Implementation
**Why?**
The core value of CortexAI is allowing users to interact with autonomous AI agents through a chat interface. Now that authentication is fully stable and global state is managed correctly, the next step is building the real-time messaging layer.

**Plan:**
1. **Chat Microservice (`backend/services/chat`)** — Scaffold a new dedicated microservice for managing chat messages and AI interactions.
2. **Message Model (MongoDB)** — Design a `Message` schema: `{ conversationId, sender, content, role: "user" | "agent", timestamp }`.
3. **WebSocket or HTTP Streaming** — Implement real-time message delivery so AI responses stream back to the frontend token-by-token (like ChatGPT's typing effect).
4. **Chat UI Component** — Build the chat workspace page in the frontend that appears after login.
5. **Gateway Route** — Wire the chat service into the API Gateway under `/api/chat`.
