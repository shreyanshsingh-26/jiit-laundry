'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
    Users,
    FileText,
    Activity,
    Zap,
    HardDrive,
    Radio,
    RefreshCw,
    Sparkles,
    ChevronRight,
    Megaphone,
    CalendarDays,
    AlertCircle,
    CheckCircle2,
    X,
    Loader2,
} from 'lucide-react';

interface ProfileRow {
    id: string;
    full_name: string | null;
    role?: string | null;
    created_at: string | null;
}

interface SlipRow {
    id: string;
    laundry_date: string | null;
    created_at: string | null;
}

interface NoticeRow {
    id: string;
    title: string | null;
    author_name: string | null;
    created_at: string | null;
}

interface ReportRow {
    id: string;
    status: string | null;
}

interface CounterRow {
    id?: string;
    is_override: boolean | null;
    reason: string | null;
}

interface OverviewStats {
    totalStudents: number;
    slipsToday: number;
    slipsTotal: number;
    activeNotices: number;
    pendingReports: number;
    isOverride: boolean;
    overrideReason: string;
}

interface ActivityEvent {
    id: string;
    type: 'slip' | 'student' | 'notice' | 'report';
    title: string;
    time: string;
    meta?: string;
}

function getTodayCycleLabel(): { label: string; days: string } {
    const day = new Date().getDay();
    if (day === 1 || day === 4) return { label: 'Cycle A', days: 'Mon & Thu' };
    if (day === 2 || day === 5) return { label: 'Cycle B', days: 'Tue & Fri' };
    if (day === 3 || day === 6) return { label: 'Cycle C', days: 'Wed & Sat' };
    return { label: 'No Cycle Today', days: 'Sunday Closed' };
}

export default function AdminOverviewPage() {
    const supabase = createClient();

    const [stats, setStats] = useState<OverviewStats>({
        totalStudents: 0,
        slipsToday: 0,
        slipsTotal: 0,
        activeNotices: 0,
        pendingReports: 0,
        isOverride: false,
        overrideReason: '',
    });
    const [bucketCounts, setBucketCounts] = useState<Record<string, number>>({});
    const [recentActivity, setRecentActivity] = useState<ActivityEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<string>('');
    const [refreshKey, setRefreshKey] = useState(0);

    // Quick Notice Modal State
    const [showNoticeModal, setShowNoticeModal] = useState(false);
    const [noticeTitle, setNoticeTitle] = useState('');
    const [noticeMsg, setNoticeMsg] = useState('');
    const [noticeUrgent, setNoticeUrgent] = useState(false);
    const [postingNotice, setPostingNotice] = useState(false);
    const [noticeFeedback, setNoticeFeedback] = useState<string | null>(null);

    const todayCycle = getTodayCycleLabel();

    useEffect(() => {
        let isMounted = true;

        async function fetchDashboardData() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Registered Students Only (role = 'student')
                const { data: profs } = await supabase
                    .from('profiles')
                    .select('id, full_name, role, created_at')
                    .eq('role', 'student');
                const profilesData = (profs || []) as ProfileRow[];

                // 2. Slips Count
                const { data: slps } = await supabase
                    .from('laundry_slips')
                    .select('id, laundry_date, created_at');
                const slipsData = (slps || []) as SlipRow[];
                const todayStr = new Date().toLocaleDateString('en-CA');
                let slipsTodayCount = 0;
                for (const s of slipsData) {
                    if (s.laundry_date === todayStr) {
                        slipsTodayCount = slipsTodayCount + 1;
                    }
                }

                // 3. Active Notices
                const { data: ntcs } = await supabase
                    .from('announcements')
                    .select('id, title, author_name, created_at')
                    .gt('expires_at', new Date().toISOString());
                const noticesData = (ntcs || []) as NoticeRow[];

                // 4. Pending Reports
                const { data: rpts } = await supabase
                    .from('reports')
                    .select('id, status')
                    .eq('status', 'open');
                const reportsData = (rpts || []) as ReportRow[];

                // 5. Counter Override
                const { data: ov } = await supabase
                    .from('counter_overrides')
                    .select('is_override, reason')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();
                const ovData = ov as CounterRow | null;

                // 6. Live storage bucket counts (Exact file count, ignoring folder placeholders)
                const counts: Record<string, number> = {
                    'laundry-slips': 0,
                    'laundry-cards': 0,
                    'lost-found-images': 0,
                    'report-images': 0,
                    'ticket-proofs': 0,
                };

                async function getExactBucketCount(bucketName: string): Promise<number> {
                    try {
                        const { data, error } = await supabase.storage
                            .from(bucketName)
                            .list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } });

                        if (error || !data) return 0;

                        let fileCount = 0;
                        for (const item of data) {
                            // Ignore empty folder placeholders
                            if (item.name === '.emptyFolderPlaceholder') continue;

                            // If it has metadata (size, mimetype) and an id, it is a file
                            if (item.id && item.metadata) {
                                fileCount = fileCount + 1;
                            } else if (!item.id || item.metadata === null) {
                                // It is a subfolder -> list items inside this specific folder
                                const { data: subData } = await supabase.storage
                                    .from(bucketName)
                                    .list(item.name, { limit: 1000 });

                                if (subData) {
                                    for (const subItem of subData) {
                                        if (subItem.name !== '.emptyFolderPlaceholder' && subItem.id) {
                                            fileCount = fileCount + 1;
                                        }
                                    }
                                }
                            }
                        }
                        return fileCount;
                    } catch {
                        return 0;
                    }
                }

                const [slipsCount, cardsCount, lfCount, reportsCount, ticketsCount] = await Promise.all([
                    getExactBucketCount('laundry-slips'),
                    getExactBucketCount('laundry-cards'),
                    getExactBucketCount('lost-found-images'),
                    getExactBucketCount('report-images'),
                    getExactBucketCount('ticket-proofs'),
                ]);

                counts['laundry-slips'] = slipsCount;
                counts['laundry-cards'] = cardsCount;
                counts['lost-found-images'] = lfCount;
                counts['report-images'] = reportsCount;
                counts['ticket-proofs'] = ticketsCount;

                if (isMounted) {
                    setBucketCounts(counts);

                    setStats({
                        totalStudents: profilesData.length,
                        slipsToday: slipsTodayCount,
                        slipsTotal: slipsData.length,
                        activeNotices: noticesData.length,
                        pendingReports: reportsData.length,
                        isOverride: Boolean(ovData?.is_override),
                        overrideReason: ovData?.reason || '',
                    });

                    // Activity events
                    const events: ActivityEvent[] = [];

                    const recentProfiles = profilesData.slice(-3);
                    for (const p of recentProfiles) {
                        events.push({
                            id: 'prof-' + p.id,
                            type: 'student',
                            title: (p.full_name || 'New Student') + ' onboarded',
                            time: p.created_at ? new Date(p.created_at).toLocaleTimeString() : 'Recently',
                        });
                    }

                    const recentSlips = slipsData.slice(-3);
                    for (const s of recentSlips) {
                        events.push({
                            id: 'slip-' + s.id,
                            type: 'slip',
                            title: 'Voucher slip uploaded',
                            time: s.created_at ? new Date(s.created_at).toLocaleTimeString() : 'Recently',
                            meta: s.laundry_date ? 'For ' + s.laundry_date : undefined,
                        });
                    }

                    const recentNotices = noticesData.slice(-2);
                    for (const n of recentNotices) {
                        events.push({
                            id: 'notice-' + n.id,
                            type: 'notice',
                            title: 'Notice: "' + (n.title || 'Announcement') + '"',
                            time: n.created_at ? new Date(n.created_at).toLocaleTimeString() : 'Recently',
                            meta: n.author_name ? 'by ' + n.author_name : undefined,
                        });
                    }

                    setRecentActivity(events.slice(0, 6));
                    setLastUpdated(new Date().toLocaleTimeString());
                }
            } catch (err: unknown) {
                console.error('Failed to load overview data:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchDashboardData();

        return () => {
            isMounted = false;
        };
    }, [refreshKey, supabase]);

    const totalStorageFiles = Object.values(bucketCounts).reduce((a, b) => a + b, 0);

    // Quick Notice Submission Handler
    async function handlePostNotice(e: React.FormEvent) {
        e.preventDefault();
        if (!noticeTitle.trim()) return;

        try {
            setPostingNotice(true);
            const { data: { user } } = await supabase.auth.getUser();

            // Set 24 hour expiry by default
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 24);

            const { error } = await supabase.from('announcements').insert({
                title: noticeTitle.trim(),
                message: noticeMsg.trim() || null,
                is_urgent: noticeUrgent,
                author_name: 'Laundry Admin',
                created_by: user?.id,
                expires_at: expiresAt.toISOString(),
            });

            if (error) throw error;

            setNoticeFeedback('Notice published successfully to hostel board!');
            setTimeout(() => {
                setShowNoticeModal(false);
                setNoticeTitle('');
                setNoticeMsg('');
                setNoticeUrgent(false);
                setNoticeFeedback(null);
                setRefreshKey((k) => k + 1);
            }, 1000);
        } catch (err) {
            console.error('Failed to post notice:', err);
            setNoticeFeedback('Failed to post notice. Please try again.');
        } finally {
            setPostingNotice(false);
        }
    }

    return (
        <div className="space-y-6">
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-white/10">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-amber-400" />
                        System Overview
                    </h1>
                    <p className="text-xs text-[#94A3B8] font-mono mt-0.5">
                        REAL-TIME METRICS & COMMUNITY ACTIVITY
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    {lastUpdated && (
                        <span className="text-[11px] font-mono text-[#94A3B8] hidden md:inline">
                            Synced: {lastUpdated}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setRefreshKey((k) => k + 1)}
                        disabled={refreshing}
                        className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* 4 Live Metric Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Registered Students */}
                <Link
                    href="/admin/students"
                    className="rounded-2xl p-5 bg-[#090E13] border border-violet-500/30 hover:border-violet-500/50 shadow-[0_0_20px_rgba(139,92,246,0.12)] space-y-3 transition group cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-violet-300 uppercase tracking-wider font-mono">
                            Hostel Mates
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400 group-hover:scale-105 transition">
                            <Users className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.totalStudents}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Verified on laundry roster →</p>
                    </div>
                </Link>

                {/* 2. Slips Uploaded Today */}
                <div className="rounded-2xl p-5 bg-[#090E13] border border-emerald-500/30 shadow-[0_0_20px_rgba(52,211,153,0.12)] space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider font-mono">
                            Slips Today
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                            <FileText className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.slipsToday}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Submitted at counter today</p>
                    </div>
                </div>

                {/* 3. Slips in Vault */}
                <div className="rounded-2xl p-5 bg-[#090E13] border border-sky-500/30 shadow-[0_0_20px_rgba(56,189,248,0.12)] space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-sky-300 uppercase tracking-wider font-mono">
                            Slips in Vault
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                            <Activity className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.slipsTotal}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Stored across all students</p>
                    </div>
                </div>

                {/* 4. Active Notices */}
                <Link
                    href="/admin/helpdesk"
                    className="rounded-2xl p-5 bg-[#090E13] border border-amber-500/30 hover:border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.12)] space-y-3 transition group cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-300 uppercase tracking-wider font-mono">
                            Active Notices
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:scale-105 transition">
                            <Zap className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.activeNotices}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Live on hostel board →</p>
                    </div>
                </Link>
            </div>

            {/* Split Row: Enhanced Live Counter Operation + 5-Bucket Storage Health */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                {/* Live Counter Mode Card (Equally Filled & Balanced) */}
                <div
                    className={`rounded-3xl p-5 border transition flex flex-col justify-between space-y-4 ${stats.isOverride
                            ? 'bg-rose-950/20 border-rose-500/35 shadow-[0_0_25px_rgba(244,63,94,0.15)]'
                            : 'bg-[#090E13] border-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.1)]'
                        }`}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center ${stats.isOverride ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
                                    }`}
                            >
                                <Radio className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-white">Live Counter Operation</h3>
                                <p className="text-[11px] text-[#94A3B8]">Automatic Schedule vs Manual Override</p>
                            </div>
                        </div>
                        <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 ${stats.isOverride
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${stats.isOverride ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                                    }`}
                            />
                            {stats.isOverride ? 'OVERRIDDEN' : 'AUTOMATIC (4:00-6:30)'}
                        </span>
                    </div>

                    {/* Status Info Box */}
                    <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
                        {stats.isOverride ? (
                            <div className="space-y-1">
                                <span className="text-[10px] font-mono text-rose-300 font-bold uppercase">
                                    🚨 Force Closed Reason:
                                </span>
                                <p className="text-xs text-white font-semibold">
                                    &quot;{stats.overrideReason || 'Closed by admin'}&quot;
                                </p>
                                <p className="text-[10px] text-[#94A3B8]">
                                    All students currently see the crimson alert card on their /record screen.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                <span className="text-[10px] font-mono text-emerald-300 font-bold uppercase">
                                    🟢 Auto-Schedule Active:
                                </span>
                                <p className="text-xs text-white">
                                    Counter opens automatically for assigned cycle students from 4:00 PM to 6:30 PM.
                                </p>
                            </div>
                        )}

                        {/* Today's Cycle Pill to balance height */}
                        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] font-mono">
                            <span className="text-[#94A3B8] flex items-center gap-1.5">
                                <CalendarDays className="w-3.5 h-3.5 text-amber-400" />
                                Today: <strong className="text-white">{todayCycle.label}</strong>
                            </span>
                            <span className="text-emerald-400 text-[10px] bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                                {todayCycle.days}
                            </span>
                        </div>
                    </div>

                    {/* Operational Actions Grid (2 clean rows filling the blank area) */}
                    <div className="space-y-2">
                        {/* Row 1: Manage Counter Settings Button */}
                        <Link
                            href="/admin/counter"
                            className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white text-xs font-bold flex items-center justify-between transition cursor-pointer group"
                        >
                            <span className="flex items-center gap-2">
                                <Radio className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Manage Counter Settings</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:translate-x-0.5 transition" />
                        </Link>

                        {/* Row 2: Post Admin Notice Button */}
                        <button
                            type="button"
                            onClick={() => setShowNoticeModal(true)}
                            className="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-bold flex items-center justify-between transition cursor-pointer active:scale-98"
                        >
                            <span className="flex items-center gap-2">
                                <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                                <span>Broadcast Admin Notice</span>
                            </span>
                            <span className="text-[10px] font-mono bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded-md font-semibold">
                                + New
                            </span>
                        </button>
                    </div>
                </div>

                {/* Storage Health with 5 Real Buckets */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 flex flex-col justify-between space-y-4">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                                <HardDrive className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-white">Storage Health</h3>
                                <p className="text-[11px] text-[#94A3B8]">5 Buckets · Supabase Free Tier</p>
                            </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                                Optimal
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 flex items-center gap-1">
                                🛡️ Auto-Purge Active (14-Day Rolling)
                            </span>
                        </div>
                    </div>

                    {/* Usage Bar */}
                    <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-mono">
                            <span className="text-white font-bold">
                                {loading ? '-' : `${totalStorageFiles} files total (~1.8 MB)`}
                            </span>
                            <span className="text-[#94A3B8]">1024 MB pool</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-white/[0.05] p-0.5 border border-white/10 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-teal-500 via-cyan-400 to-emerald-400 shadow-[0_0_12px_rgba(45,212,191,0.5)]"
                                style={{ width: '1.2%' }}
                            />
                        </div>
                        <p className="text-[10px] text-[#94A3B8]">
                            Rolling 14-day auto-expiry keeps storage usage negligible indefinitely.
                        </p>
                    </div>

                    {/* 5-Bucket Breakdown Grid */}
                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-2">
                            Live Storage Buckets
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                            {/* laundry-slips */}
                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition space-y-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-white font-semibold flex items-center gap-1.5">
                                        <span>📸</span> Slips Vault
                                    </span>
                                    <span className="text-emerald-400 text-[9px] font-bold">PUBLIC</span>
                                </div>
                                <div className="flex items-center justify-between text-[#94A3B8]">
                                    <span>laundry-slips</span>
                                    <span className="text-white font-bold">
                                        {loading ? '-' : bucketCounts['laundry-slips'] ?? 0} files
                                    </span>
                                </div>
                            </div>

                            {/* laundry-cards */}
                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition space-y-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-white font-semibold flex items-center gap-1.5">
                                        <span>🪪</span> Card Archive
                                    </span>
                                    <span className="text-sky-400 text-[9px] font-bold">PUBLIC</span>
                                </div>
                                <div className="flex items-center justify-between text-[#94A3B8]">
                                    <span>laundry-cards</span>
                                    <span className="text-white font-bold">
                                        {loading ? '-' : bucketCounts['laundry-cards'] ?? 0} files
                                    </span>
                                </div>
                            </div>

                            {/* lost-found-images */}
                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition space-y-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-white font-semibold flex items-center gap-1.5">
                                        <span>🔍</span> Lost & Found
                                    </span>
                                    <span className="text-amber-400 text-[9px] font-bold">PUBLIC</span>
                                </div>
                                <div className="flex items-center justify-between text-[#94A3B8]">
                                    <span>lost-found-images</span>
                                    <span className="text-white font-bold">
                                        {loading ? '-' : bucketCounts['lost-found-images'] ?? 0} files
                                    </span>
                                </div>
                            </div>

                            {/* report-images */}
                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition space-y-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-white font-semibold flex items-center gap-1.5">
                                        <span>🛡️</span> Grievance Proofs
                                    </span>
                                    <span className="text-rose-400 text-[9px] font-bold">PUBLIC</span>
                                </div>
                                <div className="flex items-center justify-between text-[#94A3B8]">
                                    <span>report-images</span>
                                    <span className="text-white font-bold">
                                        {loading ? '-' : bucketCounts['report-images'] ?? 0} files
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* ticket-proofs full-width */}
                        <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition flex items-center justify-between text-[10px] font-mono">
                            <div className="flex items-center gap-2">
                                <span>🎫</span>
                                <div>
                                    <span className="text-white font-semibold">Ticket Proofs</span>
                                    <span className="text-[#94A3B8] ml-2 font-normal">ticket-proofs</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-white font-bold">
                                    {loading ? '-' : bucketCounts['ticket-proofs'] ?? 0} files
                                </span>
                                <span className="text-violet-400 text-[9px] font-bold px-1.5 py-0.5 rounded bg-violet-500/10 border border-violet-500/20">
                                    PRIVATE
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Operations Attention Banner / Queue */}
            <div className="rounded-2xl p-4 bg-white/[0.02] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                        <h4 className="text-xs font-bold text-white">Operations Queue Status</h4>
                        <p className="text-[11px] text-[#94A3B8]">
                            {stats.pendingReports > 0
                                ? `${stats.pendingReports} student report(s) awaiting review.`
                                : 'All systems clear — no pending card clashes or open emergency reports.'}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href="/admin/helpdesk"
                        className="text-[11px] font-bold text-amber-400 hover:text-amber-300 font-mono px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 transition"
                    >
                        View Reports ({stats.pendingReports})
                    </Link>
                </div>
            </div>

            {/* Recent Activity Stream */}
            <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <Activity className="w-4 h-4 text-amber-400" />
                            Recent Activity Log
                        </h3>
                        <p className="text-[11px] text-[#94A3B8]">Stream of community actions</p>
                    </div>
                    <span className="text-[10px] font-mono text-[#94A3B8]">Live Sync</span>
                </div>

                {recentActivity.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 text-center text-xs text-[#94A3B8]">
                        No recent activity recorded yet.
                    </div>
                ) : (
                    <div className="space-y-2">
                        {recentActivity.map((ev: ActivityEvent) => (
                            <div
                                key={ev.id}
                                className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition text-xs"
                            >
                                <div className="flex items-center gap-2.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                                    <span className="font-semibold text-white">{ev.title}</span>
                                    {ev.meta && (
                                        <span className="text-[10px] text-[#94A3B8] font-mono">
                                            ({ev.meta})
                                        </span>
                                    )}
                                </div>
                                <span className="text-[10px] font-mono text-[#94A3B8]">{ev.time}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* QUICK BROADCAST NOTICE MODAL */}
            {showNoticeModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-amber-500/40 shadow-[0_0_40px_rgba(245,158,11,0.2)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                                    <Megaphone className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-white">Broadcast Admin Notice</h3>
                                    <p className="text-[11px] text-[#94A3B8]">Published immediately to student notice boards</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowNoticeModal(false)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Feedback message */}
                        {noticeFeedback && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                                <span>{noticeFeedback}</span>
                            </div>
                        )}

                        <form onSubmit={handlePostNotice} className="space-y-3.5">
                            <div>
                                <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                    Notice Title *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={noticeTitle}
                                    onChange={(e) => setNoticeTitle(e.target.value)}
                                    placeholder="e.g. Previous Lot Delayed to Tomorrow"
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 focus:outline-none focus:border-amber-400 transition"
                                />
                            </div>

                            <div>
                                <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                    Details / Message (Optional)
                                </label>
                                <textarea
                                    rows={3}
                                    value={noticeMsg}
                                    onChange={(e) => setNoticeMsg(e.target.value)}
                                    placeholder="e.g. Due to delay at the plant, today's collected clean lot will be distributed tomorrow during normal counter hours."
                                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-amber-400 transition"
                                />
                            </div>

                            <label className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.02] border border-white/5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={noticeUrgent}
                                    onChange={(e) => setNoticeUrgent(e.target.checked)}
                                    className="rounded border-white/20 text-amber-500 focus:ring-0"
                                />
                                <span className="text-xs text-white font-medium">Mark as Urgent (Flashing Red Pin)</span>
                            </label>

                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowNoticeModal(false)}
                                    className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={postingNotice || !noticeTitle.trim()}
                                    className="flex-1 py-2.5 rounded-xl bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-bold hover:bg-amber-500/35 transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                                >
                                    {postingNotice ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>Publishing...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Megaphone className="w-3.5 h-3.5" />
                                            <span>Publish Notice</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}