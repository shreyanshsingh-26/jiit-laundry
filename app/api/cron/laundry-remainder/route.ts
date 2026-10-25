// app/api/cron/laundry-reminder/route.ts
// Runs every day at 2:00 PM IST (08:30 UTC) via Vercel Cron

import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendPushNotification } from '@/lib/web-push';

// Supabase admin client (bypasses RLS for server cron)
const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Map DB cycle_days → JS day-of-week numbers (0=Sun, 1=Mon...)
const CYCLE_DAY_MAP: Record<string, number[]> = {
    mon_thu: [1, 4], // Monday=1, Thursday=4
    tue_fri: [2, 5], // Tuesday=2, Friday=5
    wed_sat: [3, 6], // Wednesday=3, Saturday=6
};

function getTodayCycles(): string[] {
    // Get current day in IST (UTC+5:30)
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
    const isManualTest = url.searchParams.get('test') === 'jiit2026';
    const authHeader = request.headers.get('authorization');

    // Allow Vercel's automated cron OR manual 1-click test query
    if (!isManualTest && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const todayCycles = getTodayCycles();

        if (todayCycles.length === 0) {
            return NextResponse.json({
                message: 'No laundry cycles today.',
                day: new Date().getDay(),
            });
        }

        // 1. Find all active students with laundry TODAY
        const { data: assignments, error: assignError } = await supabaseAdmin
            .from('laundry_assignments')
            .select('user_id, cycle_days, laundry_number')
            .eq('status', 'active')
            .in('cycle_days', todayCycles);

        if (assignError) throw assignError;
        if (!assignments || assignments.length === 0) {
            return NextResponse.json({ message: 'No students with laundry today.' });
        }

        const userIds = assignments.map((a) => a.user_id);

        // 2. Get their push subscriptions from Supabase
        const { data: subscriptions, error: subError } = await supabaseAdmin
            .from('push_subscriptions')
            .select('user_id, endpoint, p256dh, auth')
            .in('user_id', userIds);

        if (subError) throw subError;
        if (!subscriptions || subscriptions.length === 0) {
            return NextResponse.json({
                message: 'No push subscriptions found for today\'s students.',
                studentCount: assignments.length,
            });
        }

        // 3. Fire push notifications to each subscribed student
        let sent = 0;
        let failed = 0;
        const expiredEndpoints: string[] = [];

        await Promise.allSettled(
            subscriptions.map(async (sub) => {
                const assignment = assignments.find((a) => a.user_id === sub.user_id);
                const result = await sendPushNotification(
                    {
                        endpoint: sub.endpoint,
                        p256dh: sub.p256dh,
                        auth: sub.auth,
                    },
                    {
                        title: '🧺 Laundry Day Reminder!',
                        body: `Today is your laundry day. Drop-off window: 4:00 PM – 6:30 PM. Tag #${assignment?.laundry_number || ''}`,
                        url: '/record',
                    }
                );

                if (result.success) {
                    sent++;
                } else {
                    failed++;
                    // If endpoint is expired/invalid (410 Gone), mark for cleanup
                    if (result.error?.includes('410') || result.error?.includes('404')) {
                        expiredEndpoints.push(sub.endpoint);
                    }
                }
            })
        );

        // 4. Clean up dead/expired push subscriptions
        if (expiredEndpoints.length > 0) {
            await supabaseAdmin
                .from('push_subscriptions')
                .delete()
                .in('endpoint', expiredEndpoints);
        }

        return NextResponse.json({
            success: true,
            cycles: todayCycles,
            studentCount: assignments.length,
            subscribedCount: subscriptions.length,
            sent,
            failed,
            expiredCleaned: expiredEndpoints.length,
        });
    } catch (err: unknown) {
        console.error('[Cron] Laundry reminder error:', err);
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Unknown error' },
            { status: 500 }
        );
    }
}