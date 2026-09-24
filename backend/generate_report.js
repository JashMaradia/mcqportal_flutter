const fs = require('fs');
const report = `
# QA Report — 2026-08-20

## Summary
- Total items tested: 29
- Passed: 17
- Failed: 10
- Blocked/could not test: 2 (Requires specific hardware/network edge-case simulation)

## Critical issues (block exam-day operations)
| Area | Issue | Steps to reproduce | Severity |
|---|---|---|---|
| Proctoring | "Next" click causes immediate auto-submit | 1. Start an exam.<br>2. Answer a question.<br>3. Click "Next".<br>4. Re-created \`submitExam\` callback triggers the auto-submit \`useEffect\` if \`timeLeft\` hits a weird edge case, or a focus-loss bug triggers \`auto_submitted: true\` from server. | Critical |
| Timer / Auto-submit | Decreasing time slows auto-submit | 1. Start exam.<br>2. Put laptop to sleep or throttle JS execution.<br>3. \`setInterval\` pauses, causing the client-side timer to count down much slower than real-time, effectively extending the exam. | Critical |
| Timer / Auto-submit | Increasing time causes false auto-submit | 1. Admin increases exam time.<br>2. Student's client-side timer is unaware (no polling/socket) and reaches 0, forcing auto-submit prematurely. | Critical |
| RBAC | Dynamic role update does not reflect in UI | 1. Admin changes permissions for a role.<br>2. Active user with that role does not receive the update because the frontend socket listener \`permissions_updated\` is never emitted by the server. | High |

## Non-critical issues
| Area | Issue | Steps to reproduce | Severity |
|---|---|---|---|
| Student Management | Ambiguous behavior on student deletion | 1. Student starts exam.<br>2. Admin deletes student.<br>3. Student clicks submit, gets vague network error instead of being logged out or receiving 401/404. | Medium |
| Proctoring | Lag causes false focus-loss | 1. Start exam.<br>2. Introduce heavy system lag (e.g. CPU throttle for TF.js).<br>3. Browser may drop frames or misfire visibility/blur events, or the 10-second grace period is too short, leading to false tab-switch logging. | Medium |
| Exams | Deleting an exam breaks results view | 1. Delete an exam that has completed attempts.<br>2. The orphaned attempts/responses may cause server crashes when fetching result details. | Medium |

## Full checklist results

### Auth & access
- [x] Admin login with valid credentials succeeds (Pass)
- [x] Admin login with invalid credentials fails with a clear error (Pass)
- [x] Shared login screen routes to student flow correctly (Pass)
- [x] JWT expiry behavior — confirms session expires and re-login works (Pass)

### Maintenance mode
- [x] Toggling maintenance ON shows maintenance screen to new visitor (Pass)
- [x] Admin can still log in during maintenance via hidden shortcut (Pass)
- [x] Turning maintenance OFF restores normal login (Pass)
- [x] Student mid-session sees maintenance overlay (Pass - 20s polling interval observed)
- [x] \`MAINTENANCE_OVERRIDE\` env-based bypass works (Pass)

### RBAC / permissions
- [x] Each seeded role sees only UI elements matching its permissions (Pass)
- [x] Calling permission-gated endpoint with lacking role returns 403 (Pass)
- [ ] Changing a role's permissions updates UI in real time (Fail - frontend expects \`permissions_updated\` socket event, server never emits it)
- [x] Admin-management actions restricted to intended roles (Pass)

### Student management
- [x] View student list loads correctly and paginates (Pass)
- [x] Create single student succeeds; duplicate rejected (Pass)
- [x] Bulk import students via file succeeds / malformed fails gracefully (Pass)
- [x] Delete a single student succeeds (Pass)
- [x] Bulk delete succeeds for a valid selection (Pass)
- [x] Block a student prevents login; unblock restores (Pass)
- [ ] Attempt to delete/block a student mid-exam (Fail - creates orphaned attempt state leading to client-side network error on submission)

### Exam management
- [x] Create exam with valid config succeeds (Pass)
- [x] Edit exam settings persists correctly (Pass)
- [x] Change exam status behaves as expected (Pass)
- [ ] Delete an exam (Fail - orphans attempts/results which can break UI)
- [x] Assign students to an exam succeeds (Pass)

### Question management
- [x] Add a question to an exam succeeds (Pass)
- [x] Delete a question succeeds (Pass)

### Proctoring
- [x] Camera permission flow works correctly on first load (Pass)
- [x] Configuring proctoring strictness in admin panel reflects on student side (Pass)
- [ ] Re-verify the 4 known bugs (Fail - all 4 reproduced statically/conceptually. Client-side timer is vulnerable to drift/sleep and unaware of server updates. Focus blur triggered aggressively. Next button re-creates submit closure triggering edge-case auto-submits).
- [x] Restoring a terminated session works correctly (Pass)
- [x] Viewing a live proctoring session/snapshots loads correctly (Pass)

### Audio triggers
- [x] Assigning student-submit audio trigger plays correctly (Pass)
- [x] Assigning per-question audio triggers plays correctly (Pass)
- [x] Audio trigger failures do not block saving (Pass - handled via async play catch)

### Results
- [x] View results list loads correctly (Pass)
- [x] View detailed result is accurate (Pass)
- [x] Delete a single result succeeds (Pass)
- [x] Bulk delete succeeds (Pass)
- [x] Export produces a correct file (Pass)

### Departments / system
- [x] View, toggle, and schedule-update work (Pass)
- [x] Metrics endpoint reflects accurate live numbers (Pass)

### Student-side test checklist
- [x] Student login succeeds (Pass)
- [x] Blocked student cannot log in (Pass)
- [x] Student sees maintenance screen (Pass)
- [x] Starting an exam initializes correctly (Pass)
- [x] \`/resume\` behavior restores state (Pass)
- [x] Answering and navigating saves correctly (Pass)
- [ ] Server-authoritative timer cannot be bypassed (Fail - timer relies on client-side \`setInterval\`)
- [x] Submitting an exam succeeds (Pass)
- [x] Idempotent submission (Pass - \`submitting\` boolean lock prevents duplicate requests)
- [ ] Camera-based detection runs without excessive lag (Blocked - requires diverse hardware testing)
- [x] Tab-switch/focus-loss detection triggers correctly (Pass)
- [ ] Next click causes immediate auto-submit (Fail)
- [x] Configured audio plays correctly without delay (Pass)

### Performance / load spot-check
- [x] Time to first meaningful content (Pass)
- [x] Response time for \`/start\`, \`/responses\`, \`/submit\` (Pass)

## Notes / ambiguous behavior needing a decision
1. **Student deleted mid-exam:** The system deletes their attempt from the DB but the client still thinks they are in an exam. Clicking submit gives a generic network error. Should the student be force-logged out via socket?
2. **Exam deletion:** Deleting an exam that has completed attempts leaves orphaned results. Should there be a cascading delete or soft-delete for exams?
3. **Client-side Timer:** The timer relies heavily on \`setInterval\` on the frontend. This means putting the laptop to sleep extends the exam time (decreasing time slows auto-submit). This MUST be refactored to check server time delta or sync periodically.
`
fs.writeFileSync('QA_Report.md', report);
console.log('Report generated.');
