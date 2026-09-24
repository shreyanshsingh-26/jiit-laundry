# 🧺 JIIT Laundry — Master Implementation Plan

A comprehensive, step-by-step technical blueprint for building the **JIIT Student Laundry Community & Management PWA** and **Admin Support System**.

---

## 📌 Project Overview & Confirmed Decisions

| Decision Area | Final Agreed Specification |
| :--- | :--- |
| **Workspace Directory** | `D:\Projects BTech\jiit-laundry` (or `D:\jiit-laundry`) on `D:` Drive (113+ GB free). |
| **Authentication & Access** | **Google OAuth**: Strictly limited to `@mail.jiit.ac.in` (assigns `role = 'student'`).<br>• **Admin Whitelist**: Your personal Gmail (`ADMIN_EMAILS`) automatically receives `role = 'admin'` with full access to `/admin`. Non-JIIT, non-whitelisted emails are rejected. |
| **Build Methodology** | **Strict Vertical Slice**: Every feature is developed and verified completely through: `Database Schema & RLS → Storage / Server Actions → UI & Components → Error & Empty States → Verification`. |
| **Two Interfaces in One Codebase** | 1. **Student PWA** (`/(student)`): Mobile-first, bottom navigation, touch-optimized, standalone PWA shell.<br>2. **Admin Portal** (`/(admin)/admin`): Desktop/tablet dashboard with student lookup, ticket queue, and assignment override tools. Server middleware hard-blocks non-admins. |
| **Storage & Free Tier Safety** | **100% Free Tier Guaranteed** (< 260 MB used of 1,000 MB free quota):<br>• Client-side compression (< 100 KB WebP/JPEG) runs directly on the student's phone before upload.<br>• Cards (permanent) + Slips (14-day rolling auto-cleanup) + Lost & Found photos. |
| **Same-Day Slip Rule** | **Prompt Modal (Option B)**: If a student uploads a second slip on the same day, prompt: `[Replace Existing Slip]` or `[Add as Additional Slip]`. |
| **Lost & Found in V1** | **Includes 1 Photo per post** (compressed client-side to < 100 KB). Automatically purges image from storage when post is marked `Resolved` or reaches 30-day expiry. |
| **Notifications** | **Two-Layer Delivery**: Cross-platform Web Push (Android + iOS 16.4+ Home Screen PWA) + Persistent In-App Notification Center (Bell icon with unread badge). |

---

## 📱 Mobile Notifications: Android & iOS Behavior in a PWA

To answer your specific question on how notifications work on phones:

```text
               Trigger Event (Laundry Day / Ticket Resolved / L&F Match)
                                       │
                     ┌─────────────────┴─────────────────┐
                     ▼                                   ▼
        【 Layer 1: In-App Center 】           【 Layer 2: Web Push API 】
        • Stored in `notifications` table       • Sent via Service Worker (`sw.js`)
        • Red badge dot on header bell 🔔        • OS-native lockscreen notifications 📲
        • 100% reliable on ANY browser
```

### 1. Android Phones (Chrome, Edge, Samsung Internet)
* **Experience**: Identical to an App Store app.
* Works straight out of the box.
* When the student visits the web app, a prompt asks: *"Allow JIIT Laundry to send notifications?"*.
* Once allowed, lock screen banners, sound, vibration, and push reminders trigger even when the browser is completely closed.

### 2. iPhones / iOS (Safari on iOS 16.4+)
* **Apple's Requirement**: Apple requires Web Push apps to be added to the Home Screen.
* **Student Onboarding Flow**:
  1. Student opens the link in Safari.
  2. The app shows an interactive 5-second banner: *"Tap [Share icon] → 'Add to Home Screen' for instant laundry alerts"*.
  3. Once opened from the Home Screen icon, iOS activates native Web Push permissions.
  4. Notifications appear on the iOS Lock Screen, Notification Center, and Apple Watch just like any native iOS app!

### 3. Failsafe: In-App Notification Center
* Even if a student accidentally mutes or denies OS push permissions, the **in-app bell icon** always shows unread ticket updates, resolution prompts, and laundry reminders the moment they open the app.

---

## 📦 Storage Math Breakdown (Zero Cost Guarantee)

| Asset Type | Count Estimate | Per-Image Size (Compressed) | Total Supabase Storage |
| :--- | :--- | :--- | :--- |
| **Permanent Laundry Cards** | 500 students | ~100 KB | **50 MB** |
| **14-Day Rolling Slips** | 500 students $\times$ 4 active slips | ~100 KB | **200 MB** |
| **Lost & Found Photos (V1)** | ~50 active posts | ~100 KB | **5 MB** |
| **Total Storage Required** | — | — | **~255 MB** |

> [!TIP]
> **Supabase Free Tier provides 1,000 MB (1 GB).** 
> You will be using only **~25% of the free quota**, meaning you will **never need to buy a paid Supabase subscription**. Old slips are purged automatically after 14 days, keeping storage permanently flat.

---

## 🎫 Admin-Student Support & Ticket Resolution Loop

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant DB as Supabase DB
    actor Admin
    
    Student->>DB: Submits Ticket (Category: # Conflict / Cycle Change / Upload Glitch / General)
    Note over DB: Status: PENDING | Event: TICKET_CREATED
    Admin->>DB: Opens Ticket in /admin
    alt Laundry # Conflict
        Admin->>DB: Clicks [Transfer # to Student] -> Updates assignment table
    else Cycle Change Request
        Admin->>DB: Clicks [Approve New Cycle] -> Updates cycle_days
    else General / Upload Glitch
        Admin->>DB: Adds explanatory note / resets upload window
    end
    Note over DB: Status: RESOLVED | Event: ADMIN_NOTE
    DB-->>Student: Push & In-App Notification: "Admin resolved your ticket"
    alt Student Clicks "Yes, Solved"
        Student->>DB: Confirms resolution -> Status: CLOSED
    else Student Clicks "No, Still an Issue"
        Student->>DB: Submits reason -> Status: UNDER_REVIEW (Reopened)
        DB-->>Admin: Alert: "Ticket reopened by student"
    end
```

---

## 🗺️ Phased Build Roadmap (8 Vertical-Slice Milestones)

### Milestone 1: Foundation & Setup
* **Workspace Setup**: Initialize Next.js 14/15 App Router with TypeScript & Tailwind CSS in `D:\jiit-laundry`.
* **Supabase Project Configuration**: Complete guided setup of free Supabase project, API keys in `.env.local`.
* **Database & RLS Engine**:
  * Execute initial migration SQL: `profiles`, `laundry_assignments`, `laundry_cards`, `laundry_slips`, `lost_found_posts`, `reports`, `report_events`, `notifications`, `push_subscriptions`.
  * Multi-tenant RLS policies (students only see their private data; admin has system-wide access).
  * Storage buckets: `laundry-cards` (private), `laundry-slips` (private), `lost-found-images` (public-read).
* **Google OAuth & Role Barrier**: `@mail.jiit.ac.in` domain restriction + Personal Gmail Admin whitelist.

### Milestone 2: Student Identity & Onboarding
* 5-Step Mobile Onboarding:
  1. Name confirmation
  2. WhatsApp number
  3. Laundry number (strictly validated for uniqueness against active assignments)
  4. Laundry cycle selection (`Mon+Thu` / `Tue+Fri` / `Wed+Sat` with timing `4:00 PM – 6:30 PM`)
  5. Confirmation & launch.
* Profile Page: Display assignment, editable WhatsApp number, immutable laundry number, links to Help & Rules.

### Milestone 3: Laundry Records (Card & Slips)
* **Client-Side Compression Pipeline**: Custom lightweight compressor hook (`browser-image-compression` or canvas).
* **Laundry Card**: Upload, replace, preview, download, delete.
* **Laundry Slips**:
  * Upload with **Option B Same-Day Prompt Modal** (Replace vs. Keep Both).
  * 14-day rolling slip gallery.
  * Printable/Downloadable **A4 Laundry Book view**.

### Milestone 4: Community Directory
* Searchable student directory (by name or laundry number).
* Filter by cycle (`Mon+Thu`, `Tue+Fri`, `Wed+Sat`).
* Direct **"Contact on WhatsApp"** deep-link button (`https://wa.me/...`).

### Milestone 5: Lost & Found (with V1 Photos)
* Filterable feed: `[ Lost ]` and `[ Found ]`.
* Create post form with title, description, category, and **1 optional compressed photo**.
* **Smart Laundry Number Matching**: If someone posts a found item with a laundry number, system notifies the assigned student immediately.
* WhatsApp contact button for claiming items.
* Mark as `Resolved` (purges uploaded photo from storage).

### Milestone 6: Support System & Admin Portal
* **Student Side (`/profile/help`)**:
  * New Ticket Sheet (Categories: Laundry # Conflict with photo upload, Cycle change, Upload glitch, General).
  * My Tickets timeline with live status badges.
  * Interactive Resolution Verification (`Yes, Solved` $\rightarrow$ Closed, `No` $\rightarrow$ Reopened with reason).
* **Admin Portal (`/admin`)**:
  * Route-level security middleware.
  * Live ticket queue with category filters.
  * 1-Click action buttons: `Transfer Laundry #`, `Change Cycle`, `Add Note`, `Mark Resolved`.
  * Student lookup directory with complete assignment history.

### Milestone 7: Automation & Push Notifications
* Web Push Service Worker registration (`sw.js`) + permission request prompt.
* Notification scheduler (Morning laundry alert at 8:30 AM + Smart 5:30 PM slip reminder if not yet uploaded).
* Ticket status push notifications.
* Automated 14-day slip storage cleanup cron.

### Milestone 8: PWA Polish & Launch
* PWA `manifest.json`, high-res icons, splash screens, `Add to Home Screen` prompt for iOS.
* Full persona-based end-to-end testing (Student A, Student B, Admin).
* Production deployment to Vercel.

---

## 🚀 Immediate Next Steps

1. **Create the Project Directory on D: Drive**:
   * Initialize `D:\jiit-laundry` (or `D:\Projects BTech\jiit-laundry`).
2. **Draft Core Specifications**:
   * Create `PRODUCT_SPEC.md` and `ARCHITECTURE.md` directly inside the project directory.
3. **Step-by-Step Supabase Setup**:
   * Guide you through creating the free project on Supabase and provide the unified SQL script for tables, storage, and RLS policies.
