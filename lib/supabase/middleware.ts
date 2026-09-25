import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh auth session
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const pathname = url.pathname;

  // Public / Auth routes
  const isAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/auth');
  const isStaticRoute =
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.') || // static assets like logo.png
    pathname === '/favicon.ico';

  if (isStaticRoute) {
    return supabaseResponse;
  }

  // 1. If NOT logged in and trying to access app pages -> Redirect to /login
  if (!user && !isAuthRoute) {
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // 2. If logged in, check Domain & Admin Whitelist Rules
  if (user) {
    const email = user.email || '';
    const adminEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const isJiitEmail = email.toLowerCase().endsWith('@mail.jiit.ac.in');
    const isAdminWhitelisted = adminEmails.includes(email.toLowerCase());

    // Domain Gate: Must be @mail.jiit.ac.in OR in ADMIN_EMAILS
    if (!isJiitEmail && !isAdminWhitelisted) {
      await supabase.auth.signOut();
      url.pathname = '/login';
      url.searchParams.set('error', 'domain_restricted');
      return NextResponse.redirect(url);
    }

    // If logged in and on /login -> route to app
    if (isAuthRoute) {
      url.pathname = '/record';
      return NextResponse.redirect(url);
    }

    // Admin Route Protection: /admin requires admin privileges
    if (pathname.startsWith('/admin')) {
      // Query profiles for role or check whitelist
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      const isAdmin = profile?.role === 'admin' || isAdminWhitelisted;

      if (!isAdmin) {
        url.pathname = '/record';
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}
