// lib/web-push.ts
// Server-side Web Push sender (used by Vercel Cron)

import webpush from 'web-push';

webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
);

export interface PushPayload {
    title: string;
    body: string;
    url?: string;
}

export interface PushSubscriptionRecord {
    endpoint: string;
    p256dh: string;
    auth: string;
}

export async function sendPushNotification(
    subscription: PushSubscriptionRecord,
    payload: PushPayload
): Promise<{ success: boolean; error?: string }> {
    try {
        await webpush.sendNotification(
            {
                endpoint: subscription.endpoint,
                keys: {
                    p256dh: subscription.p256dh,
                    auth: subscription.auth,
                },
            },
            JSON.stringify(payload),
            { TTL: 60 * 60 * 4 } // 4 hours TTL
        );
        return { success: true };
    } catch (err: unknown) {
        const error = err as { statusCode?: number; message?: string };
        console.error('[web-push] Send failed:', error?.message);
        return { success: false, error: error?.message };
    }
}