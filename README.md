# ClassDesk — Student Roster

A React + Vite + Tailwind CSS + Firebase (Authentication & Firestore) app for teachers to manage their class student roster (add, view, edit, and delete students).

## Features
- Teacher registration (with **Confirm Password** validation) and login via Firebase Authentication
- Per-teacher isolated student lists stored in Firestore at `teachers/{uid}/students/{studentId}`
- Add, view, edit, and delete students with live Firestore updates
- Duplicate roll number prevention (case-insensitive and trimmed) scoped to each teacher's class, on both add and edit
- Search/filter by roll number, name, or email
- Graceful setup banner when `.env` has not been configured yet

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the dev server:
   ```bash
   npm run dev
   ```
3. On Day 3, create your Firebase project, enable **Email/Password Authentication** and **Cloud Firestore**, then copy `.env.example` to `.env` and fill in your Firebase web app values:
   ```bash
   cp .env.example .env
   ```

## Suggested Firestore Security Rules
```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /teachers/{teacherId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == teacherId;
    }
  }
}
```
