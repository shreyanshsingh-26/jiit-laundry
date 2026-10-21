'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
    AlertTriangle,
    ShieldCheck,
    RefreshCw,
    Phone,
    ZoomIn,
    X,
    CheckCircle2,
    CalendarDays,
    Loader2,
    ArrowRight,
    Search,
} from 'lucide-react';

interface StudentProfile {
    id: string;
    full_name: string;
    email: string | null;
    whatsapp_number: string | null;
    created_at: string | null;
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

export default function CardClashesPage() {
    const supabase = createClient();

    const [clashes, setClashes] = useState<ClashGroup[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    // Zoom card image
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);

    // Reassign modal states
    const [resolvingStudent, setResolvingStudent] = useState<ClashingStudent | null>(null);
    const [newNumber, setNewNumber] = useState('');
    const [savingResolution, setSavingResolution] = useState(false);
    const [resolveError, setResolveError] = useState('');
    const [resolveSuccess, setResolveSuccess] = useState('');

    useEffect(() => {
        let isMounted = true;

        async function fetchClashes() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Fetch all active assignments
                const { data: assignments, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('id, user_id, laundry_number, cycle_days, card_image_url, created_at')
                    .eq('status', 'active');

                if (assignErr) throw assignErr;

                // 2. Fetch profiles
                const { data: profiles, error: profErr } = await supabase
                    .from('profiles')
                    .select('id, full_name, email, whatsapp_number, created_at')
                    .eq('role', 'student');

                if (profErr) throw profErr;

                const profileMap = new Map<string, StudentProfile>();
                for (const p of (profiles || []) as StudentProfile[]) {
                    profileMap.set(p.id, p);
                }

                // 3. Group by laundry_number
                const numberGroups = new Map<string, ClashingStudent[]>();
                for (const a of (assignments || []) as { id: string; user_id: string; laundry_number: string; cycle_days: string; card_image_url: string | null; created_at: string | null }[]) {
                    const cleanNum = (a.laundry_number || '').trim();
                    if (!cleanNum) continue;

                    const prof = profileMap.get(a.user_id);
                    const studentItem: ClashingStudent = {
                        assignmentId: a.id,
                        userId: a.user_id,
                        fullName: prof?.full_name || 'Unnamed Student',
                        email: prof?.email || null,
                        phone: prof?.whatsapp_number || null,
                        cycleDays: a.cycle_days || 'mon_thu',
                        cardImageUrl: a.card_image_url,
                        onboardedAt: prof?.created_at || a.created_at,
                    };

                    const existing = numberGroups.get(cleanNum) || [];
                    existing.push(studentItem);
                    numberGroups.set(cleanNum, existing);
                }

                // 4. Keep ONLY groups with 2 or more students (clashes!)
                const clashList: ClashGroup[] = [];
                for (const [laundryNum, studentsList] of numberGroups.entries()) {
                    if (studentsList.length > 1) {
                        clashList.push({
                            laundryNumber: laundryNum,
                            students: studentsList,
                        });
                    }
                }

                if (isMounted) {
                    setClashes(clashList);
                }
            } catch (err) {
                console.error('Failed to detect clashes:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchClashes();

        return () => {
            isMounted = false;
        };
    }, [refreshKey, supabase]);

    // Handle 1-click Reassign & Resolve
    async function handleConfirmReassign() {
        if (!resolvingStudent) return;
        setResolveError('');
        const cleanNo = newNumber.trim();
        if (!cleanNo) {
            setResolveError('New Laundry Number is required.');
            return;
        }

        try {
            setSavingResolution(true);

            // Verify the new number isn't also already in use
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

            // Update assignment to the new number
            const { error: updateErr } = await supabase
                .from('laundry_assignments')
                .update({ laundry_number: cleanNo })
                .eq('id', resolvingStudent.assignmentId);

            if (updateErr) throw updateErr;

            // Notify the reassigned student via bell notifications
            await supabase.from('user_notifications').insert({
                user_id: resolvingStudent.userId,
                title: 'Laundry Number Corrected',
                message: `Your laundry number clash has been resolved by Admin. Your confirmed laundry number is now #${cleanNo}.`,
                type: 'assignment_update',
            });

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

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-white/10">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                        <AlertTriangle className="w-5 h-5 text-rose-400" />
                        Card Clash Resolver
                    </h1>
                    <p className="text-xs text-[#94A3B8] font-mono mt-0.5">
                        DUPLICATE LAUNDRY NUMBER DETECTION & VERIFICATION
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setRefreshKey((k) => k + 1)}
                    disabled={refreshing}
                    className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                >
                    <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Scan for Conflicts</span>
                </button>
            </div>

            {/* Status Summary Banner */}
            {loading ? (
                <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-7 h-7 text-rose-400 animate-spin" />
                    <p className="text-xs font-mono text-[#94A3B8]">SCANNING ACTIVE LAUNDRY ASSIGNMENTS...</p>
                </div>
            ) : clashes.length === 0 ? (
                /* Zero Conflicts State */
                <div className="rounded-3xl p-8 bg-[#090E13] border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.1)] text-center space-y-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                        <ShieldCheck className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                        <h2 className="text-base font-extrabold text-white">All Clear! No Conflicts Found</h2>
                        <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
                            Every active registered student holds a unique laundry number. If two students ever claim the same number, they will automatically appear here for verification.
                        </p>
                    </div>
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] font-mono">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        <span>System Health: 100% Unique Roster</span>
                    </div>
                </div>
            ) : (
                /* Active Clashes List */
                <div className="space-y-6">
                    <div className="p-3.5 rounded-2xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between">
                        <span className="flex items-center gap-2 font-semibold">
                            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                            <span>{clashes.length} Laundry Number Conflict(s) Detected</span>
                        </span>
                        <span className="text-[10px] font-mono text-rose-300">Requires Admin Resolution</span>
                    </div>

                    {clashes.map((clash) => (
                        <div
                            key={clash.laundryNumber}
                            className="rounded-3xl p-5 bg-[#090E13] border border-rose-500/30 space-y-4 shadow-[0_0_30px_rgba(244,63,94,0.1)]"
                        >
                            {/* Clash Header */}
                            <div className="flex items-center justify-between pb-3 border-b border-white/10">
                                <div className="flex items-center gap-3">
                                    <span className="px-3 py-1 rounded-xl bg-rose-500/20 border border-rose-500/40 font-mono font-black text-rose-300 text-sm">
                                        Conflict: #{clash.laundryNumber}
                                    </span>
                                    <span className="text-xs text-[#94A3B8]">
                                        Claimed by <strong>{clash.students.length} students</strong> simultaneously
                                    </span>
                                </div>
                            </div>

                            {/* Side-by-Side Comparison Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {clash.students.map((student, idx) => {
                                    const cleanPhone = (student.phone || '').replace(/[^0-9]/g, '').slice(-10);

                                    return (
                                        <div
                                            key={student.assignmentId}
                                            className="rounded-2xl p-4 bg-white/[0.02] border border-white/10 hover:border-white/20 transition space-y-3 flex flex-col justify-between"
                                        >
                                            {/* Top info */}
                                            <div className="space-y-2">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <span className="text-[10px] font-mono font-bold uppercase text-[#94A3B8]">
                                                            Claimant #{idx + 1}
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
                                                        <p className="text-[#94A3B8] text-[9px] uppercase">Claimed Date</p>
                                                        <p className="text-white font-semibold">
                                                            {student.onboardedAt ? new Date(student.onboardedAt).toLocaleDateString() : '—'}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Card Photo Evidence */}
                                            <div className="space-y-1.5 pt-2 border-t border-white/5">
                                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">
                                                    Card Photo Evidence:
                                                </p>
                                                {student.cardImageUrl ? (
                                                    <div
                                                        onClick={() => setZoomedImage(student.cardImageUrl)}
                                                        className="relative h-32 rounded-xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center group cursor-pointer"
                                                    >
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={student.cardImageUrl}
                                                            alt="Card"
                                                            className="w-full h-full object-cover group-hover:scale-105 transition"
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 text-white text-xs font-bold">
                                                            <ZoomIn className="w-4 h-4" />
                                                            <span>Inspect Card</span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="h-24 rounded-xl bg-white/[0.02] border border-dashed border-white/10 flex items-center justify-center text-[11px] text-rose-400">
                                                        No card photo uploaded
                                                    </div>
                                                )}
                                            </div>

                                            {/* Action Buttons for this student */}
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
                                                    className="flex-1 py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                                                >
                                                    <span>Reassign This Student</span>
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

            {/* ====== REASSIGNMENT RESOLUTION MODAL ====== */}
            {resolvingStudent && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-rose-500/40 shadow-[0_0_40px_rgba(244,63,94,0.2)] p-5 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-2 border-b border-white/10">
                            <div>
                                <h3 className="text-sm font-extrabold text-white">Resolve Clash & Reassign</h3>
                                <p className="text-[11px] text-[#94A3B8]">Student: {resolvingStudent.fullName}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setResolvingStudent(null)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition"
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
                                    Assign New Unique Laundry Number
                                </label>
                                <input
                                    type="text"
                                    value={newNumber}
                                    onChange={(e) => setNewNumber(e.target.value)}
                                    placeholder="e.g. 2489"
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs font-mono focus:outline-none focus:border-rose-400"
                                />
                            </div>

                            <p className="text-[10px] text-[#94A3B8] leading-relaxed">
                                Once saved, this student will be updated to the new number, eliminating the clash. A notification will be dispatched to their account.
                            </p>

                            <div className="flex gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setResolvingStudent(null)}
                                    className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void handleConfirmReassign()}
                                    disabled={savingResolution || !newNumber.trim()}
                                    className="flex-1 py-2 rounded-xl bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-bold hover:bg-rose-500/35 transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
                                >
                                    {savingResolution ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                                    <span>Confirm New Number</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ====== IMAGE ZOOM MODAL ====== */}
            {zoomedImage && (
                <div
                    onClick={() => setZoomedImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
                >
                    <div className="relative max-w-2xl max-h-[90vh]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={zoomedImage}
                            alt="Zoomed Card"
                            className="max-h-[85vh] w-auto rounded-2xl object-contain border border-white/20 shadow-2xl"
                        />
                        <button
                            type="button"
                            onClick={() => setZoomedImage(null)}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 transition"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}