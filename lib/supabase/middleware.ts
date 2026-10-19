import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const ADMIN_EMAILS = [
  'shreyxnshsingh@gmail.com',
  'jiitpool@gmail.com',
  'jiitlaundry.help@gmail.com',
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const pathname = url.pathname;

  const isAuthRoute = pathname.startsWith('/login') || pathname.startsWith('/auth');
  const isStaticRoute =
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.') ||
    pathname === '/favicon.ico';

  if (isStaticRoute) {
    return supabaseResponse;
  }

  // 1. Not logged in -> send to /login
  if (!user && !isAuthRoute) {
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // 2. Logged in user handling
  if (user) {
    const email = (user.email || '').toLowerCase().trim();
    const isJiit = email.endsWith('@mail.jiit.ac.in');
    const isAdmin = isUserAdmin(email);

    // Domain Gate: block personal gmail unless whitelisted admin
    if (!isJiit && !isAdmin) {
      await supabase.auth.signOut();
      url.pathname = '/login';
      url.searchParams.set('error', 'domain_restricted');
      return NextResponse.redirect(url);
    }

    // If hitting /login or root:
    if (isAuthRoute || pathname === '/') {
      url.pathname = isAdmin ? '/admin/dashboard' : '/record';
      return NextResponse.redirect(url);
    }

    // ─── ADMIN USER: BLOCK FROM STUDENT PAGES ───
    if (isAdmin) {
      const isStudentPage =
        pathname.startsWith('/record') ||
        pathname.startsWith('/lost-found') ||
        pathname.startsWith('/community') ||
        pathname.startsWith('/profile') ||
        pathname.startsWith('/report') ||
        pathname === '/onboarding';

      if (isStudentPage) {
        url.pathname = '/admin/dashboard';
        return NextResponse.redirect(url);
      }
    }

    // ─── STUDENT USER: BLOCK FROM ADMIN PAGES ───
    if (!isAdmin) {
      if (pathname.startsWith('/admin')) {
        url.pathname = '/record';
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}