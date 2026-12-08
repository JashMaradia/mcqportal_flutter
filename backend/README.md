# Secure Online Examination System

A comprehensive, full-stack online examination platform featuring robust live proctoring, scheduling, role-based access control, and department management. Designed to provide secure remote testing environments for educational institutions.

## ✨ Key Features

### 👨‍💼 Admin Features
* **Comprehensive Dashboard:** View live metrics, active exams, and overall system health.
* **Exam Management:** Create, schedule, edit, and monitor exams. Configure negative marking, test duration, and question/option shuffling.
* **Proctoring Engine:** Configure per-exam proctoring rules. Take interval-based webcam snapshots and log tab-switching/obstruction violations.
* **Result Tracking:** View student scores, correct/wrong counts, and export result sheets (PDF/Excel) with detailed analytics.
* **Department & Access Control:** Restrict exam access by department. Set automated enabling/disabling schedules for department login times.
* **Student Moderation:** Block/unblock students securely. Manage user profiles.

### 🎓 Student Features
* **Secure Testing Environment:** Prevents unauthorized navigation with window-blur and visibility-change detection.
* **Live Exam Interface:** Clean, distraction-free test-taking interface with live timers.
* **Auto-Submission:** Exams are automatically submitted and locked exactly when the time expires.
* **Instant Feedback:** View scores and performance summaries immediately after completion (if allowed by admin).

## 🛠 Tech Stack
* **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Framer Motion, Vite
* **Backend:** Node.js, Express, TypeScript, ESBuild
* **Database:** MongoDB (via Mongoose)
* **Storage (Proctoring):** Cloudinary API (for snapshot storage)
* **Authentication:** JWT (JSON Web Tokens)

## 🚀 Getting Started

### Prerequisites
* Node.js 18+ installed
* A MongoDB cluster (Atlas or local)
* A Cloudinary account (for storing proctoring webcam snapshots)

### Environment Variables
Create a `.env` file in the root directory and add the following keys (see `.env.example`):
```env
MONGODB_URI="your_mongodb_connection_string"
JWT_SECRET="your_jwt_secret_key"

# Cloudinary Setup for Proctoring Snapshots
CLOUDINARY_CLOUD_NAME="your_cloud_name"
CLOUDINARY_API_KEY="your_api_key"
CLOUDINARY_API_SECRET="your_api_secret"

# Feature Flags
PROCTORING_ENABLED=true
```

### Installation

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```
   The application will run concurrently with the Vite frontend and Express backend on `http://localhost:3000`.

3. Production Build:
   ```bash
   npm run build
   npm run start
   ```

## 🔐 Default Credentials

There are no built-in admin logins when MongoDB is connected: sign in with an
admin account stored in the database, and create further admins from the
Admins tab.

*(Note: In a pure local-preview environment without MongoDB configured, the system uses an in-memory data store with demo accounts defined in `server.ts`. Those demo accounts are rejected whenever MongoDB is connected.)*

## 📖 Usage Guide

### 1. Department Setup
Before students can take exams, their department needs to be active. Go to the **Departments** tab in the Admin Dashboard. You can manually toggle a department's access or set an **Auto Schedule** to restrict login capability precisely to test times.

### 2. Creating an Exam
Navigate to the **Exams** tab and click **Create Exam**. Add exam details, duration, marks, and then add questions.

### 3. Enabling Proctoring
While editing an exam, you can configure proctoring settings. Add student enrollment numbers to target specific students, or configure the snapshot intervals and violation thresholds. The frontend will automatically request webcam permissions from those students.

### 4. Viewing Results
Once an exam is finished, head to the **Results** tab. You can view individual student breakdowns (clicked options vs correct options) and delete unwanted attempts.

---
*Built with React and Node.js for modern web ecosystems.*
