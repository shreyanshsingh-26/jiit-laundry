import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdminUser } from '@/lib/admin-auth';

export async function GET() {
    try {
        const { errorResponse } = await requireAdminUser();
        if (errorResponse) return errorResponse;

        const supabaseAdmin = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        );

        const { count, error } = await supabaseAdmin
            .from('push_subscriptions')
            .select('*', { count: 'exact', head: true });

        if (error) throw error;

        return NextResponse.json({ count: count ?? 0 });
    } catch (err: unknown) {
        console.error('Failed to get push stats:', err);
        return NextResponse.json({ count: 0 }, { status: 500 });
    }
}