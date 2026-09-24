# JIIT Laundry — Technical Architecture & Data Contracts (Phase 1)

## 1. Directory Structure (Next.js App Router)
```text
D:\Projects BTech\jiit-laundry\
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── onboarding/page.tsx
│   │   └── auth/callback/route.ts
│   ├── (student)/
│   │   ├── layout.tsx             # Locked header + Notification drawer + Bottom dock
│   │   ├── record/page.tsx        # Tab 1: Noticeboard, Hero Timer, Card, 14-day slips
│   │   ├── lost-found/page.tsx    # Tab 2: Clothing board + Smart Tag matching
│   │   ├── community/page.tsx     # Tab 3: Numerical student directory + WhatsApp
│   │   ├── profile/
│   │   │   ├── page.tsx           # Tab 4: Student identity & preferences
│   │   │   └── tickets/page.tsx   # Dedicated support ticket tracker
│   │   └── page.tsx               # Redirects to /record
│   ├── (admin)/
│   │   └── admin/
│   │       ├── layout.tsx         # Admin sidebar & header
│   │       ├── dashboard/page.tsx # Tab 1: Operational metrics
│   │       ├── tickets/page.tsx   # Tab 2: Queue & 1-click actions
│   │       ├── students/page.tsx  # Tab 3: Student manager & 6 actions
│   │       ├── broadcast/page.tsx # Tab 4: Notice composer & push
│   │       └── system/page.tsx    # Tab 5: Storage health & purge
│   ├── api/
│   │   ├── cron/
│   │   │   ├── daily-purge/route.ts   # 14-day slip & notice midnight cleanup
│   │   │   └── reminders/route.ts     # 2:00 PM laundry day push alerts
│   │   └── web-push/route.ts          # Push notification dispatcher
│   ├── globals.css                # Mint & dark slate color tokens
│   └── layout.tsx                 # Root layout (Plus Jakarta Sans font)
├── components/
│   ├── ui/                        # Buttons, Dialogs, Drawers, Badges, Tabs
│   ├── shell/                     # LockedHeader, BottomNav, NotificationDrawer
│   ├── record/                    # LaundryCardFlip, HeroTimer, SlipUploader, SlipsList
│   ├── lost-found/                # PostCard, CreatePostModal, SmartMatchBanner
│   └── admin/                     # SplitTicketViewer, StorageMeter, ActionModals
├── lib/
│   ├── supabase/
│   │   ├── client.ts              # Browser Supabase client
│   │   ├── server.ts              # Server Actions / SSR Supabase client
│   │   └── middleware.ts          # Auth & Admin role guard
│   ├── utils/
│   │   ├── image-compression.ts   # Client-side compressor (<100KB in 0.2s)
│   │   └── formatters.ts          # Dates, timers, and phone masking
│   └── push/
│       └── push-service.ts        # Web Push API subscriptions
├── public/
│   ├── logo.png                   # Official duotone mint & white logo
│   ├── manifest.json              # PWA manifest
│   └── sw.js                      # Service Worker for push alerts
├── middleware.ts                  # Domain lock (@mail.jiit.ac.in) & Admin guard
├── tailwind.config.ts             # Exact color tokens from logo
├── PRODUCT_SPEC.md                # Phase 0 Source of Truth
└── ARCHITECTURE.md               # Phase 1 Technical Source of Truth
```

## 2. Supabase SQL Database Schema

```sql
-- 1. PROFILES (Extends auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  whatsapp_number TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. LAUNDRY ASSIGNMENTS
CREATE TABLE laundry_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  laundry_number TEXT NOT NULL,
  cycle_days TEXT NOT NULL CHECK (cycle_days IN ('mon_thu', 'tue_fri', 'wed_sat')),
  timing_slot TEXT NOT NULL DEFAULT '4:00 PM – 6:30 PM',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released')),
  verified_semester TEXT NOT NULL DEFAULT 'ODD_2026',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- STRICT CONSTRAINT: Only ONE active assignment can exist per laundry number!
CREATE UNIQUE INDEX unique_active_laundry_number 
ON laundry_assignments (laundry_number) 
WHERE (status = 'active');

-- 3. PERMANENT LAUNDRY CARDS
CREATE TABLE laundry_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. 14-DAY ROLLING LAUNDRY SLIPS
CREATE TABLE laundry_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  laundry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  slip_label TEXT NOT NULL DEFAULT 'Main Slip',
  item_notes TEXT,
  file_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days'),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. LOST & FOUND CLOTHING POSTS
CREATE TABLE lost_found_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_whatsapp TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
  title TEXT NOT NULL,
  laundry_number_tagged TEXT,
  description TEXT NOT NULL,
  image_url TEXT,
  storage_path TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- 6. DAILY FLASH ANNOUNCEMENTS
CREATE TABLE announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_urgent BOOLEAN NOT NULL DEFAULT FALSE,
  upvotes_count INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_DATE + TIME '23:59:59')
);

-- 7. SUPPORT TICKETS & AUDIT EVENTS
CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN (
    'laundry_number_conflict', 
    'cycle_change_request', 
    'upload_glitch', 
    'lost_found_dispute', 
    'general_inquiry'
  )),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  proof_image_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'resolved', 'closed')),
  assigned_admin_id UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE report_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES profiles(id),
  event_type TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. PUSH SUBSCRIPTIONS & NOTIFICATIONS LOG
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 3. Supabase Storage Buckets
1. **`laundry-cards`** (Private Bucket): Read/Write restricted to `auth.uid() = user_id` and Admins.
2. **`laundry-slips`** (Private Bucket): Read/Write restricted to `auth.uid() = user_id` and Admins.
3. **`ticket-proofs`** (Private Bucket): Read/Write restricted to `auth.uid() = user_id` and Admins.
4. **`lost-found-images`** (Public-Read Bucket): Authenticated upload, public read, delete restricted to author and Admins.
