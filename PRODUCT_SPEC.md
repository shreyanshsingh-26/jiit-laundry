# JIIT Laundry — Product Specification (Phase 0)

## 1. Project Overview & Scope
* **Application**: JIIT Laundry Web PWA & Management Platform
* **Target Audience**: Hostellers living in Jaypee Institute of Information Technology (JIIT) hostels (Sector 62 / Sector 128) and laundry administration/wardens.
* **Core Problem Solved**: Eliminates lost/misplaced clothing, long queues at the basement counter, chaotic physical slip tracking, duplicate laundry numbers, and phone number scraping.
* **Target Workspace**: `D:\Projects BTech\jiit-laundry`

## 2. Design System & Visual Palette (Sampled from Official Logo)
* **Design Identity**: Clean Mint-Teal, Linen White, and Deep Matte Charcoal.
* **Canvas Background**: `#0D1319` (Deep Charcoal Slate — matches the logo squircle).
* **Card Surfaces**: `#141D26` (Matte Slate — elevated cards and sheets).
* **Card Borders**: `#202D3B` (Subtle 1px Slate border).
* **Primary Brand Accent**: `#2DD4BF` (Fresh Mint-Cyan — active tabs, buttons, countdown timers).
* **Secondary Accent**: `#0D9488` (Seafoam Teal — borders, active pills).
* **Primary Headings**: `#F8FAFC` (Crisp Linen White — titles, student names, laundry token).
* **Secondary / Muted Text**: `#94A3B8` (Cool Slate — timestamps, subtitles, inactive tabs).
* **Semantic Status Colors**:
  - Live / Counter Open / Resolved: `#10B981` (Mint Green)
  - Urgent Notice / Waiting / Warning: `#F59E0B` (Warm Amber)
  - Closed / Danger / Unread Alert: `#EF4444` (Coral Red)
* **Typography**: Plus Jakarta Sans / Inter (Clean numeric differentiation between `#1247` and `#1241`).

## 3. Persistent Navigation & App Shell
* **Central Locked Header (`sticky top-0 z-50 backdrop-blur-md bg-[#0D1319]/90`)**:
  - Left: `[🧺 JIIT Laundry]` (Tapping routes to Home/Record tab).
  - Right: `[⚠️ Report Issue]` (Amber outline pill button — opens quick ticket modal).
  - Right: `[🔔 (Badge)]` (Bell icon with glowing red badge counter — opens Notification Center drawer).
  - Right: `[👤]` (Student avatar — routes to Profile tab).
* **Notification Center Drawer**:
  - Top layout: Left `[✕ Close]`, Center `🔔 Notifications (X Unread)`, Right `[✓ Mark All Read]`.
  - Drag handle bar underneath header.
  - Vertical scroll feed for 2:00 PM alerts, urgent notices, smart tag matches, and ticket updates.
* **Bottom Navigation Dock (4 Tabs on Phones & Laptops)**:
  - `[🧺 Record]`, `[🔍 Lost & Found]`, `[👥 Community]`, `[👤 Profile]`

## 4. Student User Experience (4 Tabs)

### Tab 1: Record (Home)
* **Crowdsourced Daily Flash Noticeboard**:
  - High-visibility amber banner at the top of the feed.
  - Notice title, 140-char description, author tag (`Posted by Admin` or `Student Name (#Num)`).
  - Interactive `[👍 Verified by X students]` upvote counter.
  - Hard auto-deletion at 11:59:59 PM of the same calendar day.
  - `[➕ Post Notice]` opens bottom sheet with Urgent Alert checkbox (broadcasts lockscreen push).
* **Dynamic Hero Status Card**:
  - State 1 (Before 4 PM on laundry day): ⏱️ Live countdown timer to 4:00 PM + `[📸 Snap & Upload Today's Slip]`.
  - State 2 (4:00 – 6:30 PM): 🟢 *"Counter Open Now (Closes in X hrs)"*.
  - State 3 (Non-laundry day): ⏳ Live countdown to next upcoming slot (e.g. *"In 2 days, 14 hrs"*).
* **Permanent Digital Laundry Card**:
  - Default card preview with Student Name, Room/Wing, Laundry `#1247`, and Cycle.
  - **Worker View**: Tapping flips into a full-screen matte card with massive `#1247` text for workers.
  - Pinch-to-zoom support for fine physical stamps.
  - 3 Card Actions:
    1. `[✏️ Replace Card]`
    2. `[📥 Download Card]` (offline gallery save)
    3. `[📤 Share Card]` (via Web Share API with multi-line formatted text: Laundry #, Name, Cycle).
* **14-Day Rolling Slips Book**:
  - Pre-submission dirty clothes item log snapped in room before drop-off.
  - Zero-lag vertical clean scroll. Tapping opens pinch-to-zoom modal for delivery cross-checking.
  - **Option B Same-Day Modal**: Prompts `[Replace Today's Slip]` vs `[Add as Additional Slip]`.
  - `[📄 Download Consolidated A4 Laundry Log]` button.

### Tab 2: Lost & Found (Clothing Only)
* **Scope**: Strictly clothing items.
* **Top Action Bar**: Live search bar, `[➕ Post Lost / Found]`, and `[📁 My Posts]`.
* **Filter Pills**: `[ All ]`, `[ Lost ]`, `[ Found ]`.
* **4-Field Clean Forms**:
  1. Item Name (e.g., *"Black Trackpants"*)
  2. Laundry Tag Number (e.g., `1247`)
  3. Brand / Description
  4. Photo (optional, compressed < 100 KB)
  - *(Note: Student's cycle is pulled automatically and shown in post header)*.
* **Smart Match Alert**: Instant lockscreen push alert and highlighted top banner if a found cloth tags user's laundry number.
* **WhatsApp Connect**: `[💬 Contact on WhatsApp]` opens WhatsApp with pre-filled text (no room #).
* **Storage Hygiene**: Tapping `[✅ Mark as Returned]` immediately deletes the image file from Supabase Storage. Inactive posts auto-archive after 21 days.

### Tab 3: Community Directory
* **Sorting Order**: **Ascending numerical order by Laundry Number** (`#001` ➔ `#0412` ➔ `#1247`).
* **Search**: Real-time filtering by number or student name.
* **Cycle Filters**: `[ All ]`, `[ Mon + Thu ]`, `[ Tue + Fri ]`, `[ Wed + Sat ]`.
* **Privacy Shield**: Raw phone numbers masked; opens pre-filled WhatsApp link:
  > *"Hi [Name]! Got your contact from JIIT Laundry directory. I am [My_Name] (Laundry #[Num], Cycle: [Cycle]). Wanted to connect regarding laundry issue/help."*
* **Performance**: Virtualized list rendering for zero lag across 500+ students.

### Tab 4: Profile & Settings
* Student Identity, locked laundry number, editable WhatsApp, 2:00 PM push alerts toggle, `[🎫 My Support Tickets]` link to `/profile/tickets`, official college laundry rules modal, and Danger Zone (`[Log Out]`, `[Release Laundry # & Delete Account]`).

## 5. Admin Command Center (`/admin`)
* **Access**: Server-side barrier via `middleware.ts` verifying `profiles.role = 'admin'`.
* **Tab 1: Dashboard**: Hosteller count, ticket metrics, unconfirmed reallocations, live activity feed.
* **Tab 2: Tickets Queue**: Split-screen viewer, photo proof inspection with zoom, 1-click laundry `#` transfer, cycle updates, and the 2-way student verification loop (`Resolved` ➔ `[Yes, Solved]` / `[No, Still Problem]`).
* **Tab 3: Student Directory & Manager**: Search students, plus 6 actions:
  1. 📜 View Uploaded Card & 14-Day Slips History
  2. 📅 Change Laundry Cycle
  3. ⚡ Reassign / Edit Laundry Number
  4. 💬 Chat on WhatsApp
  5. 🔓 Release Number (Make Vacant — keeps account, frees token)
  6. 🗑️ Delete Account (Hard purge from Auth & DB)
* **Tab 4: Broadcast Noticeboard**: Composer with lockscreen push alert toggle and active notices manager.
* **Tab 5: Storage Health & Semester Automation**: Live visual storage meter (Cards, Slips, Lost & Found photos), purge logs, semester deadlines (Aug 5 & Jan 31), and a `[⚡ Run Manual Purge Now]` button.

## 6. Storage & Lifecycle Guarantees
* Client-side compression (< 100 KB in 0.2s) ensures 0 MB wasted storage.
* Daily midnight cron deletes slips older than 14 days. Laundry cards are permanent.
* Total Supabase usage is permanently capped at `< 255 MB` of the 1,000 MB free tier.
