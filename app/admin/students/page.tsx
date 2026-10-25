/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
    Users,
    Search,
    RefreshCw,
    Phone,
    CreditCard,
    FileText,
    ChevronRight,
    Edit3,
    CheckCircle2,
    AlertTriangle,
    X,
    Loader2,
    ZoomIn,
    MessageCircle,
} from 'lucide-react';

type LaundryCycle = 'mon_thu' | 'tue_fri' | 'wed_sat';

interface StudentAssignment {
    id: string;
    user_id: string;
    laundry_number: string;
    cycle_days?: LaundryCycle;
    cycle?: LaundryCycle;
    status: string;
    card_image_url?: string | null;
}

interface StudentSlip {
    id: string;
    laundry_date: string;
    file_url: string;
    created_at: string;
}

interface StudentItem {
    id: string;
    full_name: string;
    email: string | null;
    whatsapp_number: string | null;
    created_at: string | null;
    assignment: StudentAssignment | null;
    slipsCount: number;
}

const CYCLE_CONFIG: Record<LaundryCycle, { label: string; days: string; color: string; bg: string; border: string }> = {
    mon_thu: {
        label: 'Cycle A',
        days: 'Mon & Thu',
        color: 'text-violet-400',
        bg: 'bg-violet-500/15',
        border: 'border-violet-500/30',
    },
    tue_fri: {
        label: 'Cycle B',
        days: 'Tue & Fri',
        color: 'text-sky-400',
        bg: 'bg-sky-500/15',
        border: 'border-sky-500/30',
    },
    wed_sat: {
        label: 'Cycle C',
        days: 'Wed & Sat',
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/15',
        border: 'border-emerald-500/30',
    },
};

export default function StudentRosterPage() {
    const supabase = useMemo(() => createClient(), []);

    const [students, setStudents] = useState<StudentItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    // Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [cycleFilter, setCycleFilter] = useState<'all' | LaundryCycle>('all');

    // Drawer and Modal states
    const [selectedStudent, setSelectedStudent] = useState<StudentItem | null>(null);
    const [studentSlips, setStudentSlips] = useState<StudentSlip[]>([]);
    const [loadingSlips, setLoadingSlips] = useState(false);
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);
    const [showConfirmModal, setShowConfirmModal] = useState(false);

    // Edit form states
    const [isEditing, setIsEditing] = useState(false);
    const [editLaundryNo, setEditLaundryNo] = useState('');
    const [editCycle, setEditCycle] = useState<LaundryCycle>('mon_thu');
    const [savingEdit, setSavingEdit] = useState(false);
    const [editError, setEditError] = useState('');
    const [editSuccess, setEditSuccess] = useState('');

    useEffect(() => {
        let isMounted = true;

        async function fetchRoster() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Fetch all student profiles
                const { data: profs, error: profErr } = await supabase
                    .from('profiles')
                    .select('id, full_name, email, whatsapp_number, created_at')
                    .eq('role', 'student')
                    .order('created_at', { ascending: false });

                if (profErr) throw profErr;

                // 2. Fetch all active laundry assignments
                const { data: assigns, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('id, user_id, laundry_number, cycle_days, status, card_image_url')
                    .eq('status', 'active');

                if (assignErr) throw assignErr;

                // 3. Fetch slips count summary
                const { data: slipsData } = await supabase
                    .from('laundry_slips')
                    .select('id, user_id');

                const assignmentMap = new Map<string, StudentAssignment>();
                for (const a of (assigns || []) as StudentAssignment[]) {
                    assignmentMap.set(a.user_id, a);
                }

                const slipCountMap = new Map<string, number>();
                for (const s of (slipsData || []) as { id: string; user_id: string }[]) {
                    slipCountMap.set(s.user_id, (slipCountMap.get(s.user_id) || 0) + 1);
                }

                const compiled: StudentItem[] = [];
                for (const p of (profs || []) as { id: string; full_name: string | null; email: string | null; whatsapp_number: string | null; created_at: string | null }[]) {
                    compiled.push({
                        id: p.id,
                        full_name: p.full_name || 'Unnamed Student',
                        email: p.email,
                        whatsapp_number: p.whatsapp_number,
                        created_at: p.created_at,
                        assignment: assignmentMap.get(p.id) || null,
                        slipsCount: slipCountMap.get(p.id) || 0,
                    });
                }

                if (isMounted) {
                    setStudents(compiled);
                }
            } catch (err) {
                console.error('Failed to load roster:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchRoster();

        return () => {
            isMounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]);

    // Live Realtime sync for student roster changes
    useEffect(() => {
        const channel = supabase
            .channel('admin_students_realtime')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'laundry_assignments' },
                () => setRefreshKey((k) => k + 1)
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'profiles' },
                () => setRefreshKey((k) => k + 1)
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    // Open Student Modal and fetch their slips history
    async function handleSelectStudent(student: StudentItem) {
        setSelectedStudent(student);
        setIsEditing(false);
        setEditError('');
        setEditSuccess('');

        const currentCycle = student.assignment?.cycle_days || student.assignment?.cycle || 'mon_thu';
        setEditLaundryNo(student.assignment?.laundry_number || '');
        setEditCycle(currentCycle);

        try {
            setLoadingSlips(true);
            const { data } = await supabase
                .from('laundry_slips')
                .select('id, laundry_date, file_url, created_at')
                .eq('user_id', student.id)
                .gt('expires_at', new Date().toISOString())
                .order('laundry_date', { ascending: false });

            setStudentSlips((data as StudentSlip[]) || []);
        } catch (err) {
            console.error('Error fetching student slips:', err);
        } finally {
            setLoadingSlips(false);
        }
    }

    // Save Reassignment and Dispatch Notification
    function handleTriggerConfirmation() {
        if (!selectedStudent) return;
        setEditError('');
        const cleanNo = editLaundryNo.trim();
        if (!cleanNo) {
            setEditError('Laundry Number is required.');
            return;
        }
        setShowConfirmModal(true);
    }

    async function handleConfirmSave() {
        if (!selectedStudent) return;
        setEditError('');
        setEditSuccess('');

        const cleanNo = editLaundryNo.trim();
        const cycleDaysLabel = CYCLE_CONFIG[editCycle]?.days || 'Mon & Thu';

        try {
            setSavingEdit(true);

            // Duplicate validation check: verify no other student has this number
            const { data: duplicate } = await supabase
                .from('laundry_assignments')
                .select('id, user_id')
                .eq('laundry_number', cleanNo)
                .eq('status', 'active')
                .neq('user_id', selectedStudent.id)
                .maybeSingle();

            if (duplicate) {
                setShowConfirmModal(false);
                setEditError(`Laundry #${cleanNo} is already assigned to another student!`);
                setSavingEdit(false);
                return;
            }

            // 1. Update assignment in DB
            if (selectedStudent.assignment?.id) {
                const { error: updateErr } = await supabase
                    .from('laundry_assignments')
                    .update({
                        laundry_number: cleanNo,
                        cycle_days: editCycle,
                    })
                    .eq('id', selectedStudent.assignment.id);

                if (updateErr) throw updateErr;
            } else {
                const { error: insertErr } = await supabase
                    .from('laundry_assignments')
                    .insert({
                        user_id: selectedStudent.id,
                        laundry_number: cleanNo,
                        cycle_days: editCycle,
                        status: 'active',
                    });

                if (insertErr) throw insertErr;
            }

            // 2. Dispatch in-app notification to student
            await supabase.from('user_notifications').insert({
                user_id: selectedStudent.id,
                title: 'Laundry Details Updated',
                message: `Your Laundry Number is now #${cleanNo} and your drop days are ${cycleDaysLabel}.`,
                type: 'assignment_update',
            });

            // Trigger 6: Dispatch Web Push notification to student's registered devices
            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'laundry_override',
                        payload: {
                            studentUserId: selectedStudent.id,
                            laundryNumber: cleanNo,
                            cycleLabel: cycleDaysLabel,
                        },
                    }),
                });
            } catch (pushErr) {
                console.warn('Could not dispatch push notification for laundry override:', pushErr);
            }

            // 3. Write to audit activity trail for Overview and Pulse stream
            try {
                const { data: { user: adminUser } } = await supabase.auth.getUser();
                if (adminUser) {
                    await supabase.from('activity_logs').insert({
                        user_id: adminUser.id,
                        actor_name: adminUser.email || 'Admin',
                        event_type: 'student_updated',
                        description: `Updated ${selectedStudent.full_name}: Laundry #${cleanNo} (${cycleDaysLabel})`,
                        meta: {
                            student_id: selectedStudent.id,
                            student_name: selectedStudent.full_name,
                            laundry_number: cleanNo,
                            cycle: editCycle,
                        },
                        created_at: new Date().toISOString(),
                    });
                }
            } catch (auditErr) {
                console.error('Audit trail logging failed:', auditErr);
            }

            // 4. Immediately update local state so numbers change instantly on screen
            setSelectedStudent((prev) => {
                if (!prev) return null;
                return {
                    ...prev,
                    assignment: prev.assignment
                        ? {
                            ...prev.assignment,
                            laundry_number: cleanNo,
                            cycle_days: editCycle,
                        }
                        : {
                            id: 'new',
                            user_id: prev.id,
                            laundry_number: cleanNo,
                            cycle_days: editCycle,
                            status: 'active',
                        },
                };
            });

            // 5. Close confirmation modal AND edit form
            setShowConfirmModal(false);
            setIsEditing(false);
            setEditSuccess(`Updated! #${cleanNo} · ${cycleDaysLabel}`);
            setRefreshKey((k) => k + 1);
        } catch (err) {
            console.error('Failed to update assignment:', err);
            setShowConfirmModal(false);
            setEditError('Failed to save changes. Try again.');
        } finally {
            setSavingEdit(false);
        }
    }

    // Client-side search and filtering
    const filteredStudents = students.filter((s) => {
        const assignedCycle = s.assignment?.cycle_days || s.assignment?.cycle;
        if (cycleFilter !== 'all' && assignedCycle !== cycleFilter) return false;

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            const nameMatch = s.full_name.toLowerCase().includes(q);
            const numMatch = s.assignment?.laundry_number?.toLowerCase().includes(q);
            const phoneMatch = s.whatsapp_number?.toLowerCase().includes(q);
            return nameMatch || numMatch || phoneMatch;
        }

        return true;
    });

    // Cycle stats breakdown
    const cycleACount = students.filter((s) => (s.assignment?.cycle_days || s.assignment?.cycle) === 'mon_thu').length;
    const cycleBCount = students.filter((s) => (s.assignment?.cycle_days || s.assignment?.cycle) === 'tue_fri').length;
    const cycleCCount = students.filter((s) => (s.assignment?.cycle_days || s.assignment?.cycle) === 'wed_sat').length;

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    {/* Glowing Icon Squircle */}
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0 shadow-[0_0_20px_rgba(56,189,248,0.2)]">
                        <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                Student Roster
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                                {students.length} ENROLLED
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            VERIFIED HOSTEL MATES &amp; LAUNDRY ASSIGNMENTS
                        </p>
                    </div>
                </div>

                {/* Desktop Only: Refresh Roster */}
                <button
                    type="button"
                    onClick={() => setRefreshKey((k) => k + 1)}
                    disabled={refreshing}
                    className="hidden lg:flex px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                    <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh Roster</span>
                </button>
            </div>

            {/* Quick Cycle Stats Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-2xl bg-[#090E13] border border-white/10 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase">Total Students</p>
                        <p className="text-lg font-black text-white font-mono mt-0.5">{students.length}</p>
                    </div>
                    <Users className="w-5 h-5 text-white/40" />
                </div>
                <div className="p-3 rounded-2xl bg-[#090E13] border border-violet-500/20 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-mono text-violet-300 uppercase">Cycle A (Mon/Thu)</p>
                        <p className="text-lg font-black text-violet-400 font-mono mt-0.5">{cycleACount}</p>
                    </div>
                    <span className="text-xs font-bold font-mono text-violet-400">A</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#090E13] border border-sky-500/20 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-mono text-sky-300 uppercase">Cycle B (Tue/Fri)</p>
                        <p className="text-lg font-black text-sky-400 font-mono mt-0.5">{cycleBCount}</p>
                    </div>
                    <span className="text-xs font-bold font-mono text-sky-400">B</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#090E13] border border-emerald-500/20 flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-mono text-emerald-300 uppercase">Cycle C (Wed/Sat)</p>
                        <p className="text-lg font-black text-emerald-400 font-mono mt-0.5">{cycleCCount}</p>
                    </div>
                    <span className="text-xs font-bold font-mono text-emerald-400">C</span>
                </div>
            </div>

            {/* Search Bar & Cycle Filter Pills */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name, laundry #, or WhatsApp phone..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#090E13] border border-white/10 text-white text-xs placeholder-white/30 focus:outline-none focus:border-sky-500/50 transition"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {/* Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    <button
                        type="button"
                        onClick={() => setCycleFilter('all')}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${cycleFilter === 'all'
                            ? 'bg-white/15 text-white border border-white/30'
                            : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                            }`}
                    >
                        All ({students.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setCycleFilter('mon_thu')}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${cycleFilter === 'mon_thu'
                            ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                            : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-violet-300'
                            }`}
                    >
                        Cycle A
                    </button>
                    <button
                        type="button"
                        onClick={() => setCycleFilter('tue_fri')}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${cycleFilter === 'tue_fri'
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-sky-300'
                            }`}
                    >
                        Cycle B
                    </button>
                    <button
                        type="button"
                        onClick={() => setCycleFilter('wed_sat')}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${cycleFilter === 'wed_sat'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-emerald-300'
                            }`}
                    >
                        Cycle C
                    </button>
                </div>
            </div>

            {/* Students Grid */}
            {loading ? (
                <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                    <Loader2 className="w-7 h-7 text-sky-400 animate-spin" />
                    <p className="text-xs font-mono text-[#94A3B8]">LOADING HOSTEL ROSTER...</p>
                </div>
            ) : filteredStudents.length === 0 ? (
                <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 text-center space-y-2">
                    <Users className="w-8 h-8 text-white/30 mx-auto" />
                    <p className="text-sm font-bold text-white">No students matched</p>
                    <p className="text-xs text-[#94A3B8]">Try adjusting your search query or cycle filter.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredStudents.map((st) => {
                        const cycleKey = (st.assignment?.cycle_days || st.assignment?.cycle || 'mon_thu') as LaundryCycle;
                        const cycleConfig = CYCLE_CONFIG[cycleKey] || CYCLE_CONFIG.mon_thu;
                        const cleanPhone = (st.whatsapp_number || '').replace(/[^0-9]/g, '');

                        return (
                            <div
                                key={st.id}
                                onClick={() => void handleSelectStudent(st)}
                                className="rounded-3xl p-5 bg-[#090E13] border border-white/10 hover:border-sky-500/40 hover:shadow-[0_0_25px_rgba(56,189,248,0.12)] transition flex flex-col justify-between space-y-4 cursor-pointer group"
                            >
                                {/* Card Top Row */}
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center font-bold text-sky-400 shrink-0 text-sm">
                                            {st.full_name.charAt(0).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-bold text-white truncate group-hover:text-sky-300 transition">
                                                {st.full_name}
                                            </h3>
                                            <p className="text-[11px] text-[#94A3B8] truncate">{st.email || 'No email'}</p>
                                        </div>
                                    </div>

                                    {/* Laundry Number Badge */}
                                    <div className="text-right shrink-0">
                                        <span className="inline-block px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 font-mono font-black text-amber-300 text-xs">
                                            #{st.assignment?.laundry_number || 'UNSET'}
                                        </span>
                                    </div>
                                </div>

                                {/* Card Middle Details */}
                                <div className="space-y-2 pt-2 border-t border-white/5">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-[#94A3B8] font-mono">Assigned Cycle</span>
                                        <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${cycleConfig.bg} ${cycleConfig.border} border ${cycleConfig.color}`}>
                                            {cycleConfig.label} ({cycleConfig.days})
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-[#94A3B8] font-mono">Slips in Vault</span>
                                        <span className="text-white font-mono font-semibold flex items-center gap-1">
                                            <FileText className="w-3 h-3 text-sky-400" />
                                            {st.slipsCount} active
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-[#94A3B8] font-mono">Card Photo</span>
                                        <span className={`font-mono text-[10px] ${st.assignment?.card_image_url ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {st.assignment?.card_image_url ? 'Attached' : 'Not uploaded'}
                                        </span>
                                    </div>
                                </div>

                                {/* Card Footer Actions */}
                                <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
                                    {cleanPhone ? (
                                        <a
                                            href={`https://wa.me/${cleanPhone.startsWith('91') ? cleanPhone : '91' + cleanPhone}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            onClick={(e) => e.stopPropagation()}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-300 text-[11px] font-semibold transition"
                                        >
                                            <Phone className="w-3 h-3" />
                                            <span>WhatsApp</span>
                                        </a>
                                    ) : (
                                        <span className="text-[10px] font-mono text-[#94A3B8]">No phone saved</span>
                                    )}

                                    <span className="text-[11px] text-sky-400 font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition">
                                        <span>Manage</span>
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* STUDENT DETAIL & EDIT DRAWER / MODAL */}
            {selectedStudent && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0D1117] border border-white/20 shadow-[0_0_50px_rgba(0,0,0,0.8)] p-6 space-y-6 animate-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center font-black text-sky-400 text-lg">
                                    {selectedStudent.full_name.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                    <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                                        <span>{selectedStudent.full_name}</span>
                                        <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/30 text-amber-300 font-mono text-xs">
                                            #{selectedStudent.assignment?.laundry_number || 'UNSET'}
                                        </span>
                                    </h2>
                                    <p className="text-xs text-[#94A3B8] font-mono mt-0.5">{selectedStudent.email || 'No email'}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedStudent(null)}
                                className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Quick Contact & Info Grid */}
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase">WhatsApp Contact</p>
                                <p className="text-white font-semibold font-mono">
                                    {selectedStudent.whatsapp_number
                                        ? selectedStudent.whatsapp_number.replace(/^\+?91/, '').replace(/[^0-9]/g, '').slice(-10)
                                        : 'Not provided'}
                                </p>
                            </div>
                            <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase">Onboarding Date</p>
                                <p className="text-white font-semibold font-mono">
                                    {selectedStudent.created_at ? new Date(selectedStudent.created_at).toLocaleDateString() : '—'}
                                </p>
                            </div>
                        </div>

                        {/* Admin Power Action: Edit Laundry # and Cycle */}
                        <div className="p-4 rounded-2xl bg-sky-950/20 border border-sky-500/30 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] sm:text-xs font-bold text-sky-300 flex items-center gap-1.5 uppercase font-mono truncate">
                                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                    <span>Assignment Controls</span>
                                </span>
                                {!isEditing ? (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditing(true)}
                                        className="text-xs font-bold text-sky-400 hover:text-sky-300 underline cursor-pointer shrink-0"
                                    >
                                        Edit Details
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsEditing(false);
                                            setEditError('');
                                        }}
                                        className="text-xs text-[#94A3B8] hover:text-white shrink-0"
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>

                            {editError && (
                                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300 flex items-center gap-2">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{editError}</span>
                                </div>
                            )}

                            {editSuccess && (
                                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                                    <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
                                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                                        <span>{editSuccess}</span>
                                    </div>
                                    <p className="text-[11px] text-[#94A3B8]">
                                        In-app notification sent to student&apos;s bell inbox.
                                    </p>

                                    {/* Optional WhatsApp Ping Button */}
                                    {selectedStudent.whatsapp_number && (
                                        <a
                                            href={`https://wa.me/${selectedStudent.whatsapp_number.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                                                `Hi ${selectedStudent.full_name}!\n\nYour laundry details have been updated by JIIT Laundry Desk:\n• Laundry #: #${editLaundryNo.trim()}\n• Assigned Days: ${CYCLE_CONFIG[editCycle]?.days}\n\nPlease check your app at: jiitlaundry.vercel.app/record`
                                            )}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="w-full py-2 px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center justify-center gap-2 transition"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            <span>Update Student on WhatsApp</span>
                                        </a>
                                    )}
                                </div>
                            )}

                            {!isEditing ? (
                                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex flex-col justify-between">
                                        <span className="text-[10px] text-[#94A3B8] uppercase">Laundry Number</span>
                                        <span className="text-white font-black text-sm mt-0.5">
                                            #{selectedStudent.assignment?.laundry_number || 'UNSET'}
                                        </span>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 flex flex-col justify-between">
                                        <span className="text-[10px] text-[#94A3B8] uppercase">Assigned Days</span>
                                        <span className="text-white font-bold text-xs mt-0.5">
                                            {CYCLE_CONFIG[selectedStudent.assignment?.cycle_days || 'mon_thu']?.days || 'Mon & Thu'}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3 pt-1">
                                    <div>
                                        <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold block mb-1">
                                            Assigned Laundry Number
                                        </label>
                                        <input
                                            type="text"
                                            value={editLaundryNo}
                                            onChange={(e) => setEditLaundryNo(e.target.value)}
                                            placeholder="e.g. 42"
                                            className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs font-mono focus:outline-none focus:border-sky-400"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold block mb-1">
                                            Reassign Cycle
                                        </label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {(['mon_thu', 'tue_fri', 'wed_sat'] as LaundryCycle[]).map((cKey) => {
                                                const c = CYCLE_CONFIG[cKey];
                                                return (
                                                    <button
                                                        key={cKey}
                                                        type="button"
                                                        onClick={() => setEditCycle(cKey)}
                                                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${editCycle === cKey
                                                            ? `${c.bg} ${c.border} text-white font-bold`
                                                            : 'bg-white/[0.02] border-white/5 text-[#94A3B8] hover:text-white'
                                                            }`}
                                                    >
                                                        <p className="text-xs font-bold font-mono">{c.days}</p>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleTriggerConfirmation}
                                        disabled={savingEdit}
                                        className="w-full py-2.5 rounded-xl bg-sky-500/20 border border-sky-500/35 text-sky-200 text-xs font-bold hover:bg-sky-500/30 transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Save & Update Details</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Physical Card Photo Preview */}
                        <div className="space-y-2">
                            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                                <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                                <span>Physical Laundry Card</span>
                            </h4>
                            {selectedStudent.assignment?.card_image_url ? (
                                <div
                                    onClick={() => setZoomedImage(selectedStudent.assignment?.card_image_url || null)}
                                    className="relative rounded-2xl overflow-hidden border border-white/10 group cursor-pointer h-40 bg-black/40 flex items-center justify-center"
                                >
                                    <img
                                        src={selectedStudent.assignment.card_image_url}
                                        alt="Laundry Card"
                                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                    />
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 text-white text-xs font-bold">
                                        <ZoomIn className="w-4 h-4" />
                                        <span>Click to Zoom</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-center text-xs text-[#94A3B8]">
                                    No physical card photo uploaded by student yet.
                                </div>
                            )}
                        </div>

                        {/* Slips Vault History */}
                        <div className="space-y-2">
                            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-sky-400" />
                                <span>Recent 14-Day Slips History ({studentSlips.length})</span>
                            </h4>

                            {loadingSlips ? (
                                <div className="p-4 text-center">
                                    <Loader2 className="w-5 h-5 text-sky-400 animate-spin mx-auto" />
                                </div>
                            ) : studentSlips.length === 0 ? (
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-center text-xs text-[#94A3B8]">
                                    No slips currently in the 14-day rolling vault.
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {studentSlips.map((slip) => (
                                        <div
                                            key={slip.id}
                                            onClick={() => setZoomedImage(slip.file_url)}
                                            className="rounded-xl overflow-hidden border border-white/10 bg-black/40 p-1.5 space-y-1 cursor-pointer group hover:border-sky-500/40 transition"
                                        >
                                            <div className="h-20 rounded-lg overflow-hidden bg-white/[0.02]">
                                                <img
                                                    src={slip.file_url}
                                                    alt="Slip"
                                                    className="w-full h-full object-cover group-hover:scale-105 transition"
                                                />
                                            </div>
                                            <p className="text-[10px] font-mono text-center text-white/80 font-bold">
                                                {slip.laundry_date}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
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
                            alt="Zoomed"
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

            {/* CONFIRMATION POPUP */}
            {showConfirmModal && selectedStudent && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-sky-500/40 shadow-[0_0_40px_rgba(56,189,248,0.2)] p-5 space-y-4 animate-in zoom-in-95 duration-200">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-extrabold text-white">Confirm Assignment Change</h3>
                                <p className="text-[11px] text-[#94A3B8]">Student: {selectedStudent.full_name}</p>
                            </div>
                        </div>

                        {/* Summary of changes */}
                        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2 text-xs font-mono">
                            <div className="flex justify-between items-center">
                                <span className="text-[#94A3B8]">New Laundry #:</span>
                                <span className="text-amber-300 font-black text-sm">#{editLaundryNo.trim()}</span>
                            </div>
                            <div className="border-t border-white/5" />
                            <div className="flex justify-between items-center">
                                <span className="text-[#94A3B8]">Assigned Days:</span>
                                <span className="text-white font-bold">{CYCLE_CONFIG[editCycle]?.days}</span>
                            </div>
                        </div>

                        <p className="text-[10px] text-[#94A3B8] leading-relaxed">
                            This will notify the student and update their active roster record immediately.
                        </p>

                        <div className="flex gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                disabled={savingEdit}
                                className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleConfirmSave()}
                                disabled={savingEdit}
                                className="flex-1 py-2 rounded-xl bg-sky-500/25 border border-sky-500/40 text-sky-200 text-xs font-bold hover:bg-sky-500/35 transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                                {savingEdit ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Updating...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Confirm & Update</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}