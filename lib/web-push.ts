// lib/web-push.ts
// Server-side Web Push sender (used by Cron)

import webpush from 'web-push';

let vapidConfigured = false;
function configureVapid() {
    if (vapidConfigured) return;

    const subject = process.env.VAPID_SUBJECT || 'mailto:jiitlaundry.help@gmail.com';
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;

    if (!publicKey || !privateKey) {
        console.warn('[web-push] VAPID keys not configured in environment variables.');
        return;
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
}

export interface PushPayload {
    title: string;
    body: string;
    url?: string;
    icon?: string;
    badge?: string;
    tag?: string;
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
        configureVapid();
        await webpush.sendNotification(
            {
                endpoint: subscription.endpoint,
                keys: {
                    p256dh: subscription.p256dh,
                    auth: subscription.auth,
                },
            },
            JSON.stringify({
                ...payload,
                icon: payload.icon || '/logo.png',
                badge: payload.badge || '/badge-icon.png',
                tag: payload.tag || 'jiit-laundry-notification',
            }),
            {
                // High urgency forces FCM and Android OS to wake up the radio instantly,
                // lighting up locked screens and triggering heads-up banners without waiting.
                urgency: 'high',
                TTL: 86400, // 24 hours retention
            }
        );
        return { success: true };
    } catch (err: unknown) {
        const error = err as { statusCode?: number; message?: string };
        console.error('[web-push] Send failed:', error?.message);
        return { success: false, error: error?.message };
    }
}