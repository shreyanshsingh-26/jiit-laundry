import { NextResponse } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import type { User } from '@supabase/supabase-js';

export const ADMIN_EMAILS = [
    'shreyxnshsingh@gmail.com',
    'jiitpool@gmail.com',
    'jiitlaundry.help@gmail.com',
];

export function isAdminEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const clean = email.toLowerCase().trim();
    const envEmails = (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    return ADMIN_EMAILS.includes(clean) || envEmails.includes(clean);
}

export async function getAuthenticatedUser(): Promise<{ user: User; isAdmin: boolean } | null> {
    const supabaseAuth = await createServerClient();
    const {
        data: { user },
        error,
    } = await supabaseAuth.auth.getUser();

    if (error || !user) return null;

    let isAdmin = isAdminEmail(user.email);
    if (!isAdmin) {
        const { data: profile } = await supabaseAuth
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();

        if (profile?.role === 'admin') {
            isAdmin = true;
        }
    }

    return { user, isAdmin };
}

export async function requireAdminUser(): Promise<
    { user: User; errorResponse: null } | { user: null; errorResponse: NextResponse }
> {
    const auth = await getAuthenticatedUser();
    if (!auth) {
        return {
            user: null,
            errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
        };
    }

    if (!auth.isAdmin) {
        return {
            user: null,
            errorResponse: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
        };
    }

    return { user: auth.user, errorResponse: null };
}