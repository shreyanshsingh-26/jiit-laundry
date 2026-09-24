# 🧺 JIIT Laundry — Project Specification & Master Decisions Log

> **Source of Truth**: Compiled directly from comprehensive design sessions (Antigravity Session `6c526251-4ec3-41de-ba67-569a6b43ffd2`).
> **Repository**: [jiit-laundry](https://github.com/shreyanshsingh-26/jiit-laundry.git) | **Root Path**: `D:\Projects BTech\jiit-laundry`

---

## 1. Executive Summary & Core Objective
**JIIT Laundry** is a specialized, mobile-first Progressive Web App (PWA) tailored for Jaypee Institute of Information Technology (JIIT) hostel students, coupled with a dedicated Admin Control Portal for wardens/supervisors.

### Core Problems Solved:
1. **Lost Slips & Physical Tokens**: Eliminates lost paper laundry slips and tokens via a 14-day digital rolling slip gallery and permanent digital laundry cards.
2. **Cycle Confusion & Notification Failures**: Dynamic reminders for cycle days (`Mon+Thu`, `Tue+Fri`, `Wed+Sat`) during pickup/drop windows (`4:00 PM – 6:30 PM`).
3. **Lost & Found Chaos**: Dedicated campus clothing feed with smart laundry number matching to immediately tag and notify owners.
4. **Disputes & Number Conflicts**: End-to-end admin ticket resolution system with verification loop (Student confirms `Solved` or reopens `Under Review`).
5. **Zero Infrastructure Cost**: Designed to operate permanently within Supabase Free Tier quotas (<260 MB used of 1,000 MB) via client-side image compression.

---

## 2. Authentication & Access Barrier

| Role | Target Route | Auth Method | Access Rules |
| :--- | :--- | :--- | :--- |
| **Student** | `/(student)` | Google OAuth | Strictly restricted to `@mail.jiit.ac.in` domain. Assigns `role = 'student'`. Non-JIIT domains rejected. |
| **Admin** | `/(admin)/admin` | Google OAuth | Specific personal Gmail addresses in whitelist (`ADMIN_EMAILS`). Assigns `role = 'admin'`. Server middleware hard-blocks non-admins. |

---

## 3. Storage Architecture: 100% Free-Tier Guarantee

* **Supabase Free Limit**: 1,000 MB (1 GB).
* **Target Usage**: ~255 MB across 500 active hostel students (<26% of free limit).
* **Client-Side Compression**: Runs directly on student device in browser/PWA before upload:
  - Max dimension: 1200px
  - Format: WebP / JPEG (80% quality)
  - Result: ~100 KB per photo (98% reduction from 5-8 MB phone camera files)
  - Fast uploads even on weak hostel Wi-Fi.

### Storage Buckets & Retention Rules:
1. **`laundry-cards`** (Private): Permanent student laundry card photos (~50 MB total).
2. **`laundry-slips`** (Private): 14-day rolling retention. Automated cron purges slips older than 14 days (~200 MB total).
3. **`lost-found-images`** (Public-read): 1 optional compressed photo per post. Purged automatically when post is marked `Resolved` or reaches 30 days (~5 MB total).

---

## 4. Student PWA Specifications

### Onboarding Flow (5 Steps):
1. Confirm student name (prefilled from Google Auth).
2. Enter active WhatsApp number.
3. Enter unique Laundry Number (validated in real-time against active assignments).
4. Select Laundry Cycle (`Mon+Thu`, `Tue+Fri`, or `Wed+Sat` with `4:00 PM – 6:30 PM` schedule).
5. Confirmation & dashboard launch.

### Student Navigation Tabs:
* **Tab 1: Home / Dashboard**:
  - Live Laundry Status & Next Laundry Day Countdown Timer.
  - Flash Noticeboard (High-priority admin announcements with dismissal state).
  - Digital Laundry Card Card: Actions to **Replace**, **Download**, and **Share via WhatsApp**:
    > *"Here is my JIIT Laundry Card (verified on JIIT Laundry) — Laundry No: [X], Name: [Y], Cycle: [Z]"*
  - Today's Upload Quick-Action.
* **Tab 2: Records & Slips**:
  - 14-day rolling slip carousel / vertical clean non-laggy list.
  - Upload slip action with **Option B Same-Day Modal**: Prompts `[Replace Existing Slip]` or `[Add as Additional Slip]` if student uploads twice in one day.
  - Downloadable / Printable A4 Laundry Book view.
* **Tab 3: Community Directory**:
  - Directory of students arranged by Laundry Number or searchable by Name.
  - Cycle filter (`Mon+Thu`, `Tue+Fri`, `Wed+Sat`).
  - Direct WhatsApp deep-link button (`https://wa.me/...`) for peer coordination.
* **Tab 4: Lost & Found**:
  - Toggle between `[Lost]` and `[Found]`.
  - Simple 4-field post creation:
    1. What did you lose/find? (Clothing description)
    2. Laundry number (if visible on tag/token)
    3. Brand / distinguishing marks
    4. Cloth photo (optional, compressed <100 KB)
  - **Smart Laundry Matching**: Posts with an assigned laundry number trigger instant notification to the assigned student.
* **Header / Profile & Drawer**:
  - Notification Center (slide-over drawer with left close button & unread bell badge).
  - Profile details, editable WhatsApp number, immutable Laundry number.
  - Support & Help center (`/profile/help`).

---

## 5. Admin Portal Specifications (`/admin`)

* **Tab 1: Ticket Queue (`/admin/tickets`)**:
  - Live queue categorized by `Laundry # Conflict`, `Cycle Change Request`, `Upload Glitch`, and `General`.
  - 1-Click quick actions: `[Transfer Laundry #]`, `[Approve Cycle Change]`, `[Add Note]`, `[Mark Resolved]`.
* **Tab 2: Student Directory (`/admin/students`)**:
  - Complete list sorted by Laundry Number with cycle, room, WhatsApp, and assignment history.
  - Number release and reassignment tools.
* **Tab 3: Flash Noticeboard & Announcements (`/admin/announcements`)**:
  - Post urgent banners with priority level (Info, Warning, High Alert).
  - Schedule auto-expiration.
* **Tab 4: Bulk Tools (`/admin/tools`)**:
  - CSV upload for semester rollover.
  - Bulk cycle assignments.
* **Tab 5: Storage Health & Semester Automation (`/admin/system`)**:
  - Visual storage meter (<1 GB Supabase limit monitoring).
  - Purge expired slips / orphaned files.
  - Difference between **Release Number** (frees laundry number for new student) and **Delete Account** (wipes student profile).

---

## 6. Support & Ticket Resolution Loop

```text
[Student submits ticket] 
       │
       ▼
Status: PENDING
       │
       ▼
[Admin reviews in /admin & executes action]
       │
       ▼
Status: RESOLVED (triggers Push & In-App Notification)
       │
   ┌───┴───────────────────────────────┐
   ▼                                   ▼
Student clicks "Yes, Solved"      Student clicks "No, Still an Issue"
   │                                   │
   ▼                                   ▼
Status: CLOSED                    Status: UNDER_REVIEW (Reopened with reason)
```

---

## 7. Design System & Visual Identity

* **Theme**: Soft, balanced Matte Obsidian & Electric Mint-Teal (Calibrated to prevent eye fatigue).
* **Color Palette**:
  - **Background**: `#0D1319` (Deep Matte Obsidian)
  - **Surface / Cards**: `#141D26` (Muted Dark Slate)
  - **Borders / Separators**: `#202D3B` (Subtle Slate Border)
  - **Accent / Primary**: `#2DD4BF` (Clean Mint-Teal)
  - **Text Primary**: `#F8FAFC` (Off-white / Slate-50)
  - **Text Muted**: `#94A3B8` (Slate-400)
  - **Warning / Alert**: `#F59E0B` (Amber) / `#EF4444` (Rose-Red)
* **Logo Asset**: Duotone mesh basket with glossy mint soap bubbles (stored at [public/logo.png](file:///d:/Projects%20BTech/jiit-laundry/public/logo.png)).

---

## 8. Database Schema Overview

1. `profiles`: `id (uuid, PK)`, `email`, `full_name`, `phone_wa`, `role ('student' | 'admin')`, `avatar_url`, `created_at`.
2. `laundry_assignments`: `id`, `user_id (FK)`, `laundry_number (unique)`, `cycle_days ('Mon+Thu' | 'Tue+Fri' | 'Wed+Sat')`, `cycle_slot ('4:00 PM - 6:30 PM')`, `status ('active' | 'released')`.
3. `laundry_cards`: `id`, `user_id (FK)`, `storage_path`, `uploaded_at`, `updated_at`.
4. `laundry_slips`: `id`, `user_id (FK)`, `slip_date`, `storage_path`, `thumbnail_path`, `notes`, `created_at` (14-day TTL).
5. `lost_found_posts`: `id`, `author_id (FK)`, `type ('lost' | 'found')`, `item_title`, `description`, `laundry_number_tag`, `storage_path`, `status ('open' | 'resolved')`, `created_at`.
6. `tickets`: `id`, `student_id (FK)`, `category ('conflict' | 'cycle_change' | 'glitch' | 'general')`, `subject`, `description`, `attachment_path`, `status ('pending' | 'resolved' | 'closed' | 'under_review')`, `created_at`.
7. `ticket_events`: `id`, `ticket_id (FK)`, `actor_id (FK)`, `event_type`, `note`, `created_at`.
8. `announcements`: `id`, `title`, `content`, `priority ('info' | 'warning' | 'alert')`, `is_active`, `expires_at`, `created_at`.
9. `notifications`: `id`, `user_id (FK)`, `title`, `message`, `type`, `read`, `action_url`, `created_at`.
10. `push_subscriptions`: `id`, `user_id (FK)`, `endpoint`, `keys`, `created_at`.

---

## 9. Phased Milestone Roadmap

- [x] **Milestone 0**: Feature definition, UI/UX architecture, Logo selection & interactive build plan.
- [x] **Milestone 1.1**: Next.js 15 project initialization, Git repository connection, Workspace configuration.
- [ ] **Milestone 1.2**: Supabase project connection (`.env.local`), database migration SQL with multi-tenant RLS, and storage bucket configuration.
- [ ] **Milestone 1.3**: Google OAuth domain restriction (`@mail.jiit.ac.in`) & Admin Whitelist middleware.
- [ ] **Milestone 2**: Student Onboarding flow & Profile Drawer.
- [ ] **Milestone 3**: Laundry Records (Client-side compressor, Card, Slips carousel & Option B prompt).
- [ ] **Milestone 4**: Community Directory & WhatsApp integration.
- [ ] **Milestone 5**: Lost & Found feed with Smart Number Matching.
- [ ] **Milestone 6**: Admin Portal & Support Ticket Resolution Loop.
- [ ] **Milestone 7**: Web Push Notifications & 14-day Auto-cleanup Automation.
- [ ] **Milestone 8**: PWA Manifest, iOS Add to Home Screen prompt & Vercel deployment.
