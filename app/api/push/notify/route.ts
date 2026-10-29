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
                const { ticketId, replySnippet } = payload;
                if (!ticketId) {
                    return NextResponse.json({ error: 'Missing ticketId' }, { status: 400 });
                }

                const { data: ticket } = await supabase
                    .from('complaints_feedback')
                    .select('user_id')
                    .eq('id', ticketId)
                    .maybeSingle();

                if (ticket?.user_id) {
                    await sendPushToUser(ticket.user_id, {
                        title: 'Admin Replied to Your Report',
                        body: replySnippet || 'An admin has updated your complaint/report.',
                        url: '/report',
                        tag: `ticket-reply-${ticketId}`,
                    });
                }
                return NextResponse.json({ success: true });
            }

            // Trigger 3: Lost & Found Laundry Tag Match
            case 'lost_found_tag': {
                const { laundryNumber, itemTitle, postId } = payload;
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

                if (assignment?.user_id) {
                    await sendPushToUser(assignment.user_id, {
                        title: `Lost Item Tagged (#${cleanTag})`,
                        body: `Someone posted an item matching your laundry tag #${cleanTag}: ${itemTitle || 'View details in app'}`,
                        url: postId ? `/lost-found/${postId}` : '/lost-found',
                        tag: `lost-found-tag-${cleanTag}`,
                    });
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
            // Trigger 6: Admin Laundry Override
            case 'laundry_override': {
                const { studentUserId, laundryNumber, cycleLabel } = payload;
                if (!studentUserId) {
                    return NextResponse.json({ error: 'Missing studentUserId' }, { status: 400 });
                }

                await sendPushToUser(studentUserId, {
                    title: 'Laundry Assignment Updated',
                    body: `Your assignment was updated: Tag #${laundryNumber} (${cycleLabel || 'Updated Cycle'}).`,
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