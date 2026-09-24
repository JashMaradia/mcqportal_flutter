# MCQ Exam Portal — Flutter port

Two folders:

- **`backend/`** — your original Node/Express + Mongoose server, copied over **unchanged**. It still connects to MongoDB Atlas exactly as before.
- **`mcq_exam_flutter/`** — the new Android app. It talks to `backend/` over HTTPS, the same way the React app did — it never connects to MongoDB Atlas directly, so no database credentials are ever bundled into the APK.

```
[Flutter app] --HTTPS (REST)--> [backend/server.ts, unchanged] --Mongoose--> [MongoDB Atlas]
```

## What's in the Flutter app

**Student flow:** Login, Student Dashboard, Exam Room (timed MCQ exam + submit), Public Results.

**Admin flow:** full permission-gated dashboard — Exams (create/start/end/publish/delete +
Exam Builder with manual + CSV/XLSX bulk question import), Results (search/filter/export/delete),
Students, Admins, Roles (permission editor), Departments (whole-department or division-wise
access scheduling), Live Tracking (real-time entry/submit via the same Socket.io events), Blocked
Students, and Maintenance mode.

Same layout intent, same colors, same API calls as the React pages/routes they're ported from.
Excel/PDF export in the original became a single **CSV export** (shared via the OS share sheet)
to avoid pulling in binary spreadsheet/PDF generators for a mobile admin screen.

### Proctoring (best-effort native port)

The web app's anti-cheat layer uses browser-only APIs (TensorFlow.js in a `<video>` element,
tab `visibilitychange`, clipboard events). None of that exists on native Android, so it's
replaced with the closest native equivalent, talking to the *same* `/api/proctoring/*` endpoints:

| Web (browser) | Flutter (Android) |
|---|---|
| Webcam preview + coco-ssd phone detection | Front camera (`camera` plugin) + on-device ML Kit image labeling, watching for phone-ish labels sustained ~0.5s |
| Canvas-based obstruction/shutter detection | Luminance analysis of live camera frames |
| Periodic snapshot upload | Same — captured from the native camera, same endpoint |
| Tab switch / window blur | App backgrounded (`AppLifecycleState.paused`/`inactive`) |
| Browser back-button trap | Android back gesture intercepted while exam is in progress |
| Keyboard shortcuts / copy-paste disabled | Not applicable to a touch UI — screenshots/screen recording are blocked outright instead (`FLAG_SECURE`), which is a stronger guarantee than the web app's screenshot *detection* |

This is a best-effort mapping, not a pixel-identical port — treat it as a starting point and
tune the ML Kit confidence thresholds / obstruction thresholds in
`lib/proctoring/proctoring_controller.dart` against real devices before relying on it for a
graded exam.

## Running the backend

Unchanged from before:

```bash
cd backend
npm install
npm run dev
```

Set `MONGODB_URI` in `backend/.env` to your Atlas connection string (see `.env.example`).
For the Flutter app to reach it, the server needs to be reachable from your phone — either
deployed somewhere public (Render, Railway, a VPS, etc.) or on your local network.

## Running the Flutter app

```bash
cd mcq_exam_flutter
flutter pub get
flutter run          # or: flutter build apk --release
```

On first launch, tap the gear icon on the login screen (or the "Set up" prompt) and enter your
backend's URL — e.g. `https://your-app.onrender.com`, or `http://192.168.1.20:3000` for a
server running on your PC while a physical phone is on the same Wi-Fi. This is stored on-device
only; it is **not** a database credential.

### Android permissions

The app requests **Camera** (proctoring) at runtime. Grant it when prompted while entering a
proctored exam's waiting room. File import/export (question CSV/XLSX import, results CSV export)
uses the system file picker and share sheet — no extra permissions needed on modern Android.

## Where things live

```
mcq_exam_flutter/lib/
  config/          API base URL storage
  constants/       Permission key constants (mirrors src/constants/permissions.ts)
  models/          Thin wrappers around the JSON the backend returns
  services/        HTTP calls to /api/auth, /api/student/*, /api/admin/*, /api/public/*, /api/proctoring/*
  proctoring/       Camera + ML Kit based anti-cheat controller
  widgets/          Shared UI (result breakdown, camera PIP, freeze overlay)
  pages/
    login_page.dart, student_dashboard_page.dart, exam_room_page.dart, public_results_page.dart
    admin/           Admin Dashboard shell + tabs/ + dialogs/ + exam_builder_page.dart
```
