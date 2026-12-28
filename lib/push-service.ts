import webpush from 'web-push';
import { createClient } from '@supabase/supabase-js';

export interface PushPayload {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    icon?: string;
    badge?: string;
    actionTitle?: string;
}

export interface PushSubscriptionRecord {
    endpoint: string;
    p256dh: string;
    auth: string;
}

interface PushSubscriptionRow extends PushSubscriptionRecord {
    id: string;
    user_id: string;
}
// Lazy configure VAPID details on the server
let vapidConfigured = false;
function configureVapid() {
    if (vapidConfigured) return;

    const subject = process.env.VAPID_SUBJECT || 'mailto:jiitlaundry.help@gmail.com';
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;

    if (!publicKey || !privateKey) {
        console.warn('VAPID keys not configured in environment variables.');
        return;
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
}

// Admin Supabase client using Service Role to access all subscriptions
function getAdminSupabase() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
    }

    return createClient(supabaseUrl, serviceRoleKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });
}

// Internal dispatcher that sends push to a list of subscription rows
async function dispatchToSubscriptions(
    subscriptions: PushSubscriptionRow[],
    payload: PushPayload
): Promise<{ successful: number; failed: number }> {
    if (!subscriptions || subscriptions.length === 0) {
        return { successful: 0, failed: 0 };
    }

    configureVapid();
    const supabase = getAdminSupabase();

    const notificationPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url || '/',
        tag: payload.tag || 'jiit-laundry-notification',
        icon: payload.icon || '/logo.png',
        badge: payload.badge || '/badge-icon.png',
        actionTitle: payload.actionTitle,
    });

    const deadEndpoints: string[] = [];
    let successful = 0;
    let failed = 0;

    await Promise.allSettled(
        subscriptions.map(async (sub) => {
            const pushConfig = {
                endpoint: sub.endpoint,
                keys: {
                    p256dh: sub.p256dh,
                    auth: sub.auth,
                },
            };

            try {
                // High urgency forces immediate background delivery even when phone is locked
                await webpush.sendNotification(pushConfig, notificationPayload, {
                    urgency: 'high',
                    TTL: 86400,
                });
                successful++;
            } catch (err: unknown) {
                failed++;
                const statusCode = (err as { statusCode?: number })?.statusCode;

                // 410 Gone or 404 Not Found means the subscription is expired or unsubscribed
                if (statusCode === 410 || statusCode === 404) {
                    deadEndpoints.push(sub.endpoint);
                } else {
                    console.error('Failed to send push notification to endpoint:', sub.endpoint, err);
                }
            }
        })
    );

    // Prune dead subscriptions from database
    if (deadEndpoints.length > 0) {
        try {
            await supabase
                .from('push_subscriptions')
                .delete()
                .in('endpoint', deadEndpoints);
        } catch (cleanupErr) {
            console.error('Error pruning dead push endpoints:', cleanupErr);
        }
    }

    return { successful, failed };
}

// 0. Send push notification directly to a single subscription record (used by Crons)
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
                urgency: 'high',
                TTL: 86400,
            }
        );
        return { success: true };
    } catch (err: unknown) {
        const error = err as { statusCode?: number; message?: string };
        console.error('[push-service] Send failed:', error?.message);
        return { success: false, error: error?.message };
    }
}

// 1. Send push notification to all devices belonging to a single user
export async function sendPushToUser(
    userId: string,
    payload: PushPayload
): Promise<{ successful: number; failed: number }> {
    try {
        const supabase = getAdminSupabase();
        const { data: subscriptions, error } = await supabase
            .from('push_subscriptions')
            .select('id, user_id, endpoint, p256dh, auth')
            .eq('user_id', userId);

        if (error || !subscriptions) {
            console.error('Error querying subscriptions for user:', userId, error);
            return { successful: 0, failed: 0 };
        }

        return await dispatchToSubscriptions(subscriptions as PushSubscriptionRow[], payload);
    } catch (err) {
        console.error('Exception in sendPushToUser:', err);
        return { successful: 0, failed: 0 };
    }
}

// 2. Send push notification to multiple users
export async function sendPushToUsers(
    userIds: string[],
    payload: PushPayload
): Promise<{ successful: number; failed: number }> {
    if (!userIds || userIds.length === 0) {
        return { successful: 0, failed: 0 };
    }

    try {
        const supabase = getAdminSupabase();
        const { data: subscriptions, error } = await supabase
            .from('push_subscriptions')
            .select('id, user_id, endpoint, p256dh, auth')
            .in('user_id', userIds);

        if (error || !subscriptions) {
            console.error('Error querying subscriptions for userIds:', error);
            return { successful: 0, failed: 0 };
        }

        return await dispatchToSubscriptions(subscriptions as PushSubscriptionRow[], payload);
    } catch (err) {
        console.error('Exception in sendPushToUsers:', err);
        return { successful: 0, failed: 0 };
    }
}

// 3. Broadcast push notification to all active devices in the hostel
export async function broadcastPush(
    payload: PushPayload
): Promise<{ successful: number; failed: number }> {
    try {
        const supabase = getAdminSupabase();
        const { data: subscriptions, error } = await supabase
            .from('push_subscriptions')
            .select('id, user_id, endpoint, p256dh, auth');

        if (error || !subscriptions) {
            console.error('Error querying all subscriptions for broadcast:', error);
            return { successful: 0, failed: 0 };
        }

        return await dispatchToSubscriptions(subscriptions as PushSubscriptionRow[], payload);
    } catch (err) {
        console.error('Exception in broadcastPush:', err);
        return { successful: 0, failed: 0 };
    }
}