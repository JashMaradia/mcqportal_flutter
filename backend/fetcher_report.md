# Data Fetching Architecture & QA Report — 2026-08-20

## 1. Executive Summary
- Mixed implementation strategy: custom `fetchWithRetry` wrapper used in critical exam paths (`ExamRoom`), while standard native `fetch` is used everywhere else.
- Lack of centralized request management: no global Axios/fetch interceptor for token expiry, no AbortControllers to cancel stale requests, and inconsistent error handling.

## 2. Global Fetching Patterns
- **Authentication:** `getAuthToken()` from local storage is manually injected into the headers of almost every API call.
- **Retry Logic:** Implemented exclusively in `ExamRoom.tsx` via `fetchWithRetry(url, options, retries, delay)`. Missing from standard dashboards.
- **JSON Parsing:** Frequently utilizes `res.json().catch(() => ({}))` to swallow parsing errors, which can mask empty or malformed server responses.

## 3. Module-by-Module Breakdown

### 3.1 `ExamRoom.tsx` (Critical Path)
**Strengths:**
- Employs `fetchWithRetry` for crucial endpoints (`/start`, `/submit`, `/violation`) to handle network blips during an active exam.
- Retries logic specifically tuned (e.g., 5 retries, 2000ms delay for submissions).

**Vulnerabilities & Flaws:**
- **Fire-and-Forget Endpoints:** Endpoints like `/api/exam/${id}/enter` and `/api/student/attempts/${id}/responses` (auto-syncing answers) are effectively fire-and-forget. If syncing an answer fails repeatedly, it merely logs to `console.warn` without pausing the exam or alerting the student that their data is not backing up.
- **Unsafe Component Unmounting:** `fetchWithRetry` does not support AbortSignals. If a student leaves the page mid-fetch, the retries will continue in the background and attempt to update unmounted component state (React state memory leaks).

### 3.2 `AdminDashboard.tsx`
**Strengths:**
- Comprehensive coverage of CRUD operations using standard async/await.

**Vulnerabilities & Flaws:**
- **No Token Expiry (401) Handling:** Unlike the student dashboard, there is no explicit check for `res.status === 401`. If an admin's JWT expires, API calls will silently fail or throw opaque UI errors (e.g., "Failed to fetch") rather than gracefully redirecting to the login screen.
- **Race Conditions (No AbortControllers):** When quickly toggling between tabs (e.g., Exams -> Students -> Roles), multiple `fetch` requests fire. Because there is no cancellation mechanism, a slower request from a previously clicked tab could resolve *after* the current tab's request, overwriting local state with stale data.

### 3.3 `StudentDashboard.tsx`
**Strengths:**
- Basic token validation: specifically checks `res.status === 401 || res.status === 403` to clear the token and trigger a logout.

**Vulnerabilities & Flaws:**
- **Missing Retry Logic:** If the initial `/api/student/exams` fetch drops due to a brief wifi hiccup, the dashboard fails to load and stays empty until the user manually refreshes. `fetchWithRetry` should be ported here.

### 3.4 `Login.tsx` & `PublicResults.tsx`
- Standard native `fetch`.
- `Login.tsx` properly parses `error` strings out of the 400-level response JSON and binds them to the UI error state, offering a good UX.

## 4. Critical Action Items & Recommendations

1. **Centralize the Fetch API:**
   - Create a global `apiClient.ts` utility.
   - Implement a **global response interceptor** that automatically clears `localStorage` and redirects to `/` on a `401 Unauthorized` response.
2. **Implement AbortControllers:**
   - Pass `AbortSignal` to `useEffect` fetches across all dashboards to cancel stale requests when navigating away or switching tabs.
3. **Strengthen Exam Synchronization:**
   - The answer auto-save (`/responses` endpoint) MUST be upgraded from a silent failure to a queued retry system. If it fails consecutively, it should pause the exam timer and warn the student to restore their connection.
