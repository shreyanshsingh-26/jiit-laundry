import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/admin-auth';

export async function GET() {
    const auth = await getAuthenticatedUser();
    if (!auth) {
        return NextResponse.json({ authenticated: false, isAdmin: false }, { status: 401 });
    }

    return NextResponse.json({
        authenticated: true,
        isAdmin: auth.isAdmin,
        email: auth.user.email || '',
    });
}