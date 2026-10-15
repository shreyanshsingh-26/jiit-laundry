import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const next = requestUrl.searchParams.get('next') ?? '/record';

  // Catch any auth error or database trigger rejection from Supabase
  const errorParam = requestUrl.searchParams.get('error');
  const errorDescription = requestUrl.searchParams.get('error_description');

  // Read the actual browser host (e.g. 172.16.96.250:3001) instead of internal 0.0.0.0
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || requestUrl.host;
  const protocol = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https') ? 'https' : 'http');
  const origin = `${protocol}://${host}`;

  // If Supabase blocked non-college email via SQL trigger
  if (errorParam || errorDescription) {
    console.warn('OAuth blocked by database trigger:', errorDescription || errorParam);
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
      const email = user.email || '';
      const adminEmails = (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);

      const isJiitEmail = email.toLowerCase().endsWith('@mail.jiit.ac.in');
      const isAdminWhitelisted = adminEmails.includes(email.toLowerCase());

      // 1. Strict Domain Verification
      if (!isJiitEmail && !isAdminWhitelisted) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=domain_restricted`);
      }

      // 2. Query Profile
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', user.id)
        .maybeSingle();

      // 3. Admin handling: Route to /admin/onboarding if first time, else /admin/dashboard
      if (isAdminWhitelisted) {
        if (!profile) {
          return NextResponse.redirect(`${origin}/admin/onboarding`);
        }
        if (profile.role !== 'admin') {
          await supabase.from('profiles').update({ role: 'admin' }).eq('id', user.id);
        }
        return NextResponse.redirect(`${origin}/admin/dashboard`);
      }

      // 4. New student -> redirect to Onboarding Form
      if (!profile) {
        return NextResponse.redirect(`${origin}/onboarding`);
      }

      // 5. Returning student user
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // Auth error fallback
  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}