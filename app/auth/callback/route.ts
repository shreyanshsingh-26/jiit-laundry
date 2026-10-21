import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

const ADMIN_EMAILS = [
  'shreyxnshsingh@gmail.com',
  'jiitpool@gmail.com',
  'jiitlaundry.help@gmail.com',
];

// Test student accounts allowed to bypass domain check (treated as Students)
const TEST_STUDENT_EMAILS = [
  'kush.singh3470@gmail.com',
  'shreyansh.3470@gmail.com',
];

function isUserAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  const envEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return ADMIN_EMAILS.includes(clean) || envEmails.includes(clean);
}

function isTestStudent(email: string | null | undefined): boolean {
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  return TEST_STUDENT_EMAILS.includes(clean);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');

  const errorParam = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');

  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || requestUrl.host;
  const protocol = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https') ? 'https' : 'http');
  const origin = `${protocol}://${host}`;

  if (errorParam || errorDescription) {
    console.warn('OAuth provider error:', errorDescription || errorParam);
    return NextResponse.redirect(`${origin}/login?error=domain_restricted`);
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error('Session exchange error:', error.message);
      return NextResponse.redirect(`${origin}/login?error=domain_restricted`);
    }

    if (data.user) {
      const user = data.user;
      const email = (user.email || '').toLowerCase().trim();
      const isJiit = email.endsWith('@mail.jiit.ac.in');
      const isAdmin = isUserAdmin(email);
      const isAllowedTester = isTestStudent(email);

      // Domain Gate: Allows JIIT college emails OR Admins OR Test Student emails
      if (!isJiit && !isAdmin && !isAllowedTester) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=domain_restricted`);
      }

      // Check profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', user.id)
        .maybeSingle();

      // ── ADMIN ──
      if (isAdmin) {
        if (!profile) {
          await supabase.from('profiles').insert({
            id: user.id,
            email: email,
            full_name: 'JIIT Laundry Desk',
            role: 'admin',
          });
        } else if (profile.role !== 'admin') {
          await supabase.from('profiles').update({ role: 'admin' }).eq('id', user.id);
        }
        return NextResponse.redirect(`${origin}/admin`);
      }

      // ── STUDENT (Includes JIIT emails & Allowed Test Students) ──
      if (!profile) {
        return NextResponse.redirect(`${origin}/onboarding`);
      }

      return NextResponse.redirect(`${origin}/record`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}