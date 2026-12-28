import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';

const ADMIN_EMAILS = [
    'shreyxnshsingh@gmail.com',
    'jiitpool@gmail.com',
    'jiitlaundry.help@gmail.com',
];

const VALID_CYCLES = ['mon_thu', 'tue_fri', 'wed_sat'] as const;

const CYCLE_DAYS_LABEL: Record<string, string> = {
    mon_thu: 'Mon & Thu',
    tue_fri: 'Tue & Fri',
    wed_sat: 'Wed & Sat',
};

function isAdminEmail(email: string | null | undefined): boolean {
    if (!email) return false;
    const clean = email.toLowerCase().trim();
    const envEmails = (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    return ADMIN_EMAILS.includes(clean) || envEmails.includes(clean);
}

export async function POST(req: NextRequest) {
    try {
        // 1. Verify caller session
        const supabaseAuth = await createServerClient();
        const {
            data: { user },
            error: authErr,
        } = await supabaseAuth.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        // 2. Verify admin role (allowlisted email OR profiles.role === 'admin')
        let isAdmin = isAdminEmail(user.email);
        if (!isAdmin) {
            const { data: profile } = await supabaseAuth
                .from('profiles')
                .select('role')
                .eq('id', user.id)
                .maybeSingle();

            if (profile?.role === 'admin') {
                isAdmin = true;
            }
        }

        if (!isAdmin) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // 3. Parse & validate payload
        const body = await req.json();
        const { assignmentId, userId, studentName, laundryNumber, cycleDays } = body as {
            assignmentId?: string | null;
            userId?: string;
            studentName?: string;
            laundryNumber?: string;
            cycleDays?: string;
        };

        const cleanNo = typeof laundryNumber === 'string' ? laundryNumber.trim() : '';
        if (!userId || !cleanNo || !cycleDays || !VALID_CYCLES.includes(cycleDays as (typeof VALID_CYCLES)[number])) {
            return NextResponse.json({ error: 'Invalid or missing assignment fields.' }, { status: 400 });
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Server missing Supabase configuration.' }, { status: 500 });
        }

        // 4. Use Service Role client to bypass RLS safely after admin verification
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        // 5. Duplicate check: ensure no other active student has this laundry number
        const { data: duplicate, error: dupErr } = await supabaseAdmin
            .from('laundry_assignments')
            .select('id, user_id')
            .eq('laundry_number', cleanNo)
            .eq('status', 'active')
            .neq('user_id', userId)
            .maybeSingle();

        if (dupErr) throw dupErr;
        if (duplicate) {
            return NextResponse.json(
                { error: `Laundry #${cleanNo} is already assigned to another student!` },
                { status: 409 }
            );
        }

        // 6. Check previous values (to distinguish cycle-only vs number-only updates) & save
        let savedAssignmentId = assignmentId || null;
        let prevNumber: string | null = null;
        let prevCycle: string | null = null;

        if (savedAssignmentId) {
            const { data: existing } = await supabaseAdmin
                .from('laundry_assignments')
                .select('laundry_number, cycle_days')
                .eq('id', savedAssignmentId)
                .maybeSingle();

            prevNumber = existing?.laundry_number ?? null;
            prevCycle = existing?.cycle_days ?? null;

            const { data: updated, error: updateErr } = await supabaseAdmin
                .from('laundry_assignments')
                .update({
                    laundry_number: cleanNo,
                    cycle_days: cycleDays,
                    status: 'active',
                    updated_at: new Date().toISOString(),
                })
                .eq('id', savedAssignmentId)
                .select('id')
                .single();

            if (updateErr) throw updateErr;
            savedAssignmentId = updated?.id || savedAssignmentId;
        } else {
            const { data: inserted, error: insertErr } = await supabaseAdmin
                .from('laundry_assignments')
                .insert({
                    user_id: userId,
                    laundry_number: cleanNo,
                    cycle_days: cycleDays,
                    status: 'active',
                })
                .select('id')
                .single();

            if (insertErr) throw insertErr;
            savedAssignmentId = inserted?.id || null;
        }

        const cycleDaysLabel = CYCLE_DAYS_LABEL[cycleDays] || cycleDays;
        const numberChanged = prevNumber !== null && prevNumber !== cleanNo;
        const cycleChanged = prevCycle !== null && prevCycle !== cycleDays;

        let notifTitle = 'Laundry Details Updated by Admin 🧺';
        let notifBody = `Laundry tag updated to #${cleanNo} (${cycleDaysLabel}) by Admin.`;

        if (cycleChanged && !numberChanged) {
            notifTitle = 'Laundry Cycle Updated by Admin 🧺';
            notifBody = `Laundry cycle updated to ${cycleDaysLabel} (Tag #${cleanNo}) by Admin.`;
        } else if (numberChanged && !cycleChanged) {
            notifTitle = 'Laundry Number Updated by Admin 🧺';
            notifBody = `Laundry tag updated to #${cleanNo} (${cycleDaysLabel}) by Admin.`;
        }

        // 7. Insert in-app notification
        await supabaseAdmin.from('user_notifications').insert({
            user_id: userId,
            title: notifTitle,
            message: notifBody,
            type: 'assignment_update',
        });

        // 8. Write audit trail (non-blocking if table schema varies)
        try {
            await supabaseAdmin.from('activity_logs').insert({
                user_id: user.id,
                actor_name: user.email || 'Admin',
                event_type: 'student_updated',
                description: `Updated ${studentName || 'Student'}: Laundry #${cleanNo} (${cycleDaysLabel})`,
                meta: {
                    student_id: userId,
                    student_name: studentName || null,
                    laundry_number: cleanNo,
                    cycle: cycleDays,
                },
                created_at: new Date().toISOString(),
            });
        } catch (auditErr) {
            console.error('Audit trail logging failed:', auditErr);
        }

        return NextResponse.json({
            success: true,
            assignmentId: savedAssignmentId,
            laundryNumber: cleanNo,
            cycleDays,
            title: notifTitle,
            body: notifBody,
        });
    } catch (err: unknown) {
        console.error('Admin assign route error:', err);
        const message = err instanceof Error ? err.message : 'Internal Server Error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}