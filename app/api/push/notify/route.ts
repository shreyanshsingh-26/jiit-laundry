import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendPushToUser, broadcastPush } from '@/lib/push-service';
import { getAuthenticatedUser } from '@/lib/admin-auth';

const APP_ICON = '/logo.png';
const STUDENT_ALLOWED_TYPES = new Set(['lost_found_tag', 'notice_posted']);

function getISTDayOfWeek(): number {
    const nowIST = new Date(
        new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })
    );
    return nowIST.getDay();
}

export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthenticatedUser();
        if (!auth) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        const { type, payload } = body;

        if (!type || !payload) {
            return NextResponse.json({ error: 'Missing type or payload' }, { status: 400 });
        }

        if (!auth.isAdmin && !STUDENT_ALLOWED_TYPES.has(type)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Initialize admin client to query records securely
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json(
                { error: 'Server environment missing Supabase configuration.' },
                { status: 500 }
            );
        }

        const supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        switch (type) {
            // Trigger 1: Custom Emergency Broadcast / Notice
            case 'notice_broadcast':
            case 'notice_posted': {
                const { title, body: msgBody, targetAudience, cycleDays } = payload;
                const pushTitle = auth.isAdmin
                    ? (title ? `Notice by Admin: ${title} 📢` : 'Notice by Admin 📢')
                    : (title ? `New Laundry Notice: ${title} 📢` : 'New Laundry Notice 📢');
                const pushBody = msgBody || (auth.isAdmin ? 'A new hostel notice has been posted by Admin.' : 'A new laundry notice has been posted.');
                // Target students on today's cycle
                if (targetAudience === 'cycle_today' || targetAudience === 'today_cycle') {
                    const day = getISTDayOfWeek(); // 0=Sun, 1=Mon, ..., 6=Sat in IST
                    let cycleFilters: string[] = [];

                    if (cycleDays && cycleDays !== 'none') {
                        cycleFilters = [cycleDays];
                    } else if (day === 1 || day === 4) {
                        cycleFilters = ['mon_thu', 'Mon & Thu', 'Cycle A'];
                    } else if (day === 2 || day === 5) {
                        cycleFilters = ['tue_fri', 'Tue & Fri', 'Cycle B'];
                    } else if (day === 3 || day === 6) {
                        cycleFilters = ['wed_sat', 'Wed & Sat', 'Cycle C'];
                    }

                    let userIds: string[] = [];
                    if (cycleFilters.length > 0) {
                        const { data: assignments } = await supabase
                            .from('laundry_assignments')
                            .select('user_id')
                            .in('cycle_days', cycleFilters)
                            .eq('status', 'active');

                        userIds = Array.from(
                            new Set((assignments?.map((a) => a.user_id) || []).filter(Boolean))
                        );
                    }

                    if (userIds.length > 0) {
                        await Promise.allSettled(
                            userIds.map((uid) =>
                                sendPushToUser(uid, {
                                    title: pushTitle,
                                    body: pushBody,
                                    icon: APP_ICON,
                                    url: '/record#noticeboard',
                                    actionTitle: 'Open Noticeboard',
                                    tag: `broadcast-${Date.now()}`,
                                })
                            )
                        );
                        return NextResponse.json({ success: true, count: userIds.length, target: 'cycle_today' });
                    }

                    return NextResponse.json({
                        success: false,
                        message: "No active students found for today's cycle.",
                        target: 'cycle_today',
                    });
                }

                // Default: Broadcast to all subscribed devices
                await broadcastPush({
                    title: pushTitle,
                    body: pushBody,
                    icon: APP_ICON,
                    url: '/record#noticeboard',
                    actionTitle: 'Open Noticeboard',
                    tag: `broadcast-${Date.now()}`,
                });
                return NextResponse.json({ success: true, target: 'all' });
            }

            // Trigger 1b: 10:00 AM Morning Drop-off Failsafe
            case 'laundry_morning': {
                const day = getISTDayOfWeek();
                let todayCycles: string[] = [];
                let cycleLabel = "Today's Cycle";

                if (day === 1 || day === 4) { todayCycles = ['mon_thu', 'Mon & Thu', 'Cycle A']; cycleLabel = 'Cycle A (Mon & Thu)'; }
                else if (day === 2 || day === 5) { todayCycles = ['tue_fri', 'Tue & Fri', 'Cycle B']; cycleLabel = 'Cycle B (Tue & Fri)'; }
                else if (day === 3 || day === 6) { todayCycles = ['wed_sat', 'Wed & Sat', 'Cycle C']; cycleLabel = 'Cycle C (Wed & Sat)'; }

                if (todayCycles.length === 0) {
                    return NextResponse.json({ success: false, message: 'No laundry cycles scheduled today.' });
                }

                const { data: assignments } = await supabase
                    .from('laundry_assignments')
                    .select('user_id')
                    .in('cycle_days', todayCycles)
                    .eq('status', 'active');

                const userIds = Array.from(new Set(assignments?.map((a) => a.user_id).filter(Boolean)));
                const pushTitle = 'Laundry Day Reminder 👕';
                const pushBody = `Today is your laundry day (${cycleLabel}). Counter opens 4:00 – 6:30 PM.`;
                if (userIds.length > 0) {
                    await Promise.allSettled(
                        userIds.map((uid) =>
                            sendPushToUser(uid, {
                                title: pushTitle,
                                body: pushBody,
                                icon: APP_ICON,
                                url: '/record',
                                tag: `laundry-morning-${Date.now()}`,
                            })
                        )
                    );
                    return NextResponse.json({ success: true, count: userIds.length, target: cycleLabel });
                }

                return NextResponse.json({ success: false, message: 'No active students found for today cycles.' });
            }

            // Trigger 1c: 3:00 PM Counter Opening Alert Failsafe
            case 'laundry_reminder': {
                const day = getISTDayOfWeek();
                let todayCycles: string[] = [];
                if (day === 1 || day === 4) todayCycles = ['mon_thu', 'Mon & Thu', 'Cycle A'];
                else if (day === 2 || day === 5) todayCycles = ['tue_fri', 'Tue & Fri', 'Cycle B'];
                else if (day === 3 || day === 6) todayCycles = ['wed_sat', 'Wed & Sat', 'Cycle C'];

                if (todayCycles.length === 0) {
                    return NextResponse.json({ success: false, message: 'No laundry cycles scheduled today.' });
                }

                const { data: assignments } = await supabase
                    .from('laundry_assignments')
                    .select('user_id')
                    .in('cycle_days', todayCycles)
                    .eq('status', 'active');

                const userIds = Array.from(new Set(assignments?.map((a) => a.user_id).filter(Boolean)));
                const pushTitle = 'Counter Opens at 4:00 PM 🧺';
                const pushBody = 'Drop-off & collection open 4:00 – 6:30 PM today. Keep your bag & slip ready.';
                if (userIds.length > 0) {
                    await Promise.allSettled(
                        userIds.map((uid) =>
                            sendPushToUser(uid, {
                                title: pushTitle,
                                body: pushBody,
                                icon: APP_ICON,
                                url: '/record',
                                tag: `laundry-reminder-${Date.now()}`,
                            })
                        )
                    );
                    return NextResponse.json({ success: true, count: userIds.length });
                }

                return NextResponse.json({ success: false, message: 'No active students found for today cycles.' });
            }

            // Trigger 2: Admin Ticket Reply
            case 'ticket_reply': {
                const { ticketId, studentUserId, replySnippet } = payload;
                let targetUserId = studentUserId;

                if (!targetUserId && ticketId) {
                    const { data: report } = await supabase
                        .from('reports')
                        .select('user_id')
                        .eq('id', ticketId)
                        .maybeSingle();

                    targetUserId = report?.user_id;
                }

                if (targetUserId) {
                    await sendPushToUser(targetUserId, {
                        title: 'Admin Replied to Your Report 💬',
                        body: replySnippet || 'An admin has updated your complaint/report.',
                        icon: APP_ICON,
                        url: '/report',
                        tag: `ticket-reply-${ticketId || Date.now()}`,
                    });
                }
                return NextResponse.json({ success: true });
            }

            // Trigger 3: Lost & Found Laundry Tag Match
            case 'lost_found_tag': {
                const { laundryNumber, itemTitle, postType } = payload;
                const creatorUserId = auth.user.id;
                if (!laundryNumber) {
                    return NextResponse.json({ error: 'Missing laundryNumber' }, { status: 400 });
                }

                const cleanTag = String(laundryNumber).replace(/\D/g, '');

                const { data: assignment } = await supabase
                    .from('laundry_assignments')
                    .select('user_id')
                    .eq('laundry_number', cleanTag)
                    .eq('status', 'active')
                    .maybeSingle();

                if (assignment?.user_id && assignment.user_id !== creatorUserId) {
                    const isFound = postType === 'found';
                    const pushTitle = isFound ? `Found Item Tagged (#${cleanTag}) 🎉` : `Lost Item Tagged (#${cleanTag})`;
                    const pushBody = isFound
                        ? `Someone found "${itemTitle || 'misplaced item'}" matching your laundry tag #${cleanTag}. Tap to view.`
                        : `Someone reported a lost "${itemTitle}" matching tag #${cleanTag}. Tap to view.`;

                    const bellTitle = isFound ? `🎉 Found Item Tagged (#${cleanTag})` : `Lost Item Tagged (#${cleanTag})`;
                    const bellBody = isFound
                        ? `Someone found a "${itemTitle || 'misplaced item'}" matching your laundry tag #${cleanTag}!`
                        : `Someone reported a lost item matching laundry tag #${cleanTag}: "${itemTitle}".`;

                    await sendPushToUser(assignment.user_id, {
                        title: pushTitle,
                        body: pushBody,
                        icon: APP_ICON,
                        url: '/lost-found',
                        tag: `lost-found-tag-${cleanTag}`,
                    });

                    try {
                        await supabase.from('user_notifications').insert({
                            user_id: assignment.user_id,
                            title: bellTitle,
                            message: bellBody,
                            type: 'lost_found',
                            is_read: false,
                        });
                    } catch (dbNotifErr) {
                        console.warn('Could not insert in-app notification:', dbNotifErr);
                    }
                }
                return NextResponse.json({ success: true });
            }

            // Triggers 4 & 5: Announcements (Targeted by Cycle or All)
            case 'announcement': {
                const { title, isUrgent, announcementId, audience } = payload;
                const pushTitle = isUrgent ? '🚨 URGENT HOSTEL NOTICE' : '📢 New Hostel Notice';

                if (audience === 'today_cycle') {
                    const day = getISTDayOfWeek();
                    let todayCycles: string[] = [];
                    if (day === 1 || day === 4) todayCycles = ['mon_thu'];
                    else if (day === 2 || day === 5) todayCycles = ['tue_fri'];
                    else if (day === 3 || day === 6) todayCycles = ['wed_sat'];

                    if (todayCycles.length > 0) {
                        const { data: assignments } = await supabase
                            .from('laundry_assignments')
                            .select('user_id')
                            .in('cycle_days', todayCycles)
                            .eq('status', 'active');

                        const userIds = Array.from(
                            new Set(assignments?.map((a) => a.user_id).filter(Boolean))
                        );

                        await Promise.allSettled(
                            userIds.map((uid) =>
                                sendPushToUser(uid, {
                                    title: pushTitle,
                                    body: title || 'A new announcement has been posted for your cycle.',
                                    icon: APP_ICON,
                                    url: '/community',
                                    tag: `announcement-${announcementId || Date.now()}`,
                                })
                            )
                        );
                        return NextResponse.json({ success: true, count: userIds.length, target: todayCycles[0] });
                    }
                }

                await broadcastPush({
                    title: pushTitle,
                    body: title || 'A new announcement has been posted.',
                    icon: APP_ICON,
                    url: '/community',
                    tag: `announcement-${announcementId || Date.now()}`,
                });
                return NextResponse.json({ success: true, target: 'all' });
            }

            // Trigger 6: Admin Laundry Override & Card Clash Resolution
            case 'laundry_override': {
                const { studentUserId, laundryNumber, cycleLabel, title, body: msgBody } = payload;
                if (!studentUserId) {
                    return NextResponse.json({ error: 'Missing studentUserId' }, { status: 400 });
                }

                const pushTitle = title || 'Laundry Cycle/Number Updated by Admin 🧺';
                const pushBody = msgBody || `Laundry tag updated to #${laundryNumber} (${cycleLabel || 'Updated Cycle'}) by Admin.`;
                await sendPushToUser(studentUserId, {
                    title: pushTitle,
                    body: pushBody,
                    icon: APP_ICON,
                    url: '/profile',
                    tag: `assignment-${studentUserId}`,
                });
                return NextResponse.json({ success: true });
            }

            // Trigger 7: Counter Status / Override Broadcast
            case 'counter_status': {
                const { isClosed, reason } = payload;
                const pushTitle = isClosed ? '🚨 Laundry Counter Closed' : '✅ Laundry Counter Reopened';
                const pushBody = isClosed
                    ? `Notice: ${reason || 'Counter is closed temporarily.'}`
                    : 'The laundry counter has resumed its normal operational schedule.';

                await broadcastPush({
                    title: pushTitle,
                    body: pushBody,
                    icon: APP_ICON,
                    url: '/record',
                    tag: 'counter-status-alert',
                });
                return NextResponse.json({ success: true });
            }

            default:
                return NextResponse.json({ error: 'Unknown notification type' }, { status: 400 });
        }
    } catch (err: unknown) {
        console.error('Push notification route error:', err);
        const message = err instanceof Error ? err.message : 'Internal Server Error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}