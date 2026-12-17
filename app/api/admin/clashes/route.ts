import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdminUser } from '@/lib/admin-auth';

const ADMIN_SUPPORT_WA = '918586992630';

export async function POST(req: NextRequest) {
    try {
        const { user, errorResponse } = await requireAdminUser();
        if (errorResponse || !user) {
            return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!supabaseUrl || !serviceRoleKey) {
            return NextResponse.json({ error: 'Server missing Supabase configuration.' }, { status: 500 });
        }

        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        const body = await req.json();
        const { action } = body as { action?: string };

        if (action === 'award') {
            const {
                reportId,
                cardNum,
                claimantId,
                claimantName,
                imageUrl,
                adminNote,
                registeredOwner,
            } = body as {
                reportId?: string;
                cardNum?: string;
                claimantId?: string;
                claimantName?: string;
                imageUrl?: string | null;
                adminNote?: string;
                registeredOwner?: { assignmentId?: string; userId?: string } | null;
            };

            if (!reportId || !cardNum || !claimantId) {
                return NextResponse.json({ error: 'Missing required award fields.' }, { status: 400 });
            }

            // 1. Deactivate previous owner's active assignment if present
            if (registeredOwner?.assignmentId) {
                const { error: deactErr } = await supabaseAdmin
                    .from('laundry_assignments')
                    .update({ status: 'inactive', updated_at: new Date().toISOString() })
                    .eq('id', registeredOwner.assignmentId);
                if (deactErr) throw deactErr;

                if (registeredOwner.userId) {
                    await supabaseAdmin.from('user_notifications').insert({
                        user_id: registeredOwner.userId,
                        title: `Laundry Card #${cardNum} Ownership Update`,
                        message: `Physical card verification concluded and Card #${cardNum} has been transferred to a verified cardholder. If you believe this decision is incorrect or have your physical card, please contact the administrator on WhatsApp (+91 ${ADMIN_SUPPORT_WA}).`,
                        type: 'assignment_update',
                    });
                }
            }

            // 2. Activate or insert assignment for claimant
            const { data: existingClaimantAssign } = await supabaseAdmin
                .from('laundry_assignments')
                .select('id')
                .eq('user_id', claimantId)
                .maybeSingle();

            if (existingClaimantAssign) {
                const { error: claimAssignErr } = await supabaseAdmin
                    .from('laundry_assignments')
                    .update({
                        laundry_number: cardNum,
                        status: 'active',
                        card_image_url: imageUrl ?? null,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', existingClaimantAssign.id);
                if (claimAssignErr) throw claimAssignErr;
            } else {
                const { error: insertAssignErr } = await supabaseAdmin
                    .from('laundry_assignments')
                    .insert({
                        user_id: claimantId,
                        laundry_number: cardNum,
                        cycle_days: 'mon_thu',
                        status: 'active',
                        card_image_url: imageUrl ?? null,
                    });
                if (insertAssignErr) throw insertAssignErr;
            }

            // 3. Resolve dispute ticket in reports
            const finalNote = adminNote?.trim()
                ? adminNote.trim()
                : `Verified physical card proof. Card #${cardNum} officially awarded to ${claimantName || 'Student'}.`;

            const { error: repResolveErr } = await supabaseAdmin
                .from('reports')
                .update({
                    status: 'resolved',
                    admin_response: finalNote,
                })
                .eq('id', reportId);
            if (repResolveErr) throw repResolveErr;

            // 4. Notify claimant in-app
            await supabaseAdmin.from('user_notifications').insert({
                user_id: claimantId,
                title: `Card #${cardNum} Verified & Activated! 🎉`,
                message: `Your ownership claim for Card #${cardNum} has been verified and approved by the administrator. Your laundry account is now active.`,
                type: 'assignment_update',
            });

            return NextResponse.json({ success: true });
        }

        if (action === 'reassign') {
            const { assignmentId, userId, newNumber } = body as {
                assignmentId?: string;
                userId?: string;
                newNumber?: string;
            };

            const cleanNo = typeof newNumber === 'string' ? newNumber.trim().toUpperCase() : '';
            if (!assignmentId || !userId || !cleanNo) {
                return NextResponse.json({ error: 'Missing required reassign fields.' }, { status: 400 });
            }

            // Duplicate check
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
                    { error: `Number #${cleanNo} is already assigned to someone else!` },
                    { status: 409 }
                );
            }

            const { error: updateErr } = await supabaseAdmin
                .from('laundry_assignments')
                .update({ laundry_number: cleanNo, updated_at: new Date().toISOString() })
                .eq('id', assignmentId);
            if (updateErr) throw updateErr;

            await supabaseAdmin.from('user_notifications').insert({
                user_id: userId,
                title: 'Laundry Number Corrected',
                message: `Your laundry card clash has been resolved by Admin. Your confirmed laundry number is now #${cleanNo}.`,
                type: 'assignment_update',
            });

            return NextResponse.json({ success: true, laundryNumber: cleanNo });
        }

        return NextResponse.json({ error: 'Invalid clash action.' }, { status: 400 });
    } catch (err: unknown) {
        console.error('Admin clashes route error:', err);
        const message = err instanceof Error ? err.message : 'Internal Server Error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}