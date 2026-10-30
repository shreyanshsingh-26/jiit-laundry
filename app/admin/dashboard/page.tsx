/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    Shield,
    Loader2,
    LayoutDashboard,
    Users,
    Radio,
    ShieldAlert,
    Lightbulb,
    Search,
    ChevronRight,
    X,
    CheckCircle2,
    ToggleLeft,
    ToggleRight,
    RefreshCw,
    LogOut,
    Sparkles,
    Check,
    FileText,
    Activity,
    AlertTriangle,
    ExternalLink,
    Bell,
    Send,
    Sun,
    Clock,
    AlertCircle,
} from 'lucide-react';

interface StudentProfile {
    id: string;
    name?: string;
    full_name?: string;
    email?: string;
    room_number?: string;
    floor?: string;
    phone?: string;
}

interface LaundryAssignment {
    id: string;
    user_id: string;
    laundry_number: string;
    cycle_days?: string;
    cycle?: string;
    status: string;
    card_image_url?: string;
    profiles?: StudentProfile;
}

interface ReportItem {
    id: string;
    ticket_id?: string;
    user_id: string;
    student_name?: string;
    laundry_number?: string;
    cycle?: string;
    category: string;
    title?: string;
    description: string;
    incident_date?: string;
    image_url?: string;
    image_urls?: string[];
    status: string;
    admin_response?: string | null;
    created_at: string;
}

interface Notice {
    id: string;
    content: string;
    urgency?: string;
    author_name?: string;
    upvotes?: number;
    created_at: string;
    is_official?: boolean;
    user_id?: string;
}

interface CounterOverride {
    id?: string;
    is_override: boolean;
    reason?: string;
    updated_at?: string;
}

const OVERRIDE_PRESETS = [
    'Diwali / Festive Break',
    'End-Sem Exams',
    'Staff Leave',
    'Rain / Waterlogging',
    'Maintenance Work',
    'Hostel Cleaning Day',
];

const TAB_CONFIG = [
    { id: 'overview', icon: LayoutDashboard, label: 'Overview', color: 'text-violet-400', glow: 'shadow-[0_0_15px_rgba(139,92,246,0.35)]', border: 'border-violet-500/40', bg: 'bg-violet-500/15' },
    { id: 'counter', icon: Radio, label: 'Counter Desk', color: 'text-emerald-400', glow: 'shadow-[0_0_15px_rgba(52,211,153,0.35)]', border: 'border-emerald-500/40', bg: 'bg-emerald-500/15' },
    { id: 'students', icon: Users, label: 'Students', color: 'text-sky-400', glow: 'shadow-[0_0_15px_rgba(56,189,248,0.35)]', border: 'border-sky-500/40', bg: 'bg-sky-500/15' },
    { id: 'clashes', icon: AlertTriangle, label: 'Clashes', color: 'text-rose-400', glow: 'shadow-[0_0_15px_rgba(251,113,133,0.35)]', border: 'border-rose-500/40', bg: 'bg-rose-500/15' },
    { id: 'moddesk', icon: ShieldAlert, label: 'Mod Desk', color: 'text-amber-400', glow: 'shadow-[0_0_15px_rgba(251,191,36,0.35)]', border: 'border-amber-500/40', bg: 'bg-amber-500/15' },
    { id: 'ideas', icon: Lightbulb, label: 'Ideas', color: 'text-fuchsia-400', glow: 'shadow-[0_0_15px_rgba(232,121,249,0.35)]', border: 'border-fuchsia-500/40', bg: 'bg-fuchsia-500/15' },
] as const;

type TabId = typeof TAB_CONFIG[number]['id'];

function timeAgo(dateStr: string) {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

export default function AdminDashboard() {
    const router = useRouter();
    const supabase = createClient();

    const [checking, setChecking] = useState(true);
    const [adminEmail, setAdminEmail] = useState('');
    const [activeTab, setActiveTab] = useState<TabId>('overview');

    // Overview Stats
    const [totalStudents, setTotalStudents] = useState(0);
    const [slipsToday, setSlipsToday] = useState(0);
    const [pendingReports, setPendingReports] = useState(0);
    const [refreshing, setRefreshing] = useState(false);

    // Students
    const [students, setStudents] = useState<LaundryAssignment[]>([]);
    const [studentSearch, setStudentSearch] = useState('');
    const [selectedStudent, setSelectedStudent] = useState<LaundryAssignment | null>(null);
    const [studentSlips, setStudentSlips] = useState<{ id: string; file_url?: string; created_at: string; laundry_date: string }[]>([]);
    const [loadingSlips, setLoadingSlips] = useState(false);
    const [editNumber, setEditNumber] = useState('');
    const [editCycle, setEditCycle] = useState('');
    const [savingStudent, setSavingStudent] = useState(false);

    // Clashes
    const [clashes, setClashes] = useState<{ number: string; students: LaundryAssignment[] }[]>([]);

    // Counter Override
    const [override, setOverride] = useState<CounterOverride>({ is_override: false, reason: '' });
    const [customReason, setCustomReason] = useState('');
    const [savingOverride, setSavingOverride] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Mod Desk (Reports)
    const [reports, setReports] = useState<ReportItem[]>([]);
    const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'resolved'>('all');
    const [resolvingId, setResolvingId] = useState<string | null>(null);

    // ─── Manual Push Notification Failsafe State ─────────────────────────────────
    const [pushModalOpen, setPushModalOpen] = useState(false);
    const [pushTarget, setPushTarget] = useState<'morning' | 'reminder' | null>(null);
    const [dispatchingPush, setDispatchingPush] = useState(false);
    const [lastDispatched, setLastDispatched] = useState<{ morning?: string; reminder?: string }>({});

    const showToast = (msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 3500);
    };

    // ─── Manual Push Dispatch Handler ───────────────────────────────────────────
    const handleConfirmPush = async () => {
        if (!pushTarget) return;
        try {
            setDispatchingPush(true);
            const endpoint = pushTarget === 'morning'
                ? '/api/cron/laundry-morning?test=jiit2026'
                : '/api/cron/laundry-reminder?test=jiit2026';

            const res = await fetch(endpoint);
            const data = await res.json();

            const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            setLastDispatched((prev) => ({ ...prev, [pushTarget]: timeStr }));

            if (data.success) {
                showToast(`🚀 ${pushTarget === 'morning' ? '10 AM Morning Reminder' : '3 PM Counter Alert'} sent to ${data.count ?? data.delivered ?? 'targeted'} students!`);
            } else {
                showToast(`⚠️ Push response: ${data.message || data.error || 'Triggered'}`);
            }
            setPushModalOpen(false);
            setPushTarget(null);
        } catch (err) {
            console.error('Manual push dispatch failed:', err);
            showToast('❌ Failed to trigger push. Check internet connection.');
        } finally {
            setDispatchingPush(false);
        }
    };

    // ─── Data Loaders ────────────────────────────────────────────────────────────
    const loadData = useCallback(async () => {
        setRefreshing(true);
        try {
            // 1. Counter Override
            const { data: ovData } = await supabase
                .from('counter_overrides')
                .select('*')
                .order('updated_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (ovData) {
                setOverride(ovData as CounterOverride);
                setCustomReason(ovData.reason || '');
            }

            // 2. Count Total Profiles directly from data.length (will be 3)
            const { data: profs } = await supabase
                .from('profiles')
                .select('id');
            if (profs) {
                setTotalStudents(profs.length);
            }

            // 3. Count Total Slips (will be 2)
            const { data: slips } = await supabase
                .from('laundry_slips')
                .select('id');
            if (slips) {
                setSlipsToday(slips.length);
            }

            // 4. Count Pending Helpdesk Tickets (will be 0)
            const { data: reps } = await supabase
                .from('reports')
                .select('id')
                .eq('status', 'pending');
            if (reps) {
                setPendingReports(reps.length);
            }

            // 5. Load students & assignments safely (no broken relationship joins)
            const { data: assignData } = await supabase
                .from('laundry_assignments')
                .select('*')
                .order('laundry_number', { ascending: true });

            const { data: allProfiles } = await supabase
                .from('profiles')
                .select('*');

            if (assignData && allProfiles) {
                const combined = assignData.map((a) => ({
                    ...a,
                    profiles: allProfiles.find((p) => p.id === a.user_id),
                }));
                setStudents(combined as unknown as LaundryAssignment[]);

                // Compute clashes
                const numberMap: Record<string, LaundryAssignment[]> = {};
                combined.forEach((s) => {
                    const num = s.laundry_number?.trim();
                    if (num) {
                        if (!numberMap[num]) numberMap[num] = [];
                        numberMap[num].push(s as unknown as LaundryAssignment);
                    }
                });
                const clashList = Object.entries(numberMap)
                    .filter(([, arr]) => arr.length > 1)
                    .map(([number, clashStudents]) => ({ number, students: clashStudents }));
                setClashes(clashList);
            }
        } catch (err) {
            console.error('Error loading dashboard data:', err);
        } finally {
            setRefreshing(false);
        }
    }, [supabase]);

    // ─── Auth Verification & Auto Load ───────────────────────────────────────────
    useEffect(() => {
        async function checkAuth() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.replace('/login');
                    return;
                }

                const email = (user.email || '').toLowerCase().trim();
                setAdminEmail(email);

                const ADMIN_EMAILS = [
                    'shreyxnshsingh@gmail.com',
                    'jiitpool@gmail.com',
                    'jiitlaundry.help@gmail.com',
                ];

                const isWhitelisted = ADMIN_EMAILS.includes(email);

                const { data: profile } = await supabase
                    .from('profiles')
                    .select('role')
                    .eq('id', user.id)
                    .maybeSingle();

                if (!isWhitelisted && profile?.role !== 'admin') {
                    router.replace('/record');
                    return;
                }

                setChecking(false);
                loadData();
            } catch (err) {
                console.error('Admin Auth Check Failed:', err);
                router.replace('/record');
            }
        }
        checkAuth();
    }, [router, supabase, loadData]);

    // ─── Counter Override Master Actions ─────────────────────────────────────────
    const handleSetOverride = async (enable: boolean, reasonToUse?: string) => {
        try {
            setSavingOverride(true);
            const finalReason = (reasonToUse ?? customReason).trim() || 'Counter closed today.';

            let res;
            if (override.id) {
                res = await supabase
                    .from('counter_overrides')
                    .update({
                        is_override: enable,
                        reason: finalReason,
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', override.id)
                    .select()
                    .single();
            } else {
                res = await supabase
                    .from('counter_overrides')
                    .insert({
                        is_override: enable,
                        reason: finalReason,
                        updated_at: new Date().toISOString(),
                    })
                    .select()
                    .single();
            }

            if (res.error) throw res.error;

            setOverride({
                id: res.data?.id || override.id,
                is_override: enable,
                reason: finalReason,
                updated_at: new Date().toISOString(),
            });

            showToast(
                enable
                    ? `🔴 Counter set to CLOSED: "${finalReason}" is now live for students!`
                    : '🟢 Counter RESTORED: Standard schedule (4:00 – 6:30 PM) is now active.'
            );
        } catch (err) {
            console.error('Failed to update counter override:', err);
            alert('Failed to update counter status.');
        } finally {
            setSavingOverride(false);
        }
    };

    // ─── Student Slips Inspector ─────────────────────────────────────────────────
    const inspectStudent = async (student: LaundryAssignment) => {
        setSelectedStudent(student);
        setEditNumber(student.laundry_number);
        setEditCycle(student.cycle_days || student.cycle || 'mon_thu');
        setLoadingSlips(true);
        try {
            const { data } = await supabase
                .from('laundry_slips')
                .select('*')
                .eq('user_id', student.user_id)
                .order('created_at', { ascending: false });
            if (data) {
                setStudentSlips(data);
            }
        } catch (err) {
            console.error('Failed to fetch student slips:', err);
        } finally {
            setLoadingSlips(false);
        }
    };

    const handleSaveStudent = async () => {
        if (!selectedStudent) return;
        try {
            setSavingStudent(true);
            const { error } = await supabase
                .from('laundry_assignments')
                .update({
                    laundry_number: editNumber.trim(),
                    cycle_days: editCycle,
                    cycle: editCycle,
                })
                .eq('id', selectedStudent.id);

            if (error) throw error;

            setStudents((prev) =>
                prev.map((s) =>
                    s.id === selectedStudent.id
                        ? { ...s, laundry_number: editNumber.trim(), cycle_days: editCycle, cycle: editCycle }
                        : s
                )
            );
            setSelectedStudent((prev) =>
                prev ? { ...prev, laundry_number: editNumber.trim(), cycle_days: editCycle, cycle: editCycle } : null
            );
            showToast('Student laundry number and cycle updated!');
        } catch (err) {
            console.error('Failed to update student:', err);
            alert('Could not update student assignment.');
        } finally {
            setSavingStudent(false);
        }
    };

    // ─── Resolve Report ──────────────────────────────────────────────────────────
    const handleResolveReport = async (id: string) => {
        try {
            setResolvingId(id);
            const { error } = await supabase
                .from('reports')
                .update({ status: 'resolved' })
                .eq('id', id);
            if (error) throw error;
            setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'resolved' } : r)));
            setPendingReports((prev) => Math.max(0, prev - 1));
            showToast('Ticket marked as Resolved!');
        } catch (err) {
            console.error('Failed to resolve report:', err);
        } finally {
            setResolvingId(null);
        }
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.replace('/login');
    };

    if (checking) {
        return (
            <div className="min-h-screen bg-[#07090E] flex flex-col items-center justify-center gap-3 text-white">
                <Loader2 className="w-10 h-10 text-violet-400 animate-spin" />
                <p className="text-xs font-mono tracking-widest text-slate-400 uppercase">Securing Session...</p>
            </div>
        );
    }

    const filteredStudents = students.filter((s) => {
        const query = studentSearch.toLowerCase();
        const prof = s.profiles;
        return (
            s.laundry_number?.toLowerCase().includes(query) ||
            prof?.name?.toLowerCase().includes(query) ||
            prof?.full_name?.toLowerCase().includes(query) ||
            prof?.email?.toLowerCase().includes(query) ||
            prof?.room_number?.toLowerCase().includes(query)
        );
    });

    const filteredReports = reports.filter((r) => {
        if (reportFilter === 'all') return true;
        return r.status === reportFilter;
    });

    return (
        <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col relative overflow-x-hidden font-sans">
            {/* Ambient Background Radial Glows */}
            <div className="fixed top-[-100px] left-1/4 w-[500px] h-[500px] bg-violet-600/10 rounded-full blur-[140px] pointer-events-none z-0" />
            <div className="fixed top-1/3 right-[-120px] w-[450px] h-[450px] bg-teal-500/10 rounded-full blur-[130px] pointer-events-none z-0" />
            <div className="fixed bottom-0 left-[-100px] w-[400px] h-[400px] bg-rose-500/10 rounded-full blur-[130px] pointer-events-none z-0" />

            {/* ====== TOAST NOTIFICATION ====== */}
            {toastMessage && (
                <div className="fixed top-4 right-4 z-50 max-w-md bg-slate-900/90 border border-violet-500/40 text-white px-4 py-3 rounded-2xl shadow-2xl backdrop-blur-xl flex items-center gap-3 animate-in slide-in-from-top duration-300">
                    <Sparkles className="w-5 h-5 text-violet-400 flex-shrink-0 animate-pulse" />
                    <span className="text-xs font-semibold leading-relaxed">{toastMessage}</span>
                    <button onClick={() => setToastMessage(null)} className="ml-auto text-slate-400 hover:text-white">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* ====== TOP COMMAND HEADER ====== */}
            <header className="relative z-20 border-b border-white/[0.08] bg-slate-950/70 backdrop-blur-2xl sticky top-0 px-4 sm:px-8 py-3">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-teal-500 to-emerald-500 p-0.5 shadow-[0_0_20px_rgba(45,212,191,0.4)] flex items-center justify-center">
                            <Shield className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="font-black text-sm tracking-wide text-white">JIIT LAUNDRY STUDENT DESK</h1>
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                                    COMMUNITY INITIATIVE
                                </span>
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
                                <span>Hostel Coordinator: {adminEmail}</span>
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {/* 🖥️ Desktop Only (Hidden on mobile) */}
                        <button
                            onClick={loadData}
                            disabled={refreshing}
                            className="hidden lg:flex px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-300 items-center gap-1.5 transition active:scale-95 cursor-pointer"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-teal-400' : ''}`} />
                            <span>Refresh</span>
                        </button>

                        <button
                            onClick={handleLogout}
                            className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-semibold text-red-300 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Sign Out</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* ====== MAIN VIEWPORT ====== */}
            <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-6">
                {/* NAVIGATION PILL BAR */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                    {TAB_CONFIG.map((tab) => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all duration-200 cursor-pointer whitespace-nowrap border
                                    ${isActive
                                        ? `${tab.bg} ${tab.border} ${tab.color} ${tab.glow}`
                                        : 'bg-white/[0.02] border-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.05]'
                                    }`}
                            >
                                <Icon className={`w-4 h-4 ${isActive ? tab.color : 'text-slate-400'}`} />
                                <span>{tab.label}</span>
                                {tab.id === 'counter' && override.is_override && (
                                    <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-pulse" />
                                )}
                                {tab.id === 'clashes' && clashes.length > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-mono font-bold border border-rose-500/40">
                                        {clashes.length}
                                    </span>
                                )}
                                {tab.id === 'moddesk' && pendingReports > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold border border-amber-500/40">
                                        {pendingReports}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* ─── TAB 1: OVERVIEW ─── */}
                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="rounded-3xl p-5 bg-gradient-to-br from-violet-950/30 to-slate-900/40 border border-violet-500/25 shadow-lg backdrop-blur-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-violet-400/50 to-transparent" />
                                <div className="flex items-center justify-between text-xs text-violet-300 font-mono uppercase tracking-wider">
                                    <span>Registered</span>
                                    <Users className="w-4 h-4 text-violet-400" />
                                </div>
                                <p className="text-3xl font-black text-white mt-2 font-mono tracking-tight">{totalStudents}</p>
                                <p className="text-[11px] text-slate-400 mt-1">Hostel mates on board</p>
                            </div>

                            <div className="rounded-3xl p-5 bg-gradient-to-br from-emerald-950/30 to-slate-900/40 border border-emerald-500/25 shadow-lg backdrop-blur-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent" />
                                <div className="flex items-center justify-between text-xs text-emerald-300 font-mono uppercase tracking-wider">
                                    <span>Total Slips</span>
                                    <FileText className="w-4 h-4 text-emerald-400" />
                                </div>
                                <p className="text-3xl font-black text-white mt-2 font-mono tracking-tight">{slipsToday}</p>
                                <p className="text-[11px] text-slate-400 mt-1">Logged in vault</p>
                            </div>

                            <div className="rounded-3xl p-5 bg-gradient-to-br from-amber-950/30 to-slate-900/40 border border-amber-500/25 shadow-lg backdrop-blur-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />
                                <div className="flex items-center justify-between text-xs text-amber-300 font-mono uppercase tracking-wider">
                                    <span>Help Queries</span>
                                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                                </div>
                                <p className="text-3xl font-black text-white mt-2 font-mono tracking-tight">{pendingReports}</p>
                                <p className="text-[11px] text-slate-400 mt-1">Open community tickets</p>
                            </div>

                            <div className="rounded-3xl p-5 bg-gradient-to-br from-rose-950/30 to-slate-900/40 border border-rose-500/25 shadow-lg backdrop-blur-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-rose-400/50 to-transparent" />
                                <div className="flex items-center justify-between text-xs text-rose-300 font-mono uppercase tracking-wider">
                                    <span>Counter Mode</span>
                                    <Radio className="w-4 h-4 text-rose-400" />
                                </div>
                                <p className="text-lg font-black text-white mt-3 font-mono">
                                    {override.is_override ? (
                                        <span className="text-rose-400 flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> CLOSED TODAY
                                        </span>
                                    ) : (
                                        <span className="text-emerald-400 flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> AUTO (4-6:30)
                                        </span>
                                    )}
                                </p>
                                <p className="text-[11px] text-slate-400 mt-1 truncate">
                                    {override.is_override ? override.reason : 'Standard timetable'}
                                </p>
                            </div>
                        </div>

                        {/* ====== MANUAL PUSH NOTIFICATION FAILSAFE CARD ====== */}
                        <div className="rounded-3xl p-6 bg-gradient-to-br from-slate-900/90 via-slate-950/80 to-violet-950/20 border border-violet-500/30 backdrop-blur-2xl shadow-2xl relative overflow-hidden space-y-5">
                            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-violet-400/60 to-transparent" />

                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <div className="w-7 h-7 rounded-xl bg-violet-500/20 border border-violet-500/40 flex items-center justify-center text-violet-400">
                                            <Bell className="w-4 h-4" />
                                        </div>
                                        <h3 className="text-sm font-black text-white uppercase tracking-wider font-mono flex items-center gap-2">
                                            Manual Push Notification Failsafe
                                        </h3>
                                        <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                            INSTANT BYPASS
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Bypass cron-job.org and test or force-send automated pushes to today&apos;s active cycle students right now.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Button 1: 10 AM Morning Reminder */}
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-amber-500/40 transition flex flex-col justify-between gap-4">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <span className="flex items-center gap-1.5 text-xs font-black text-amber-300 font-mono">
                                                <Sun className="w-4 h-4 text-amber-400" /> 10:00 AM Morning Reminder
                                            </span>
                                            {lastDispatched.morning && (
                                                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                                                    ✓ Sent at {lastDispatched.morning}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-400 leading-relaxed">
                                            Alerts today&apos;s scheduled cycle students: <em>&quot;☀️ Laundry Drop-off Today: Counter opens 4:00 PM – 6:30 PM.&quot;</em>
                                        </p>
                                    </div>

                                    <button
                                        onClick={() => {
                                            setPushTarget('morning');
                                            setPushModalOpen(true);
                                        }}
                                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-600/30 to-amber-500/20 hover:from-amber-600/50 hover:to-amber-500/40 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-lg shadow-amber-500/10"
                                    >
                                        <Send className="w-3.5 h-3.5 text-amber-400" />
                                        <span>Dispatch 10 AM Push</span>
                                    </button>
                                </div>

                                {/* Button 2: 3 PM Counter Ready Alert */}
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-teal-500/40 transition flex flex-col justify-between gap-4">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <span className="flex items-center gap-1.5 text-xs font-black text-teal-300 font-mono">
                                                <Clock className="w-4 h-4 text-teal-400" /> 3:00 PM Counter Alert
                                            </span>
                                            {lastDispatched.reminder && (
                                                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                                                    ✓ Sent at {lastDispatched.reminder}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-400 leading-relaxed">
                                            Alerts today&apos;s scheduled cycle students: <em>&quot;🧺 Counter Opens in 1 Hour: 4:00 PM – 6:30 PM today.&quot;</em>
                                        </p>
                                    </div>

                                    <button
                                        onClick={() => {
                                            setPushTarget('reminder');
                                            setPushModalOpen(true);
                                        }}
                                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-teal-600/30 to-teal-500/20 hover:from-teal-600/50 hover:to-teal-500/40 border border-teal-500/40 text-teal-200 text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-lg shadow-teal-500/10"
                                    >
                                        <Send className="w-3.5 h-3.5 text-teal-400" />
                                        <span>Dispatch 3 PM Push</span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-3xl p-6 bg-slate-900/40 border border-white/10 backdrop-blur-xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                            <div className="space-y-1 text-center sm:text-left">
                                <h3 className="text-base font-extrabold text-white flex items-center gap-2 justify-center sm:justify-start">
                                    <Radio className="w-5 h-5 text-emerald-400" /> Live Counter Status Controls
                                </h3>
                                <p className="text-xs text-slate-400 max-w-xl">
                                    Diwali break, rain, or staff leave? Update the counter status with 1 tap so hostel mates don&apos;t make an unnecessary trip down to the basement.
                                </p>
                            </div>
                            <button
                                onClick={() => setActiveTab('counter')}
                                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-teal-500/20 active:scale-95 transition cursor-pointer"
                            >
                                <span>Open Counter Desk</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* ─── TAB 2: COUNTER DESK ─── */}
                {activeTab === 'counter' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-7 rounded-3xl p-6 bg-slate-900/60 border border-white/10 backdrop-blur-2xl shadow-2xl space-y-6 relative overflow-hidden">
                            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                                <div>
                                    <h2 className="text-lg font-black text-white flex items-center gap-2">
                                        <Radio className="w-5 h-5 text-emerald-400" /> Counter Live Switch
                                    </h2>
                                    <p className="text-xs text-slate-400">Controls the live state displayed on hostel mates&apos; homepages.</p>
                                </div>
                                <div className={`px-3 py-1 rounded-full text-xs font-mono font-bold border flex items-center gap-1.5
                                    ${override.is_override
                                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                                    }`}>
                                    <span className={`w-2 h-2 rounded-full ${override.is_override ? 'bg-rose-500 animate-pulse' : 'bg-emerald-400 animate-pulse'}`} />
                                    <span>{override.is_override ? 'NOTICE: CLOSED TODAY' : 'AUTO MODE ACTIVE'}</span>
                                </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <p className="text-sm font-extrabold text-white">
                                        {override.is_override ? 'Counter Closed Today' : 'Automatic Slot Schedule'}
                                    </p>
                                    <p className="text-xs text-slate-400">
                                        {override.is_override
                                            ? 'Shows emergency red closure banner to all students.'
                                            : 'Runs standard 4:00 PM – 6:30 PM timer on cycle days.'}
                                    </p>
                                </div>
                                <button
                                    onClick={() => handleSetOverride(!override.is_override)}
                                    disabled={savingOverride}
                                    className="p-1 rounded-full transition active:scale-95 cursor-pointer text-white"
                                >
                                    {override.is_override ? (
                                        <ToggleRight className="w-12 h-12 text-rose-500 drop-shadow-[0_0_10px_rgba(244,63,94,0.6)]" />
                                    ) : (
                                        <ToggleLeft className="w-12 h-12 text-slate-500 hover:text-emerald-400 transition" />
                                    )}
                                </button>
                            </div>

                            <div className="space-y-3">
                                <label className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-violet-400" /> Quick Preset Reasons (1-Tap Selection)
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {OVERRIDE_PRESETS.map((preset) => (
                                        <button
                                            key={preset}
                                            onClick={() => {
                                                setCustomReason(preset);
                                                if (override.is_override) {
                                                    handleSetOverride(true, preset);
                                                }
                                            }}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer border
                                                ${customReason === preset
                                                    ? 'bg-rose-500/25 border-rose-500/50 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.3)]'
                                                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                                                }`}
                                        >
                                            {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                                    Reason Displayed to Hostel Mates
                                </label>
                                <input
                                    type="text"
                                    value={customReason}
                                    onChange={(e) => setCustomReason(e.target.value)}
                                    placeholder="e.g. End-Sem Exams or Waterlogging at basement..."
                                    className="w-full px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-rose-500/50 transition font-medium"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3 pt-2">
                                <button
                                    onClick={() => handleSetOverride(true)}
                                    disabled={savingOverride}
                                    className="py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 active:scale-95 transition cursor-pointer"
                                >
                                    {savingOverride ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
                                    <span>Set Counter Closed Today</span>
                                </button>

                                <button
                                    onClick={() => handleSetOverride(false)}
                                    disabled={savingOverride}
                                    className="py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 active:scale-95 transition cursor-pointer"
                                >
                                    {savingOverride ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                    <span>Standard Schedule (4-6:30)</span>
                                </button>
                            </div>
                        </div>

                        {/* Live Student Simulation */}
                        <div className="lg:col-span-5 rounded-3xl p-6 bg-slate-900/60 border border-white/10 backdrop-blur-2xl shadow-2xl space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-white/10">
                                <div className="flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-sky-400" />
                                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                                        Live Student View Simulation
                                    </h3>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400">Updates Instantly</span>
                            </div>

                            <p className="text-xs text-slate-400 leading-relaxed">
                                This is exactly what students currently see on their main `/record` screen:
                            </p>

                            {override.is_override ? (
                                <div className="rounded-2xl p-4 bg-rose-950/30 border border-rose-500/40 shadow-[0_0_25px_rgba(244,63,94,0.2)] space-y-2">
                                    <div className="flex items-center justify-between text-[10px] font-mono text-rose-400 font-bold uppercase pb-1 border-b border-rose-500/20">
                                        <span className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> SPECIAL NOTICE
                                        </span>
                                        <span>NOW</span>
                                    </div>
                                    <h4 className="text-base font-black text-rose-200 flex items-center gap-1.5">
                                        ● Counter Closed Today
                                    </h4>
                                    <p className="text-[11px] text-rose-300/80 leading-relaxed font-medium">
                                        Update: {override.reason || customReason || 'Counter closed today.'}
                                    </p>
                                    <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[10px] text-zinc-300 font-mono">
                                        Save a trip down to the basement! Regular counter operations resume next turn.
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-2xl p-4 bg-teal-950/30 border border-teal-500/30 shadow-[0_0_20px_rgba(45,212,191,0.15)] space-y-2">
                                    <div className="flex items-center justify-between text-[10px] font-mono text-teal-400 font-bold uppercase pb-1 border-b border-teal-500/20">
                                        <span className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" /> LIVE STATUS
                                        </span>
                                        <span>4:00 – 6:30 PM</span>
                                    </div>
                                    <h4 className="text-base font-black text-white flex items-center gap-1.5">
                                        ● Opens Today at 4:00 PM
                                    </h4>
                                    <p className="text-[11px] text-slate-400 leading-relaxed">
                                        Standard slot active. Students can drop off during normal operational hours.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ─── TAB 3: STUDENTS ─── */}
                {activeTab === 'students' && (
                    <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                            <div className="relative w-full sm:w-80">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={studentSearch}
                                    onChange={(e) => setStudentSearch(e.target.value)}
                                    placeholder="Search student, room, #..."
                                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-900/60 border border-white/10 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-sky-500/50"
                                />
                            </div>
                            <span className="text-xs font-mono text-slate-400">
                                Showing {filteredStudents.length} of {students.length} students
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {filteredStudents.map((s) => {
                                const prof = s.profiles;
                                return (
                                    <div
                                        key={s.id}
                                        onClick={() => inspectStudent(s)}
                                        className="rounded-2xl p-4 bg-slate-900/50 hover:bg-slate-900/80 border border-white/10 hover:border-sky-500/40 transition cursor-pointer space-y-3 shadow-md backdrop-blur-xl group"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className="px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 font-mono font-black text-xs">
                                                    #{s.laundry_number}
                                                </span>
                                                <span className="text-xs font-extrabold text-white group-hover:text-sky-300 transition">
                                                    {prof?.full_name || prof?.name || 'Unnamed Student'}
                                                </span>
                                            </div>
                                            <span className="text-[10px] font-mono text-slate-400">
                                                {s.cycle_days || s.cycle || 'mon_thu'}
                                            </span>
                                        </div>

                                        <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-white/5 pt-2">
                                            <span>Room: <strong className="text-slate-200">{prof?.room_number || 'N/A'}</strong></span>
                                            <span>Floor: <strong className="text-slate-200">{prof?.floor || 'N/A'}</strong></span>
                                            <span className="text-sky-400 font-semibold group-hover:translate-x-1 transition">Inspect →</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* ─── TAB 4: CLASHES ─── */}
                {activeTab === 'clashes' && (
                    <div className="space-y-4">
                        <div className="rounded-3xl p-6 bg-slate-900/60 border border-white/10 backdrop-blur-2xl shadow-xl space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                                        <AlertTriangle className="w-5 h-5 text-rose-400" /> Laundry Number Clashes
                                    </h2>
                                    <p className="text-xs text-slate-400">
                                        Detects instances where the same physical laundry tag number has been claimed by multiple students.
                                    </p>
                                </div>
                                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                    {clashes.length} Collisions Found
                                </span>
                            </div>

                            {clashes.length === 0 ? (
                                <div className="p-8 text-center space-y-2 border border-white/5 rounded-2xl bg-white/[0.01]">
                                    <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                                    <p className="text-sm font-bold text-white">All Clear! No Clashing Numbers</p>
                                    <p className="text-xs text-slate-400">Every registered student has a unique laundry tag number.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {clashes.map((c) => (
                                        <div key={c.number} className="p-4 rounded-2xl bg-rose-950/20 border border-rose-500/30 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="px-3 py-1 rounded-xl bg-rose-500/25 border border-rose-500/50 text-rose-200 font-black font-mono text-sm">
                                                    Tag #{c.number}
                                                </span>
                                                <span className="text-xs text-rose-300 font-medium">
                                                    Claimed by {c.students.length} students
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                {c.students.map((st) => (
                                                    <div
                                                        key={st.id}
                                                        onClick={() => inspectStudent(st)}
                                                        className="p-3 rounded-xl bg-slate-900/80 border border-white/10 hover:border-rose-400/50 cursor-pointer transition flex items-center justify-between"
                                                    >
                                                        <div>
                                                            <p className="text-xs font-bold text-white">
                                                                {st.profiles?.full_name || st.profiles?.name || 'Student'}
                                                            </p>
                                                            <p className="text-[10px] text-slate-400">
                                                                Room: {st.profiles?.room_number || 'N/A'} · Floor: {st.profiles?.floor || 'N/A'}
                                                            </p>
                                                        </div>
                                                        <span className="text-[10px] text-rose-400 font-mono">Reassign →</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ─── TAB 5: MOD DESK (REPORTS) ─── */}
                {activeTab === 'moddesk' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                {(['all', 'pending', 'resolved'] as const).map((filter) => (
                                    <button
                                        key={filter}
                                        onClick={() => setReportFilter(filter)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition border
                                            ${reportFilter === filter
                                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                                                : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                                            }`}
                                    >
                                        {filter}
                                    </button>
                                ))}
                            </div>
                            <span className="text-xs font-mono text-slate-400">{filteredReports.length} tickets</span>
                        </div>

                        <div className="space-y-3">
                            {filteredReports.length === 0 ? (
                                <div className="p-8 text-center border border-white/5 rounded-2xl text-slate-400 text-xs">
                                    No reports found in this view.
                                </div>
                            ) : (
                                filteredReports.map((r) => (
                                    <div key={r.id} className="p-4 rounded-2xl bg-slate-900/50 border border-white/10 space-y-3 backdrop-blur-xl">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase
                                                    ${r.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                                                    {r.status}
                                                </span>
                                                <span className="text-xs font-bold text-white">{r.category || 'General Issue'}</span>
                                            </div>
                                            <span className="text-[10px] font-mono text-slate-400">{timeAgo(r.created_at)}</span>
                                        </div>

                                        <p className="text-xs text-slate-300 leading-relaxed">{r.description}</p>

                                        <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px] text-slate-400">
                                            <span>Student #{r.laundry_number || 'N/A'}</span>
                                            {r.status === 'pending' && (
                                                <button
                                                    onClick={() => handleResolveReport(r.id)}
                                                    disabled={resolvingId === r.id}
                                                    className="px-3 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
                                                >
                                                    {resolvingId === r.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                                    <span>Mark Resolved</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}

                {/* ─── TAB 6: IDEAS ─── */}
                {activeTab === 'ideas' && (
                    <div className="rounded-3xl p-6 bg-slate-900/60 border border-white/10 backdrop-blur-2xl shadow-xl space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div>
                                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                                    <Lightbulb className="w-5 h-5 text-fuchsia-400" /> Student Ideas & Feedback
                                </h2>
                                <p className="text-xs text-slate-400">Suggestions logged by hostel students.</p>
                            </div>
                        </div>

                        <div className="p-8 text-center text-slate-400 text-xs border border-white/5 rounded-2xl">
                            All suggestions and feedback items are logged directly in the Mod Desk tickets.
                        </div>
                    </div>
                )}
            </main>

            {/* ====== STUDENT SLIP & DETAILS MODAL ====== */}
            {selectedStudent && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
                    <div className="max-w-lg w-full bg-slate-900 border border-white/20 rounded-3xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div>
                                <h3 className="text-base font-extrabold text-white">
                                    {selectedStudent.profiles?.full_name || selectedStudent.profiles?.name || 'Student Details'}
                                </h3>
                                <p className="text-xs text-slate-400 font-mono">
                                    Room {selectedStudent.profiles?.room_number || 'N/A'} · Floor {selectedStudent.profiles?.floor || 'N/A'}
                                </p>
                            </div>
                            <button onClick={() => setSelectedStudent(null)} className="p-1 rounded-full text-slate-400 hover:text-white">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Quick Assignment Editor */}
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                            <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                                Reassign Tag & Cycle
                            </span>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-[10px] font-mono text-slate-400">Laundry #</label>
                                    <input
                                        type="text"
                                        value={editNumber}
                                        onChange={(e) => setEditNumber(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs font-mono font-bold focus:outline-none focus:border-sky-500/50"
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-mono text-slate-400">Cycle</label>
                                    <select
                                        value={editCycle}
                                        onChange={(e) => setEditCycle(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs font-mono focus:outline-none focus:border-sky-500/50"
                                    >
                                        <option value="mon_thu">Mon / Thu</option>
                                        <option value="tue_fri">Tue / Fri</option>
                                        <option value="wed_sat">Wed / Sat</option>
                                    </select>
                                </div>
                            </div>
                            <button
                                onClick={handleSaveStudent}
                                disabled={savingStudent}
                                className="w-full py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 text-xs font-bold transition active:scale-95"
                            >
                                {savingStudent ? <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto" /> : 'Save Reassignment'}
                            </button>
                        </div>

                        {/* Slips History */}
                        <div className="space-y-2">
                            <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                                Uploaded Slips ({studentSlips.length})
                            </span>
                            {loadingSlips ? (
                                <div className="p-4 text-center text-xs text-slate-400">
                                    <Loader2 className="w-4 h-4 animate-spin mx-auto text-sky-400" />
                                </div>
                            ) : studentSlips.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-400 border border-white/5 rounded-xl">
                                    No slips uploaded by this student yet.
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    {studentSlips.map((sl) => (
                                        <div key={sl.id} className="rounded-xl overflow-hidden border border-white/10 bg-black/40">
                                            {sl.file_url && (
                                                <a href={sl.file_url} target="_blank" rel="noopener noreferrer">
                                                    <img src={sl.file_url} alt="Slip" className="w-full h-28 object-cover hover:scale-105 transition" />
                                                </a>
                                            )}
                                            <div className="p-2 text-[10px] font-mono text-slate-400 flex items-center justify-between">
                                                <span>{sl.laundry_date}</span>
                                                <ExternalLink className="w-3 h-3 text-sky-400" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ====== CONFIRMATION MODAL FOR MANUAL PUSH FAILSAFE ====== */}
            {pushModalOpen && pushTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-violet-500/40 p-6 space-y-5 shadow-2xl relative">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2 text-violet-400">
                                <AlertCircle className="w-5 h-5 text-amber-400" />
                                <h3 className="text-sm font-bold text-white">Confirm Manual Push Dispatch</h3>
                            </div>
                            <button
                                onClick={() => {
                                    if (!dispatchingPush) {
                                        setPushModalOpen(false);
                                        setPushTarget(null);
                                    }
                                }}
                                className="text-slate-400 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-3">
                            <p className="text-xs text-slate-300 leading-relaxed">
                                You are about to immediately dispatch the{' '}
                                <strong className="text-white font-mono">
                                    {pushTarget === 'morning' ? '10:00 AM Drop-off Reminder' : '3:00 PM Counter Alert'}
                                </strong>{' '}
                                push notification to all students assigned to today&apos;s active laundry cycle.
                            </p>
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/90 leading-relaxed">
                                ⚠️ This triggers an actual push notification sound & vibration on all subscribed student devices.
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                onClick={() => {
                                    setPushModalOpen(false);
                                    setPushTarget(null);
                                }}
                                disabled={dispatchingPush}
                                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleConfirmPush}
                                disabled={dispatchingPush}
                                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-violet-500/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
                            >
                                {dispatchingPush ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Dispatching...</span>
                                    </>
                                ) : (
                                    <>
                                        <Send className="w-3.5 h-3.5" />
                                        <span>Confirm & Send Now</span>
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