// app/api/cron/laundry-reminder/route.ts
// Runs every day at 3:00 PM IST via cron-job.org

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendPushNotification } from '@/lib/push-service';
import { requireAdminUser } from '@/lib/admin-auth';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CYCLE_DAY_MAP: Record<string, number[]> = {
    mon_thu: [1, 4],
    tue_fri: [2, 5],
    wed_sat: [3, 6],
};

function getTodayCycles(): string[] {
    const nowIST = new Date(
        new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })
    );
    const dayOfWeek = nowIST.getDay();

    return Object.entries(CYCLE_DAY_MAP)
        .filter(([, days]) => days.includes(dayOfWeek))
        .map(([cycle]) => cycle);
}

export async function GET(request: Request) {
    const url = new URL(request.url);
    const authHeader = request.headers.get('authorization');
    const isValidHeader = Boolean(process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`);

    let isAdminTrigger = false;
    if (!isValidHeader) {
        const { user } = await requireAdminUser();
        isAdminTrigger = Boolean(user);
    }

    if (!isValidHeader && !isAdminTrigger) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        let todayCycles = getTodayCycles();

        if (isAdminTrigger && url.searchParams.get('all') === 'true') {
            todayCycles = ['mon_thu', 'tue_fri', 'wed_sat'];
        }

        if (todayCycles.length === 0) {
            return NextResponse.json({ message: 'No laundry cycles today.' });
        }

        // 1. Fetch active students for today's cycles
        const { data: assignments, error: assignError } = await supabaseAdmin
            .from('laundry_assignments')
            .select('user_id, cycle_days, laundry_number')
            .eq('status', 'active')
            .in('cycle_days', todayCycles);

        if (assignError) throw assignError;
        if (!assignments || assignments.length === 0) {
            return NextResponse.json({ message: 'No active students found for today cycles.', cycles: todayCycles });
        }

        const userIds = assignments.map((a) => a.user_id);

        // 2. Fetch subscriptions
        const { data: subscriptions, error: subError } = await supabaseAdmin
            .from('push_subscriptions')
            .select('user_id, endpoint, p256dh, auth')
            .in('user_id', userIds);

        if (subError) throw subError;
        if (!subscriptions || subscriptions.length === 0) {
            return NextResponse.json({ message: 'No push subscriptions found.', studentCount: assignments.length });
        }

        // 3. Send 3:00 PM afternoon counter reminders
        let sent = 0;
        let failed = 0;
        const expiredEndpoints: string[] = [];

        await Promise.allSettled(
            subscriptions.map(async (sub) => {
                const result = await sendPushNotification(
                    { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
                    {
                        title: 'Laundry Counter Opens at 4 PM 🧺',
                        body: 'The laundry counter opens at 4:00 PM. Please remember to drop off or collect your laundry before it closes at 6:30 PM.',
                        url: '/record',
                        icon: '/logo.png',
                        badge: '/badge-icon.png',
                        tag: 'laundry-reminder',
                    }
                );

                if (result.success) {
                    sent++;
                } else {
                    failed++;
                    if (result.error?.includes('410') || result.error?.includes('404')) {
                        expiredEndpoints.push(sub.endpoint);
                    }
                }
            })
        );

        if (expiredEndpoints.length > 0) {
            await supabaseAdmin.from('push_subscriptions').delete().in('endpoint', expiredEndpoints);
        }

        return NextResponse.json({ success: true, slot: '3pm', sent, failed, studentCount: assignments.length });
    } catch (err: unknown) {
        return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 });
    }
}