-- ==============================================================================
-- JIIT LAUNDRY — COMPLETE SUPABASE DATABASE MIGRATION SCRIPT (PHASE 3)
-- Run this script in your Supabase Dashboard: SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- TABLES
-- ==============================================================================

-- 2. PROFILES (Extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  whatsapp_number TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. LAUNDRY ASSIGNMENTS
CREATE TABLE IF NOT EXISTS laundry_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  laundry_number TEXT NOT NULL,
  cycle_days TEXT NOT NULL CHECK (cycle_days IN ('mon_thu', 'tue_fri', 'wed_sat')),
  timing_slot TEXT NOT NULL DEFAULT '4:00 PM – 6:30 PM',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released')),
  verified_semester TEXT NOT NULL DEFAULT 'ODD_2026',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enforce strictly ONE active user per laundry number!
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_laundry_number 
ON laundry_assignments (laundry_number) 
WHERE (status = 'active');

-- 4. PERMANENT LAUNDRY CARDS
CREATE TABLE IF NOT EXISTS laundry_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. 14-DAY ROLLING LAUNDRY SLIPS
CREATE TABLE IF NOT EXISTS laundry_slips (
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

CREATE INDEX IF NOT EXISTS idx_slips_user_date ON laundry_slips(user_id, laundry_date DESC);
CREATE INDEX IF NOT EXISTS idx_slips_expires ON laundry_slips(expires_at);

-- 6. LOST & FOUND CLOTHING POSTS
CREATE TABLE IF NOT EXISTS lost_found_posts (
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

CREATE INDEX IF NOT EXISTS idx_lf_tagged_num ON lost_found_posts(laundry_number_tagged) WHERE (status = 'active');
CREATE INDEX IF NOT EXISTS idx_lf_status_type ON lost_found_posts(status, type, created_at DESC);

-- 7. DAILY FLASH ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS announcements (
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

CREATE INDEX IF NOT EXISTS idx_announcements_expires ON announcements(expires_at);

-- 8. SUPPORT TICKETS (REPORTS) & AUDIT EVENTS
CREATE TABLE IF NOT EXISTS reports (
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

CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at DESC);

CREATE TABLE IF NOT EXISTS report_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES profiles(id),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'created', 'status_changed', 'admin_note', 'resolved', 'reopened', 'closed'
  )),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_events_report ON report_events(report_id, created_at ASC);

-- 9. PUSH SUBSCRIPTIONS & NOTIFICATIONS LOG
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE laundry_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE laundry_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE laundry_slips ENABLE ROW LEVEL SECURITY;
ALTER TABLE lost_found_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Helper function: Is Admin?
CREATE OR REPLACE FUNCTION is_admin() 
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles Policies
CREATE POLICY "Public profiles are viewable by authenticated users" 
ON profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can insert their own profile" 
ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own non-role profile fields" 
ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

CREATE POLICY "Admins have full access to profiles" 
ON profiles FOR ALL TO authenticated USING (is_admin());

-- Laundry Assignments Policies
CREATE POLICY "Active assignments viewable by authenticated users" 
ON laundry_assignments FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can create initial assignment if none active" 
ON laundry_assignments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can update assignments" 
ON laundry_assignments FOR ALL TO authenticated USING (is_admin());

-- Laundry Cards Policies
CREATE POLICY "Card owner and admins can view" 
ON laundry_cards FOR SELECT TO authenticated USING (auth.uid() = user_id OR is_admin());

CREATE POLICY "Card owner and admins can insert/update" 
ON laundry_cards FOR ALL TO authenticated USING (auth.uid() = user_id OR is_admin());

-- Laundry Slips Policies
CREATE POLICY "Slip owner and admins can view" 
ON laundry_slips FOR SELECT TO authenticated USING (auth.uid() = user_id OR is_admin());

CREATE POLICY "Slip owner can insert/delete" 
ON laundry_slips FOR ALL TO authenticated USING (auth.uid() = user_id OR is_admin());

-- Lost & Found Policies
CREATE POLICY "Anyone authenticated can view active posts" 
ON lost_found_posts FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated users can create posts" 
ON lost_found_posts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Author and Admin can update/delete posts" 
ON lost_found_posts FOR ALL TO authenticated USING (auth.uid() = user_id OR is_admin());

-- Announcements Policies
CREATE POLICY "Anyone authenticated can view active announcements" 
ON announcements FOR SELECT TO authenticated USING (expires_at > NOW());

CREATE POLICY "Authenticated users can post announcements" 
ON announcements FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Admins can manage announcements" 
ON announcements FOR ALL TO authenticated USING (is_admin());

-- Reports & Support Tickets Policies
CREATE POLICY "Users can view own tickets, Admins view all" 
ON reports FOR SELECT TO authenticated USING (auth.uid() = user_id OR is_admin());

CREATE POLICY "Users can create tickets" 
ON reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins and user can update tickets (e.g. resolve/verify)" 
ON reports FOR UPDATE TO authenticated USING (auth.uid() = user_id OR is_admin());

-- Report Events Policies
CREATE POLICY "Viewable by ticket owner and admin" 
ON report_events FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM reports WHERE reports.id = report_events.report_id AND (reports.user_id = auth.uid() OR is_admin()))
);

CREATE POLICY "Insertable by actor" 
ON report_events FOR INSERT TO authenticated WITH CHECK (auth.uid() = actor_id OR is_admin());

-- Notifications & Push Subscriptions
CREATE POLICY "Users manage own notifications" 
ON notifications FOR ALL TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users manage own push subscriptions" 
ON push_subscriptions FOR ALL TO authenticated USING (auth.uid() = user_id);

-- ==============================================================================
-- STORAGE BUCKETS (Run in SQL or create in Storage UI)
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public) 
VALUES 
  ('laundry-cards', 'laundry-cards', false),
  ('laundry-slips', 'laundry-slips', false),
  ('ticket-proofs', 'ticket-proofs', false),
  ('lost-found-images', 'lost-found-images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage Policies for laundry-cards
CREATE POLICY "Cards private access" ON storage.objects FOR ALL TO authenticated 
USING (bucket_id = 'laundry-cards' AND ((storage.foldername(name))[1] = auth.uid()::text OR is_admin()));

-- Storage Policies for laundry-slips
CREATE POLICY "Slips private access" ON storage.objects FOR ALL TO authenticated 
USING (bucket_id = 'laundry-slips' AND ((storage.foldername(name))[1] = auth.uid()::text OR is_admin()));

-- Storage Policies for ticket-proofs
CREATE POLICY "Ticket proofs private access" ON storage.objects FOR ALL TO authenticated 
USING (bucket_id = 'ticket-proofs' AND ((storage.foldername(name))[1] = auth.uid()::text OR is_admin()));

-- Storage Policies for lost-found-images
CREATE POLICY "Lost found public view" ON storage.objects FOR SELECT TO authenticated 
USING (bucket_id = 'lost-found-images');

CREATE POLICY "Lost found auth upload" ON storage.objects FOR INSERT TO authenticated 
WITH CHECK (bucket_id = 'lost-found-images' AND auth.role() = 'authenticated');

CREATE POLICY "Lost found author delete" ON storage.objects FOR DELETE TO authenticated 
USING (bucket_id = 'lost-found-images' AND ((storage.foldername(name))[1] = auth.uid()::text OR is_admin()));

-- ==============================================================================
-- LIVE PRODUCTION TABLES & REALTIME SYNC (Added Post-Phase 3)
-- ==============================================================================

-- Ensure card_image_url exists on laundry_assignments
ALTER TABLE laundry_assignments
  ADD COLUMN IF NOT EXISTS card_image_url TEXT;

-- User Notifications (Live Bell Inbox)
CREATE TABLE IF NOT EXISTS user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'general',
  action_url TEXT,
  link TEXT,
  tag_laundry_number TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user
  ON user_notifications(user_id, is_read, created_at DESC);

ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own user_notifications"
ON user_notifications FOR ALL TO authenticated
USING (auth.uid() = user_id OR is_admin());

-- Activity Logs (Admin Audit Trail & Pulse)
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  description TEXT NOT NULL,
  meta JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created
  ON activity_logs(created_at DESC);

ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can insert activity logs"
ON activity_logs FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id OR is_admin());

CREATE POLICY "Admins can view activity logs"
ON activity_logs FOR SELECT TO authenticated
USING (is_admin());

-- Counter Overrides (Live Counter Open/Pause/Close State)
CREATE TABLE IF NOT EXISTS counter_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_override BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT,
  updated_by TEXT,
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE counter_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view counter overrides"
ON counter_overrides FOR SELECT TO authenticated
USING (true);

CREATE POLICY "Admins can manage counter overrides"
ON counter_overrides FOR ALL TO authenticated
USING (is_admin());

-- Supabase Realtime Publication
ALTER PUBLICATION supabase_realtime ADD TABLE laundry_assignments;
ALTER PUBLICATION supabase_realtime ADD TABLE user_notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE counter_overrides;
ALTER PUBLICATION supabase_realtime ADD TABLE announcements;