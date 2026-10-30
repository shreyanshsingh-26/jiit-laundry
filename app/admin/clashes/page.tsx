/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
    AlertTriangle,
    ShieldCheck,
    RefreshCw,
    Phone,
    ZoomIn,
    X,
    CheckCircle2,
    Loader2,
    ArrowRight,
    Search,
    UserCheck,
    UserX,
    MessageCircle,
    ShieldAlert,
    Clock,
    History,
} from 'lucide-react';

interface StudentProfile {
    id: string;
    full_name: string;
    email: string | null;
    whatsapp_number: string | null;
    created_at: string | null;
}

interface DisputeCase {
    id: string;
    user_id: string;
    student_name: string;
    laundry_number: string;
    category: string;
    title: string;
    description: string;
    image_url: string | null;
    status: 'open' | 'in_review' | 'resolved';
    admin_response: string | null;
    created_at: string;
    claimantPhone?: string | null;
    claimantEmail?: string | null;
    registeredOwner?: {
        assignmentId: string;
        userId: string;
        fullName: string;
        email: string | null;
        phone: string | null;
        cycleDays: string;
        cardImageUrl: string | null;
        assignedAt: string | null;
    } | null;
}

interface ClashingStudent {
    assignmentId: string;
    userId: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    cycleDays: string;
    cardImageUrl: string | null;
    onboardedAt: string | null;
}

interface ClashGroup {
    laundryNumber: string;
    students: ClashingStudent[];
}

const CYCLE_LABELS: Record<string, string> = {
    mon_thu: 'Mon & Thu',
    tue_fri: 'Tue & Fri',
    wed_sat: 'Wed & Sat',
};

const ADMIN_SUPPORT_WA = '918586992630';

export default function CardClashesPage() {
    const supabase = useMemo(() => createClient(), []);

    // Navigation & Tabs
    const [activeTab, setActiveTab] = useState<'disputes' | 'scans' | 'history'>('disputes');

    // Data states
    const [disputes, setDisputes] = useState<DisputeCase[]>([]);
    const [dbClashes, setDbClashes] = useState<ClashGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    // Filters & Search
    const [disputeFilter, setDisputeFilter] = useState<'all' | 'open' | 'in_review'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Zoom card image
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);

    // Decision Modal States
    const [decisionCase, setDecisionCase] = useState<DisputeCase | null>(null);
    const [decisionType, setDecisionType] = useState<'award' | 'reject' | 'review' | null>(null);
    const [adminNote, setAdminNote] = useState('');
    const [processingDecision, setProcessingDecision] = useState(false);
    const [decisionError, setDecisionError] = useState('');
    const [decisionSuccess, setDecisionSuccess] = useState('');

    // Reassign modal states (For Tab 2 Database duplicates)
    const [resolvingStudent, setResolvingStudent] = useState<ClashingStudent | null>(null);
    const [newNumber, setNewNumber] = useState('');
    const [savingResolution, setSavingResolution] = useState(false);
    const [resolveError, setResolveError] = useState('');
    const [resolveSuccess, setResolveSuccess] = useState('');

    // Helper for audit logging
    const logActivity = async (eventType: string, description: string, meta: Record<string, unknown> = {}) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            await supabase.from('activity_logs').insert({
                user_id: user.id,
                actor_name: user.email || 'Admin',
                event_type: eventType,
                description,
                meta,
                created_at: new Date().toISOString(),
            });
        } catch (err) {
            console.error('Failed to log activity:', err);
        }
    };

    // Load data from Supabase
    useEffect(() => {
        let isMounted = true;

        async function fetchWorkspaceData() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Fetch all student profiles
                const { data: profiles, error: profErr } = await supabase
                    .from('profiles')
                    .select('id, full_name, email, whatsapp_number, created_at');
                if (profErr) throw profErr;

                const profileMap = new Map<string, StudentProfile>();
                for (const p of (profiles || []) as StudentProfile[]) {
                    profileMap.set(p.id, p);
                }

                // 2. Fetch all active laundry assignments
                const { data: assignments, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('id, user_id, laundry_number, cycle_days, card_image_url, status, created_at')
                    .eq('status', 'active');
                if (assignErr) throw assignErr;

                // Group assignments by clean laundry_number
                const activeAssignmentsByNumber = new Map<string, Array<{
                    id: string;
                    user_id: string;
                    laundry_number: string;
                    cycle_days: string;
                    card_image_url: string | null;
                    created_at: string | null;
                }>>();

                for (const a of (assignments || [])) {
                    const cleanNum = (a.laundry_number || '').trim().toUpperCase();
                    if (!cleanNum) continue;
                    const list = activeAssignmentsByNumber.get(cleanNum) || [];
                    list.push(a);
                    activeAssignmentsByNumber.set(cleanNum, list);
                }

                // 3. Compute Tab 2: Duplicate DB Scans (laundry_number assigned to 2+ active students)
                const clashList: ClashGroup[] = [];
                for (const [laundryNum, assignList] of activeAssignmentsByNumber.entries()) {
                    if (assignList.length > 1) {
                        const students: ClashingStudent[] = assignList.map((a) => {
                            const prof = profileMap.get(a.user_id);
                            return {
                                assignmentId: a.id,
                                userId: a.user_id,
                                fullName: prof?.full_name || 'Student',
                                email: prof?.email || null,
                                phone: prof?.whatsapp_number || null,
                                cycleDays: a.cycle_days || 'mon_thu',
                                cardImageUrl: a.card_image_url,
                                onboardedAt: prof?.created_at || a.created_at,
                            };
                        });
                        clashList.push({
                            laundryNumber: laundryNum,
                            students,
                        });
                    }
                }

                // 4. Fetch Card Clash Dispute Reports from `reports`
                const { data: clashReports, error: repErr } = await supabase
                    .from('reports')
                    .select('*')
                    .eq('category', 'card_clash')
                    .order('created_at', { ascending: false });

                if (repErr) throw repErr;

                const compiledDisputes: DisputeCase[] = [];
                for (const rep of (clashReports || [])) {
                    const claimantProfile = profileMap.get(rep.user_id);
                    const cleanDisputedNum = (rep.laundry_number || '').trim().toUpperCase();

                    // Find registered owner (Student A)
                    let regOwner: DisputeCase['registeredOwner'] = null;
                    const currentOwners = activeAssignmentsByNumber.get(cleanDisputedNum) || [];
                    const activeOwner = currentOwners.find((o) => o.user_id !== rep.user_id) || currentOwners[0];

                    if (activeOwner) {
                        const ownerProf = profileMap.get(activeOwner.user_id);
                        regOwner = {
                            assignmentId: activeOwner.id,
                            userId: activeOwner.user_id,
                            fullName: ownerProf?.full_name || 'Current Registered Holder',
                            email: ownerProf?.email || null,
                            phone: ownerProf?.whatsapp_number || null,
                            cycleDays: activeOwner.cycle_days || 'mon_thu',
                            cardImageUrl: activeOwner.card_image_url,
                            assignedAt: ownerProf?.created_at || activeOwner.created_at,
                        };
                    }

                    compiledDisputes.push({
                        id: rep.id,
                        user_id: rep.user_id,
                        student_name: claimantProfile?.full_name || rep.student_name || 'Claimant Student',
                        laundry_number: cleanDisputedNum,
                        category: rep.category,
                        title: rep.title || `Ownership Dispute for Card #${cleanDisputedNum}`,
                        description: rep.description || '',
                        image_url: rep.image_url || null,
                        status: rep.status || 'open',
                        admin_response: rep.admin_response || null,
                        created_at: rep.created_at,
                        claimantPhone: claimantProfile?.whatsapp_number || null,
                        claimantEmail: claimantProfile?.email || null,
                        registeredOwner: regOwner,
                    });
                }

                if (isMounted) {
                    setDisputes(compiledDisputes);
                    setDbClashes(clashList);
                }
            } catch (err) {
                console.error('Failed to load card clash workspace:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchWorkspaceData();

        return () => {
            isMounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]);

    // Live Realtime listener for card conflicts and reports
    useEffect(() => {
        const channel = supabase
            .channel('admin_card_clashes_realtime')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'reports' },
                () => setRefreshKey((k) => k + 1)
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'laundry_assignments' },
                () => setRefreshKey((k) => k + 1)
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    // Statistics calculations
    const stats = useMemo(() => {
        const todayDate = new Date().toISOString().split('T')[0];
        const pendingCount = disputes.filter((d) => d.status === 'open').length;
        const reviewCount = disputes.filter((d) => d.status === 'in_review').length;
        const resolvedTodayCount = disputes.filter(
            (d) => d.status === 'resolved' && d.created_at.startsWith(todayDate)
        ).length;
        const dbConflictsCount = dbClashes.length;

        return {
            pendingCount,
            reviewCount,
            resolvedTodayCount,
            dbConflictsCount,
        };
    }, [disputes, dbClashes]);

    // Filtered lists
    const activeDisputes = disputes.filter((d) => d.status !== 'resolved');
    const resolvedHistory = disputes.filter((d) => d.status === 'resolved');

    const filteredActiveDisputes = activeDisputes.filter((d) => {
        if (disputeFilter !== 'all' && d.status !== disputeFilter) return false;
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const matchCard = d.laundry_number.toLowerCase().includes(q);
            const matchClaimant = d.student_name.toLowerCase().includes(q);
            const matchOwner = d.registeredOwner?.fullName.toLowerCase().includes(q);
            return matchCard || matchClaimant || matchOwner;
        }
        return true;
    });

    const filteredHistory = resolvedHistory.filter((d) => {
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const matchCard = d.laundry_number.toLowerCase().includes(q);
            const matchClaimant = d.student_name.toLowerCase().includes(q);
            return matchCard || matchClaimant;
        }
        return true;
    });

    // Handle Transactional Dispute Decision
    async function handleExecuteDecision() {
        if (!decisionCase || !decisionType) return;
        setDecisionError('');
        setProcessingDecision(true);

        const cardNum = decisionCase.laundry_number;
        const claimantId = decisionCase.user_id;
        const claimantName = decisionCase.student_name;
        const registeredOwner = decisionCase.registeredOwner;

        try {
            if (decisionType === 'award') {
                // OUTCOME 1: AWARD CARD TO CLAIMANT (STUDENT B)
                // 1. Deactivate Student A's active assignment
                if (registeredOwner?.assignmentId) {
                    const { error: deactErr } = await supabase
                        .from('laundry_assignments')
                        .update({ status: 'inactive' })
                        .eq('id', registeredOwner.assignmentId);
                    if (deactErr) throw deactErr;

                    // Send In-App Bell Notification to Student A
                    await supabase.from('user_notifications').insert({
                        user_id: registeredOwner.userId,
                        title: `Laundry Card #${cardNum} Ownership Update`,
                        message: `Physical card verification concluded and Card #${cardNum} has been transferred to a verified cardholder. If you believe this decision is incorrect or have your physical card, please contact the administrator on WhatsApp (+91 ${ADMIN_SUPPORT_WA}).`,
                        type: 'assignment_update',
                    });

                    // Send Web Push to Student A
                    try {
                        await fetch('/api/push/notify', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                type: 'laundry_override',
                                payload: {
                                    studentUserId: registeredOwner.userId,
                                    title: `Laundry Card #${cardNum} Ownership Update`,
                                    body: `Card #${cardNum} was transferred to a verified physical holder. If you have questions, please contact admin.`,
                                },
                            }),
                        });
                    } catch (pErr) {
                        console.warn('Could not push to previous owner:', pErr);
                    }
                }

                // 2. Activate or Insert assignment for Student B (Claimant)
                const { data: existingClaimantAssign } = await supabase
                    .from('laundry_assignments')
                    .select('id')
                    .eq('user_id', claimantId)
                    .maybeSingle();

                if (existingClaimantAssign) {
                    const { error: claimAssignErr } = await supabase
                        .from('laundry_assignments')
                        .update({
                            laundry_number: cardNum,
                            status: 'active',
                            card_image_url: decisionCase.image_url,
                        })
                        .eq('id', existingClaimantAssign.id);
                    if (claimAssignErr) throw claimAssignErr;
                } else {
                    const { error: insertAssignErr } = await supabase
                        .from('laundry_assignments')
                        .insert({
                            user_id: claimantId,
                            laundry_number: cardNum,
                            cycle_days: 'mon_thu',
                            status: 'active',
                            card_image_url: decisionCase.image_url,
                        });
                    if (insertAssignErr) throw insertAssignErr;
                }

                // 3. Mark the dispute ticket as resolved in `reports`
                const finalNote = adminNote.trim()
                    ? adminNote.trim()
                    : `Verified physical card proof. Card #${cardNum} officially awarded to ${claimantName}.`;

                const { error: repResolveErr } = await supabase
                    .from('reports')
                    .update({
                        status: 'resolved',
                        admin_response: finalNote,
                    })
                    .eq('id', decisionCase.id);
                if (repResolveErr) throw repResolveErr;

                // 4. Send In-App Bell Notification to Student B (Claimant)
                await supabase.from('user_notifications').insert({
                    user_id: claimantId,
                    title: `Card #${cardNum} Verified & Activated! 🎉`,
                    message: `Your ownership claim for Card #${cardNum} has been verified and approved by the administrator. Your laundry account is now active.`,
                    type: 'assignment_update',
                });

                // Send Web Push to Student B (Claimant)
                try {
                    await fetch('/api/push/notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'laundry_override',
                            payload: {
                                studentUserId: claimantId,
                                title: `Card #${cardNum} Verified & Activated! 🎉`,
                                body: `Your ownership claim for Card #${cardNum} has been approved. Your account is active!`,
                            },
                        }),
                    });
                } catch (pErr) {
                    console.warn('Could not push to claimant:', pErr);
                }

                // 5. Write to audit trail
                await logActivity(
                    'card_clash_awarded',
                    `Card #${cardNum} awarded to ${claimantName}. Previous owner (${registeredOwner?.fullName || 'Student A'}) unlinked.`,
                    {
                        card_number: cardNum,
                        claimant_id: claimantId,
                        claimant_name: claimantName,
                        previous_owner_id: registeredOwner?.userId,
                    }
                );

                setDecisionSuccess(`Card #${cardNum} awarded to ${claimantName}! Student A unlinked.`);
            } else if (decisionType === 'reject') {
                // OUTCOME 2: REJECT CLAIMANT'S CLAIM (STUDENT A REMAINS OWNER)
                const rejectNote = adminNote.trim()
                    ? adminNote.trim()
                    : `Claim rejected. The physical card photo could not be verified or does not match official records.`;

                const { error: repRejectErr } = await supabase
                    .from('reports')
                    .update({
                        status: 'resolved',
                        admin_response: rejectNote,
                    })
                    .eq('id', decisionCase.id);
                if (repRejectErr) throw repRejectErr;

                // Notify Student B in-app
                await supabase.from('user_notifications').insert({
                    user_id: claimantId,
                    title: `Ownership Claim for Card #${cardNum} Not Approved`,
                    message: rejectNote,
                    type: 'report_update',
                });

                // Send Web Push rejection to Student B
                try {
                    await fetch('/api/push/notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'laundry_override',
                            payload: {
                                studentUserId: claimantId,
                                title: `Card #${cardNum} Claim Not Approved`,
                                body: rejectNote,
                            },
                        }),
                    });
                } catch (pErr) {
                    console.warn('Could not push rejection to claimant:', pErr);
                }

                await logActivity(
                    'card_clash_rejected',
                    `Dispute claim for Card #${cardNum} by ${claimantName} was rejected.`,
                    {
                        card_number: cardNum,
                        claimant_id: claimantId,
                        claimant_name: claimantName,
                    }
                );

                setDecisionSuccess(`Claim rejected for Card #${cardNum}. Student A retained.`);
            } else if (decisionType === 'review') {
                // OUTCOME 3: MARK IN REVIEW / REQUEST MORE EVIDENCE
                const reviewNote = adminNote.trim()
                    ? adminNote.trim()
                    : `Under physical verification. Admin has contacted both parties.`;

                const { error: repReviewErr } = await supabase
                    .from('reports')
                    .update({
                        status: 'in_review',
                        admin_response: reviewNote,
                    })
                    .eq('id', decisionCase.id);
                if (repReviewErr) throw repReviewErr;

                await supabase.from('user_notifications').insert({
                    user_id: claimantId,
                    title: `Card #${cardNum} Dispute: Under Review`,
                    message: `Admin is currently verifying ownership with hostel records: "${reviewNote}"`,
                    type: 'report_update',
                });

                // Send Web Push status update to Student B
                try {
                    await fetch('/api/push/notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'laundry_override',
                            payload: {
                                studentUserId: claimantId,
                                title: `Card #${cardNum} Dispute: Under Review 🔍`,
                                body: `Admin is verifying physical card records for #${cardNum}.`,
                            },
                        }),
                    });
                } catch (pErr) {
                    console.warn('Could not push review status to claimant:', pErr);
                }

                await logActivity(
                    'card_clash_reviewed',
                    `Dispute claim for Card #${cardNum} by ${claimantName} moved to Under Review.`,
                    {
                        card_number: cardNum,
                        claimant_id: claimantId,
                        claimant_name: claimantName,
                    }
                );

                setDecisionSuccess(`Case marked as Under Review.`);
            }

            // Close modal & trigger reload
            setTimeout(() => {
                setDecisionCase(null);
                setDecisionType(null);
                setAdminNote('');
                setDecisionSuccess('');
                setRefreshKey((k) => k + 1);
            }, 1200);
        } catch (err) {
            console.error('Failed to execute dispute decision:', err);
            setDecisionError('Database update failed. Please check connection and retry.');
        } finally {
            setProcessingDecision(false);
        }
    }

    // Handle Manual Database Duplicate Reassignment (Tab 2)
    async function handleConfirmReassign() {
        if (!resolvingStudent) return;
        setResolveError('');
        const cleanNo = newNumber.trim().toUpperCase();
        if (!cleanNo) {
            setResolveError('A valid Laundry Number is required.');
            return;
        }

        try {
            setSavingResolution(true);

            // Check if cleanNo is already taken by another active user
            const { data: duplicate } = await supabase
                .from('laundry_assignments')
                .select('id, user_id')
                .eq('laundry_number', cleanNo)
                .eq('status', 'active')
                .neq('user_id', resolvingStudent.userId)
                .maybeSingle();

            if (duplicate) {
                setResolveError(`Number #${cleanNo} is already assigned to someone else!`);
                setSavingResolution(false);
                return;
            }

            // Update assignment
            const { error: updateErr } = await supabase
                .from('laundry_assignments')
                .update({ laundry_number: cleanNo })
                .eq('id', resolvingStudent.assignmentId);
            if (updateErr) throw updateErr;

            // Notify reassigned student in-app
            await supabase.from('user_notifications').insert({
                user_id: resolvingStudent.userId,
                title: 'Laundry Number Corrected',
                message: `Your laundry card clash has been resolved by Admin. Your confirmed laundry number is now #${cleanNo}.`,
                type: 'assignment_update',
            });

            // Send Web Push notification
            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'laundry_override',
                        payload: {
                            studentUserId: resolvingStudent.userId,
                            title: 'Laundry Number Corrected',
                            body: `Your laundry card clash has been resolved. Your confirmed laundry number is now #${cleanNo}.`,
                        },
                    }),
                });
            } catch (pErr) {
                console.warn('Could not push reassignment:', pErr);
            }

            await logActivity(
                'student_reassigned',
                `Reassigned ${resolvingStudent.fullName} to Card #${cleanNo} to resolve conflict.`,
                {
                    student_id: resolvingStudent.userId,
                    student_name: resolvingStudent.fullName,
                    new_number: cleanNo,
                }
            );

            setResolveSuccess(`Reassigned ${resolvingStudent.fullName} to #${cleanNo}!`);
            setTimeout(() => {
                setResolvingStudent(null);
                setNewNumber('');
                setResolveSuccess('');
                setRefreshKey((k) => k + 1);
            }, 1000);
        } catch (err) {
            console.error('Failed to resolve clash:', err);
            setResolveError('Failed to save resolution. Try again.');
        } finally {
            setSavingResolution(false);
        }
    }

    function openDecisionModal(item: DisputeCase, type: 'award' | 'reject' | 'review') {
        setDecisionCase(item);
        setDecisionType(type);
        setDecisionError('');
        setDecisionSuccess('');

        if (type === 'award') {
            setAdminNote(`Physical card photo verified with official warden register. Ownership granted to claimant.`);
        } else if (type === 'reject') {
            setAdminNote(`Photo proof does not match laundry card records or could not be verified.`);
        } else {
            setAdminNote(`Please present your physical laundry card at the laundry counter for verification.`);
        }
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0 shadow-[0_0_20px_rgba(244,63,94,0.25)]">
                        <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                Card Clashes &amp; Disputes
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                                RESOLVER
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            PHOTO VERIFICATION &amp; OWNERSHIP AUDIT
                        </p>
                    </div>
                </div>

                <div className="hidden lg:flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setRefreshKey((k) => k + 1)}
                        disabled={refreshing}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>Sync System</span>
                    </button>
                </div>
            </div>

            {/* Statistic Overview Tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div
                    onClick={() => {
                        setActiveTab('disputes');
                        setDisputeFilter('open');
                    }}
                    className={`p-4 rounded-2xl border transition cursor-pointer ${activeTab === 'disputes' && disputeFilter === 'open'
                            ? 'bg-rose-950/40 border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.15)]'
                            : 'bg-[#090E13] border-white/10 hover:border-rose-500/30'
                        }`}
                >
                    <div className="flex items-center justify-between pb-1">
                        <span className="text-[11px] font-mono uppercase text-[#94A3B8] font-bold">
                            Pending Claims
                        </span>
                        <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                    </div>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-black text-rose-400">
                            {stats.pendingCount}
                        </span>
                        <span className="text-[10px] text-[#94A3B8]">Awaiting Review</span>
                    </div>
                </div>

                <div
                    onClick={() => {
                        setActiveTab('disputes');
                        setDisputeFilter('in_review');
                    }}
                    className={`p-4 rounded-2xl border transition cursor-pointer ${activeTab === 'disputes' && disputeFilter === 'in_review'
                            ? 'bg-amber-950/40 border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.15)]'
                            : 'bg-[#090E13] border-white/10 hover:border-amber-500/30'
                        }`}
                >
                    <div className="flex items-center justify-between pb-1">
                        <span className="text-[11px] font-mono uppercase text-[#94A3B8] font-bold">
                            Under Review
                        </span>
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-black text-amber-400">
                            {stats.reviewCount}
                        </span>
                        <span className="text-[10px] text-[#94A3B8]">In Investigation</span>
                    </div>
                </div>

                <div
                    onClick={() => setActiveTab('history')}
                    className={`p-4 rounded-2xl border transition cursor-pointer ${activeTab === 'history'
                            ? 'bg-emerald-950/40 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                            : 'bg-[#090E13] border-white/10 hover:border-emerald-500/30'
                        }`}
                >
                    <div className="flex items-center justify-between pb-1">
                        <span className="text-[11px] font-mono uppercase text-[#94A3B8] font-bold">
                            Resolved Today
                        </span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-black text-emerald-400">
                            {stats.resolvedTodayCount}
                        </span>
                        <span className="text-[10px] text-[#94A3B8]">Concluded</span>
                    </div>
                </div>

                <div
                    onClick={() => setActiveTab('scans')}
                    className={`p-4 rounded-2xl border transition cursor-pointer ${activeTab === 'scans'
                            ? 'bg-cyan-950/40 border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.15)]'
                            : 'bg-[#090E13] border-white/10 hover:border-cyan-500/30'
                        }`}
                >
                    <div className="flex items-center justify-between pb-1">
                        <span className="text-[11px] font-mono uppercase text-[#94A3B8] font-bold">
                            DB Conflicts
                        </span>
                        <AlertTriangle className="w-3.5 h-3.5 text-cyan-400" />
                    </div>
                    <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-black text-cyan-400">
                            {stats.dbConflictsCount}
                        </span>
                        <span className="text-[10px] text-[#94A3B8]">Duplicate Roster</span>
                    </div>
                </div>
            </div>

            {/* Main Workspace Tabs */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3 gap-2 overflow-x-auto">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('disputes')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'disputes'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm'
                                : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                            }`}
                    >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Ownership Disputes</span>
                        <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-mono border border-rose-500/30">
                            {activeDisputes.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('scans')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'scans'
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                                : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                            }`}
                    >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Database Duplicate Scans</span>
                        <span className="ml-1 px-1.5 py-0.5 rounded-full bg-black/40 text-[10px] font-mono">
                            {dbClashes.length}
                        </span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('history')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'history'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                                : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                            }`}
                    >
                        <History className="w-3.5 h-3.5" />
                        <span>Resolution Audit Log</span>
                        <span className="ml-1 px-1.5 py-0.5 rounded-full bg-black/40 text-[10px] font-mono">
                            {resolvedHistory.length}
                        </span>
                    </button>
                </div>

                <div className="relative min-w-[160px] sm:min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search card #, name..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white/[0.03] border border-white/10 text-white text-xs placeholder-white/30 focus:outline-none focus:border-rose-400 font-mono"
                    />
                </div>
            </div>

            {/* TAB 1: OWNERSHIP DISPUTES */}
            {activeTab === 'disputes' && (
                <div className="space-y-4">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setDisputeFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${disputeFilter === 'all'
                                    ? 'bg-white/15 text-white border border-white/30'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                                }`}
                        >
                            All Active ({activeDisputes.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setDisputeFilter('open')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${disputeFilter === 'open'
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-rose-300'
                                }`}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                            <span>Action Required ({stats.pendingCount})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setDisputeFilter('in_review')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${disputeFilter === 'in_review'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-amber-300'
                                }`}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            <span>In Review ({stats.reviewCount})</span>
                        </button>
                    </div>

                    {loading ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="w-7 h-7 text-rose-400 animate-spin" />
                            <p className="text-xs font-mono text-[#94A3B8]">LOADING DISPUTES & MATCHING ASSIGNMENTS...</p>
                        </div>
                    ) : filteredActiveDisputes.length === 0 ? (
                        <div className="rounded-3xl p-10 bg-[#090E13] border border-emerald-500/30 text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <h3 className="text-base font-bold text-white">No Unresolved Card Disputes</h3>
                            <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
                                {searchQuery
                                    ? `No disputes matching query "${searchQuery}".`
                                    : 'All ownership disputes have been reviewed and verified. When a student raises a dispute during onboarding, it will immediately appear here.'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {filteredActiveDisputes.map((caseItem) => {
                                const owner = caseItem.registeredOwner;
                                const cleanClaimantPhone = (caseItem.claimantPhone || '').replace(/[^0-9]/g, '').slice(-10);
                                const cleanOwnerPhone = (owner?.phone || '').replace(/[^0-9]/g, '').slice(-10);

                                return (
                                    <div
                                        key={caseItem.id}
                                        className="rounded-3xl p-5 sm:p-6 bg-[#090E13] border border-rose-500/30 space-y-5 shadow-[0_0_35px_rgba(244,63,94,0.08)]"
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-white/10 gap-2">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <span className="px-3 py-1 rounded-xl bg-gradient-to-r from-rose-500/20 to-amber-500/20 border border-rose-500/40 font-mono font-black text-rose-300 text-sm">
                                                    DISPUTED CARD #{caseItem.laundry_number}
                                                </span>
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 ${caseItem.status === 'open'
                                                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                                        }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${caseItem.status === 'open'
                                                                ? 'bg-rose-400 animate-pulse'
                                                                : 'bg-amber-400'
                                                            }`}
                                                    />
                                                    {caseItem.status === 'open' ? 'PENDING ACTION' : 'UNDER REVIEW'}
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-mono text-[#94A3B8]">
                                                Raised on {new Date(caseItem.created_at).toLocaleString()}
                                            </span>
                                        </div>

                                        {caseItem.description && (
                                            <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/10 text-xs text-white/90 leading-relaxed">
                                                <span className="font-mono text-[#94A3B8] text-[10px] uppercase block font-bold mb-0.5">
                                                    Claimant Statement / Note:
                                                </span>
                                                <p className="whitespace-pre-wrap">{caseItem.description}</p>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {/* LEFT: CURRENT REGISTERED OWNER (STUDENT A) */}
                                            <div className="rounded-2xl p-4 bg-white/[0.02] border border-white/10 space-y-3 flex flex-col justify-between">
                                                <div className="space-y-2.5">
                                                    <div className="flex items-start justify-between">
                                                        <div>
                                                            <span className="text-[10px] font-mono font-bold uppercase text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                                                                Current Registered Owner
                                                            </span>
                                                            <h3 className="text-sm font-bold text-white mt-1">
                                                                {owner?.fullName || 'No Active Holder Found'}
                                                            </h3>
                                                            <p className="text-[11px] text-[#94A3B8] font-mono">
                                                                {owner?.email || 'No email attached'}
                                                            </p>
                                                        </div>
                                                        {owner && (
                                                            <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[10px] font-mono text-white">
                                                                {CYCLE_LABELS[owner.cycleDays] || owner.cycleDays}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                                                        <div className="p-2 rounded-lg bg-black/30">
                                                            <p className="text-[#94A3B8] text-[9px] uppercase">Phone</p>
                                                            <p className="text-white font-semibold">
                                                                {cleanOwnerPhone ? `+91 ${cleanOwnerPhone}` : 'Unset'}
                                                            </p>
                                                        </div>
                                                        <div className="p-2 rounded-lg bg-black/30">
                                                            <p className="text-[#94A3B8] text-[9px] uppercase">Registered Since</p>
                                                            <p className="text-white font-semibold">
                                                                {owner?.assignedAt
                                                                    ? new Date(owner.assignedAt).toLocaleDateString()
                                                                    : '—'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                                                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">
                                                            Registered Owner Photo on File:
                                                        </p>
                                                        {owner?.cardImageUrl ? (
                                                            <div
                                                                onClick={() => setZoomedImage(owner.cardImageUrl)}
                                                                className="relative h-32 rounded-xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center group cursor-pointer"
                                                            >
                                                                <img
                                                                    src={owner.cardImageUrl}
                                                                    alt="Registered Owner Card"
                                                                    className="w-full h-full object-cover group-hover:scale-105 transition"
                                                                />
                                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 text-white text-xs font-bold">
                                                                    <ZoomIn className="w-4 h-4" />
                                                                    <span>Inspect Photo</span>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="h-24 rounded-xl bg-white/[0.02] border border-dashed border-white/10 flex flex-col items-center justify-center text-[11px] text-[#94A3B8] text-center p-2">
                                                                <span>No card photo on file</span>
                                                                <span className="text-[9px] text-[#94A3B8]/60">(Onboarded without photo)</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="pt-2 border-t border-white/5">
                                                    {cleanOwnerPhone ? (
                                                        <a
                                                            href={`https://wa.me/91${cleanOwnerPhone}?text=${encodeURIComponent(
                                                                `Hi ${owner?.fullName || 'Student'}! Regarding your JIIT Laundry card #${caseItem.laundry_number}, another student has presented physical photo proof claiming this card. Please confirm if you hold this physical card.`
                                                            )}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="w-full py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white/90 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                                                        >
                                                            <MessageCircle className="w-3.5 h-3.5 text-cyan-400" />
                                                            <span>WhatsApp Registered Owner</span>
                                                        </a>
                                                    ) : (
                                                        <span className="text-[10px] text-[#94A3B8] font-mono block text-center py-1.5">
                                                            No WhatsApp number on profile
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* RIGHT: CLAIMANT (STUDENT B - PROVING WITH PHOTO) */}
                                            <div className="rounded-2xl p-4 bg-rose-950/20 border border-rose-500/30 space-y-3 flex flex-col justify-between">
                                                <div className="space-y-2.5">
                                                    <div className="flex items-start justify-between">
                                                        <div>
                                                            <span className="text-[10px] font-mono font-bold uppercase text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                                                                Claimant (Student B)
                                                            </span>
                                                            <h3 className="text-sm font-bold text-white mt-1">
                                                                {caseItem.student_name}
                                                            </h3>
                                                            <p className="text-[11px] text-[#94A3B8] font-mono">
                                                                {caseItem.claimantEmail || 'No email attached'}
                                                            </p>
                                                        </div>
                                                        <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-[10px] font-mono text-rose-300 font-bold">
                                                            EVIDENCE SUBMITTED
                                                        </span>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                                                        <div className="p-2 rounded-lg bg-black/30">
                                                            <p className="text-[#94A3B8] text-[9px] uppercase">Phone</p>
                                                            <p className="text-white font-semibold">
                                                                {cleanClaimantPhone ? `+91 ${cleanClaimantPhone}` : 'Unset'}
                                                            </p>
                                                        </div>
                                                        <div className="p-2 rounded-lg bg-black/30">
                                                            <p className="text-[#94A3B8] text-[9px] uppercase">Dispute Raised</p>
                                                            <p className="text-white font-semibold">
                                                                {new Date(caseItem.created_at).toLocaleDateString()}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                                                        <p className="text-[10px] font-mono text-rose-300 uppercase font-bold flex items-center justify-between">
                                                            <span>Uploaded Physical Card Proof:</span>
                                                            <span className="text-[9px] text-[#94A3B8]">Tap to enlarge</span>
                                                        </p>
                                                        {caseItem.image_url ? (
                                                            <div
                                                                onClick={() => setZoomedImage(caseItem.image_url)}
                                                                className="relative h-32 rounded-xl overflow-hidden border border-rose-500/40 bg-black/40 flex items-center justify-center group cursor-pointer shadow-inner"
                                                            >
                                                                <img
                                                                  src={caseItem.image_url}
                                                                  alt="Claimant Physical Card Proof"
                                                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                                                />
                                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 text-white text-xs font-bold">
                                                                    <ZoomIn className="w-4 h-4 text-amber-400" />
                                                                    <span>Inspect Physical Card</span>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="h-24 rounded-xl bg-white/[0.02] border border-dashed border-rose-500/30 flex items-center justify-center text-[11px] text-rose-400">
                                                                No photo uploaded
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="pt-2 border-t border-white/5">
                                                    {cleanClaimantPhone ? (
                                                        <a
                                                            href={`https://wa.me/91${cleanClaimantPhone}?text=${encodeURIComponent(
                                                                `Hi ${caseItem.student_name}! Regarding your JIIT Laundry card dispute for #${caseItem.laundry_number}, admin is reviewing your card photo.`
                                                            )}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="w-full py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white/90 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                                                        >
                                                            <MessageCircle className="w-3.5 h-3.5 text-rose-400" />
                                                            <span>WhatsApp Claimant</span>
                                                        </a>
                                                    ) : (
                                                        <span className="text-[10px] text-[#94A3B8] font-mono block text-center py-1.5">
                                                            No WhatsApp number on profile
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                                            <div className="text-[11px] text-[#94A3B8] leading-tight">
                                                <span className="font-semibold text-white">College Hostel Rule:</span>{' '}
                                                Card numbers are fixed physical tags. If awarded to Claimant, Student A is deactivated and instructed to contact Admin.
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => openDecisionModal(caseItem, 'review')}
                                                    className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                                                >
                                                    <Clock className="w-3.5 h-3.5" />
                                                    <span>Mark Under Review</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => openDecisionModal(caseItem, 'reject')}
                                                    className="px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/15 text-white/80 hover:text-white text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                                                >
                                                    <UserX className="w-3.5 h-3.5 text-rose-400" />
                                                    <span>Reject Claim</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => openDecisionModal(caseItem, 'award')}
                                                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer"
                                                >
                                                    <UserCheck className="w-4 h-4 text-slate-950" />
                                                    <span>Award Card to Claimant</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: DATABASE DUPLICATE SCANS */}
            {activeTab === 'scans' && (
                <div className="space-y-4">
                    {loading ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
                            <p className="text-xs font-mono text-[#94A3B8]">SCANNING ACTIVE ASSIGNMENTS FOR DUPLICATES...</p>
                        </div>
                    ) : dbClashes.length === 0 ? (
                        <div className="rounded-3xl p-8 bg-[#090E13] border border-emerald-500/30 text-center space-y-3">
                            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                                <ShieldCheck className="w-7 h-7" />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-base font-extrabold text-white">Zero Active Assignment Clashes!</h2>
                                <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
                                    Every active laundry card in the database belongs to exactly one student profile. No database conflicts detected.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/40 text-xs text-cyan-200 flex items-center justify-between">
                                <span className="flex items-center gap-2 font-semibold">
                                    <AlertTriangle className="w-4 h-4 text-cyan-400 shrink-0" />
                                    <span>{dbClashes.length} Duplicate Active Assignment Group(s) Detected</span>
                                </span>
                                <span className="text-[10px] font-mono text-cyan-300">Requires Admin Reassignment</span>
                            </div>

                            {dbClashes.map((clash) => (
                                <div
                                    key={clash.laundryNumber}
                                    className="rounded-3xl p-5 bg-[#090E13] border border-cyan-500/30 space-y-4 shadow-[0_0_25px_rgba(6,182,212,0.1)]"
                                >
                                    <div className="flex items-center justify-between pb-3 border-b border-white/10">
                                        <div className="flex items-center gap-3">
                                            <span className="px-3 py-1 rounded-xl bg-cyan-500/20 border border-cyan-500/40 font-mono font-black text-cyan-300 text-sm">
                                                Conflict: #{clash.laundryNumber}
                                            </span>
                                            <span className="text-xs text-[#94A3B8]">
                                                Assigned to <strong>{clash.students.length} students</strong> simultaneously
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {clash.students.map((student, idx) => {
                                            const cleanPhone = (student.phone || '').replace(/[^0-9]/g, '').slice(-10);
                                            return (
                                                <div
                                                    key={student.assignmentId}
                                                    className="rounded-2xl p-4 bg-white/[0.02] border border-white/10 space-y-3 flex flex-col justify-between"
                                                >
                                                    <div className="space-y-2">
                                                        <div className="flex items-start justify-between">
                                                            <div>
                                                                <span className="text-[10px] font-mono font-bold uppercase text-[#94A3B8]">
                                                                    Student #{idx + 1}
                                                                </span>
                                                                <h3 className="text-sm font-bold text-white">{student.fullName}</h3>
                                                                <p className="text-[11px] text-[#94A3B8] font-mono">{student.email || 'No email'}</p>
                                                            </div>
                                                            <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[10px] font-mono text-white">
                                                                {CYCLE_LABELS[student.cycleDays] || student.cycleDays}
                                                            </span>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                                                            <div className="p-2 rounded-lg bg-black/30">
                                                                <p className="text-[#94A3B8] text-[9px] uppercase">Phone</p>
                                                                <p className="text-white font-semibold">{cleanPhone || 'Unset'}</p>
                                                            </div>
                                                            <div className="p-2 rounded-lg bg-black/30">
                                                                <p className="text-[#94A3B8] text-[9px] uppercase">Assigned Date</p>
                                                                <p className="text-white font-semibold">
                                                                    {student.onboardedAt ? new Date(student.onboardedAt).toLocaleDateString() : '—'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="pt-2 border-t border-white/5 flex gap-2">
                                                        {cleanPhone && (
                                                            <a
                                                                href={`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
                                                                    `Hi ${student.fullName}! There is a conflict on your laundry number #${clash.laundryNumber}. Please send your physical laundry card photo to verify.`
                                                                )}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="p-2 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white transition"
                                                                title="WhatsApp Student"
                                                            >
                                                                <Phone className="w-3.5 h-3.5" />
                                                            </a>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setResolvingStudent(student);
                                                                setNewNumber('');
                                                                setResolveError('');
                                                            }}
                                                            className="flex-1 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                                                        >
                                                            <span>Reassign / Fix Number</span>
                                                            <ArrowRight className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 3: RESOLUTION AUDIT LOG */}
            {activeTab === 'history' && (
                <div className="space-y-4">
                    {loading ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
                            <p className="text-xs font-mono text-[#94A3B8]">LOADING RESOLUTION AUDIT LOG...</p>
                        </div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="rounded-3xl p-10 bg-[#090E13] border border-white/10 text-center space-y-2">
                            <History className="w-8 h-8 text-[#94A3B8] mx-auto" />
                            <h3 className="text-sm font-bold text-white">No Historical Decisions Found</h3>
                            <p className="text-xs text-[#94A3B8]">
                                As disputes are resolved, their audit trail and admin decision notes will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredHistory.map((h) => (
                                <div
                                    key={h.id}
                                    className="rounded-3xl p-5 bg-[#090E13] border border-emerald-500/20 space-y-3"
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <span className="px-3 py-1 rounded-xl bg-emerald-500/20 border border-emerald-500/30 font-mono font-black text-emerald-300 text-xs">
                                                CARD #{h.laundry_number}
                                            </span>
                                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                                                <CheckCircle2 className="w-3 h-3" />
                                                <span>RESOLVED</span>
                                            </span>
                                        </div>
                                        <span className="text-[11px] font-mono text-[#94A3B8]">
                                            Concluded {new Date(h.created_at).toLocaleDateString()}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 space-y-0.5">
                                            <span className="text-[10px] font-mono text-[#94A3B8] uppercase block">
                                                Claimant:
                                            </span>
                                            <span className="font-bold text-white">{h.student_name}</span>
                                            <p className="text-[11px] text-[#94A3B8] font-mono">{h.claimantEmail || '—'}</p>
                                        </div>

                                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 space-y-0.5">
                                            <span className="text-[10px] font-mono text-[#94A3B8] uppercase block">
                                                Official Admin Decision Note:
                                            </span>
                                            <p className="text-white/90 text-xs italic">
                                                &quot;{h.admin_response || 'Case resolved and verified.'}&quot;
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* TRANSACTIONAL DECISION MODAL */}
            {decisionCase && decisionType && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-white/20 shadow-[0_0_50px_rgba(0,0,0,0.8)] p-6 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div>
                                <span className="text-[10px] font-mono uppercase font-bold text-amber-400">
                                    Dispute Decision Modal
                                </span>
                                <h3 className="text-base font-extrabold text-white mt-0.5">
                                    {decisionType === 'award' && 'Award Card to Claimant'}
                                    {decisionType === 'reject' && 'Reject Ownership Claim'}
                                    {decisionType === 'review' && 'Mark Dispute Under Review'}
                                </h3>
                                <p className="text-xs text-[#94A3B8] font-mono">
                                    Target Card #{decisionCase.laundry_number}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setDecisionCase(null);
                                    setDecisionType(null);
                                }}
                                className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {decisionType === 'award' ? (
                            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-1.5 text-rose-200">
                                <p className="font-bold flex items-center gap-1.5 text-rose-300">
                                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                                    <span>Transactional Impact:</span>
                                </p>
                                <ul className="list-disc list-inside space-y-1 text-[11px] text-rose-200/90 pl-1">
                                    <li>
                                        <strong>{decisionCase.student_name}</strong> will become the active verified holder of Card #{decisionCase.laundry_number}.
                                    </li>
                                    <li>
                                        Current holder <strong>{decisionCase.registeredOwner?.fullName || 'Student A'}</strong> will have their assignment unlinked and marked inactive.
                                    </li>
                                    <li>
                                        Both students will receive real-time push and in-app alerts on their devices.
                                    </li>
                                </ul>
                            </div>
                        ) : decisionType === 'reject' ? (
                            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 text-xs text-[#94A3B8] space-y-1">
                                <p className="text-white font-semibold">Keep Current Owner Active</p>
                                <p className="text-[11px] leading-relaxed">
                                    Student A ({decisionCase.registeredOwner?.fullName || 'Registered Owner'}) will keep Card #{decisionCase.laundry_number}. Claimant {decisionCase.student_name}&apos;s dispute will be closed.
                                </p>
                            </div>
                        ) : (
                            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 leading-relaxed">
                                Keeps the dispute open while you check physical registers or contact the hostel warden. Both students will see the status as &quot;Under Review&quot;.
                            </div>
                        )}

                        {decisionError && (
                            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
                                {decisionError}
                            </div>
                        )}
                        {decisionSuccess && (
                            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{decisionSuccess}</span>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-white block">
                                Decision Note (Saved to student&apos;s ticket + Notification):
                            </label>
                            <textarea
                                rows={3}
                                value={adminNote}
                                onChange={(e) => setAdminNote(e.target.value)}
                                placeholder="State reason for resolution..."
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-amber-400"
                            />
                        </div>

                        <div className="flex gap-2 pt-2 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => {
                                    setDecisionCase(null);
                                    setDecisionType(null);
                                }}
                                disabled={processingDecision}
                                className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/70 hover:text-white text-xs font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleExecuteDecision()}
                                disabled={processingDecision}
                                className={`flex-1 py-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50 ${decisionType === 'award'
                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-md shadow-emerald-500/20'
                                        : decisionType === 'reject'
                                            ? 'bg-rose-500/25 border border-rose-500/40 text-rose-200'
                                            : 'bg-amber-500/25 border border-amber-500/40 text-amber-200'
                                    }`}
                            >
                                {processingDecision ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Applying...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Confirm Resolution</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: MANUAL REASSIGNMENT (TAB 2) */}
            {resolvingStudent && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-cyan-500/40 shadow-[0_0_40px_rgba(6,182,212,0.2)] p-5 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-2 border-b border-white/10">
                            <div>
                                <h3 className="text-sm font-extrabold text-white">Reassign Student Assignment</h3>
                                <p className="text-[11px] text-[#94A3B8]">Student: {resolvingStudent.fullName}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setResolvingStudent(null)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {resolveError && (
                            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center gap-2">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{resolveError}</span>
                            </div>
                        )}
                        {resolveSuccess && (
                            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{resolveSuccess}</span>
                            </div>
                        )}

                        <div className="space-y-3">
                            <div>
                                <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold block mb-1">
                                    Assign Correct Physical Card Number
                                </label>
                                <input
                                    type="text"
                                    value={newNumber}
                                    onChange={(e) => setNewNumber(e.target.value.toUpperCase())}
                                    placeholder="e.g. 2489"
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs font-mono uppercase focus:outline-none focus:border-cyan-400"
                                />
                            </div>

                            <p className="text-[10px] text-[#94A3B8] leading-relaxed">
                                Enter the student&apos;s actual physical card number. Their profile will be updated immediately.
                            </p>

                            <div className="flex gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setResolvingStudent(null)}
                                    className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleConfirmReassign()}
                                    disabled={savingResolution || !newNumber.trim()}
                                    className="flex-1 py-2 rounded-xl bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-bold hover:bg-cyan-500/35 transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
                                >
                                    {savingResolution ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                    <span>Confirm New Number</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* IMAGE ZOOM MODAL */}
            {zoomedImage && (
                <div
                    onClick={() => setZoomedImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
                >
                    <div className="relative max-w-2xl max-h-[90vh]">
                        <img
                            src={zoomedImage}
                            alt="Zoomed Card Proof"
                            className="max-h-[85vh] w-auto rounded-2xl object-contain border border-white/20 shadow-2xl"
                        />
                        <button
                            type="button"
                            onClick={() => setZoomedImage(null)}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}