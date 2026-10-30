import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendPushToUser, broadcastPush } from '@/lib/push-service';

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { type, payload } = body;

        if (!type || !payload) {
            return NextResponse.json({ error: 'Missing type or payload' }, { status: 400 });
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
            // Trigger 2: Admin Ticket Reply
            case 'ticket_reply': {
                const { ticketId, studentUserId, replySnippet } = payload;

                // Use the studentUserId directly from payload, or query 'reports' table as fallback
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
                        url: '/report',
                        tag: `ticket-reply-${ticketId || Date.now()}`,
                    });
                }
                return NextResponse.json({ success: true });
            }

            // Trigger 3: Lost & Found Laundry Tag Match
            case 'lost_found_tag': {
                const { laundryNumber, itemTitle, creatorUserId, postType } = payload;
                if (!laundryNumber) {
                    return NextResponse.json({ error: 'Missing laundryNumber' }, { status: 400 });
                }

                // Strip non-digits in case user input "#104" or " 104 "
                const cleanTag = String(laundryNumber).replace(/\D/g, '');

                const { data: assignment } = await supabase
                    .from('laundry_assignments')
                    .select('user_id')
                    .eq('laundry_number', cleanTag)
                    .eq('status', 'active')
                    .maybeSingle();

                // Only notify if tag belongs to a registered student, AND it's not their own post
                if (assignment?.user_id && assignment.user_id !== creatorUserId) {
                    const isFound = postType === 'found';
                    const pushTitle = isFound ? `🎉 Found Item Tagged (#${cleanTag})` : `Lost Item Tagged (#${cleanTag})`;
                    const pushBody = isFound
                        ? `Someone found a "${itemTitle || 'misplaced item'}" matching your laundry tag #${cleanTag}!`
                        : `Someone reported a lost item matching laundry tag #${cleanTag}: "${itemTitle}".`;

                    // 1. Send push to device
                    await sendPushToUser(assignment.user_id, {
                        title: pushTitle,
                        body: pushBody,
                        url: '/lost-found', // Open Lost & Found feed (not a 404 URL)
                        tag: `lost-found-tag-${cleanTag}`,
                    });

                    // 2. Sync to in-app bell notification center
                    try {
                        await supabase.from('user_notifications').insert({
                            user_id: assignment.user_id,
                            title: pushTitle,
                            message: pushBody,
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

                // Check if targeting only today's cycle
                if (audience === 'today_cycle') {
                    const day = new Date().getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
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
                                    url: '/community',
                                    tag: `announcement-${announcementId || Date.now()}`,
                                })
                            )
                        );
                        return NextResponse.json({ success: true, count: userIds.length, target: todayCycles[0] });
                    }
                }

                // Default: Broadcast to all subscribed students
                await broadcastPush({
                    title: pushTitle,
                    body: title || 'A new announcement has been posted.',
                    url: '/community',
                    tag: `announcement-${announcementId || Date.now()}`,
                });
                return NextResponse.json({ success: true, target: 'all' });
            }
            // Trigger 6: Admin Laundry Override & Card Clash Resolution
            case 'laundry_override': {
                const { studentUserId, laundryNumber, cycleLabel, title, body } = payload;
                if (!studentUserId) {
                    return NextResponse.json({ error: 'Missing studentUserId' }, { status: 400 });
                }

                const pushTitle = title || 'Laundry Assignment Updated';
                const pushBody = body || `Your assignment was updated: Tag #${laundryNumber} (${cycleLabel || 'Updated Cycle'}).`;

                await sendPushToUser(studentUserId, {
                    title: pushTitle,
                    body: pushBody,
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