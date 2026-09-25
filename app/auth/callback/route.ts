import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/record';

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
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
        .single();

      // Admin handling: Whitelisted admins bypass student onboarding and jump directly to /admin
      if (isAdminWhitelisted) {
        if (!profile) {
          await supabase.from('profiles').insert({
            id: user.id,
            full_name: user.user_metadata?.full_name || 'Admin',
            email: email,
            whatsapp_number: '0000000000',
            role: 'admin',
          });
        } else if (profile.role !== 'admin') {
          await supabase.from('profiles').update({ role: 'admin' }).eq('id', user.id);
        }
        return NextResponse.redirect(`${origin}/admin/dashboard`);
      }

      // 3. New student -> redirect to Onboarding Wizard
      if (!profile) {
        return NextResponse.redirect(`${origin}/onboarding`);
      }

      // 4. Returning user
      if (profile.role === 'admin') {
        return NextResponse.redirect(`${origin}/admin/dashboard`);
      }

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // Auth error fallback
  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
