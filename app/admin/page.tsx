'use client';

import { useState, useEffect, useMemo } from 'react';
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
    Trash2,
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
    actor_name?: string | null;
    event_type: string;
    description: string;
    created_at: string;
    meta?: Record<string, unknown>;
}

interface StorageFileEntry {
    path: string;
    name: string;
    size: number;
    created_at: string | null;
}

type BucketKey = 'laundry-slips' | 'laundry-cards' | 'lost-found-images' | 'report-images';

function getTodayCycleLabel(): { label: string; days: string } {
    const day = new Date().getDay();
    if (day === 1 || day === 4) return { label: 'Cycle A', days: 'Mon & Thu' };
    if (day === 2 || day === 5) return { label: 'Cycle B', days: 'Tue & Fri' };
    if (day === 3 || day === 6) return { label: 'Cycle C', days: 'Wed & Sat' };
    return { label: 'No Cycle Today', days: 'Sunday Closed' };
}

export default function AdminOverviewPage() {
    const supabase = useMemo(() => createClient(), []);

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

    const [storageSummary, setStorageSummary] = useState<{
        usedMb: number;
        usedPercent: number;
        buckets: Record<string, { count: number; bytes: number; files: StorageFileEntry[] }>;
    }>({ usedMb: 0, usedPercent: 0, buckets: {} });
    const [showStorageModal, setShowStorageModal] = useState(false);
    const [selectedBucket, setSelectedBucket] = useState<BucketKey>('laundry-slips');
    const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
    const [cleaningStorage, setCleaningStorage] = useState(false);
    const [storageFeedback, setStorageFeedback] = useState<string | null>(null);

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

                const { data: logsData, error: logsError } = await supabase
                    .from('activity_logs')
                    .select('*')
                    .order('created_at', { ascending: false })
                    .limit(25);

                if (logsError) {
                    console.error('[AdminPulse] Activity logs fetch error:', logsError);
                } else if (isMounted && logsData) {
                    setRecentActivity(logsData as ActivityEvent[]);
                }

                const [
                    { data: profs },
                    { data: slps },
                    { data: ntcs },
                    { data: rpts },
                    { data: ov },
                ] = await Promise.all([
                    supabase.from('profiles').select('id, full_name, role, created_at').eq('role', 'student'),
                    supabase.from('laundry_slips').select('id, laundry_date, created_at').gt('expires_at', new Date().toISOString()),
                    supabase.from('announcements').select('id, title, author_name, created_at').gt('expires_at', new Date().toISOString()),
                    supabase.from('reports').select('id, status').eq('status', 'open'),
                    supabase.from('counter_overrides').select('is_override, reason').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
                ]);

                const profilesData = (profs || []) as ProfileRow[];
                const slipsData = (slps || []) as SlipRow[];
                const noticesData = (ntcs || []) as NoticeRow[];
                const reportsData = (rpts || []) as ReportRow[];
                const ovData = ov as CounterRow | null;

                const todayStr = new Date().toLocaleDateString('en-CA');
                const slipsTodayCount = slipsData.filter((s) => s.laundry_date === todayStr).length;

                if (isMounted) {
                    setStats({
                        totalStudents: profilesData.length,
                        slipsToday: slipsTodayCount,
                        slipsTotal: slipsData.length,
                        activeNotices: noticesData.length,
                        pendingReports: reportsData.length,
                        isOverride: Boolean(ovData?.is_override),
                        overrideReason: ovData?.reason || '',
                    });
                    setLastUpdated(new Date().toLocaleTimeString());
                }

                const storageRes = await fetch('/api/admin/storage-cleanup').catch(() => null);
                if (storageRes?.ok && isMounted) {
                    const storageData = await storageRes.json();
                    const b = storageData.buckets || {};
                    setBucketCounts({
                        'laundry-slips': b['laundry-slips']?.count ?? 0,
                        'laundry-cards': b['laundry-cards']?.count ?? 0,
                        'lost-found-images': b['lost-found-images']?.count ?? 0,
                        'report-images': b['report-images']?.count ?? 0,
                    });
                    setStorageSummary({
                        usedMb: storageData.usedMb ?? 0,
                        usedPercent: storageData.usedPercent ?? 0,
                        buckets: b,
                    });
                }
            } catch (err: unknown) {
                console.error('[AdminPulse] Failed to load overview data:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchDashboardData();

        const channel = supabase
            .channel('admin_realtime_activity')
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'activity_logs',
                },
                (payload) => {
                    const newLog = payload.new as ActivityEvent;
                    setRecentActivity((prev) => [newLog, ...prev.filter((p) => p.id !== newLog.id).slice(0, 24)]);
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'announcements' },
                () => setRefreshKey((k) => k + 1)
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'reports' },
                () => setRefreshKey((k) => k + 1)
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'counter_overrides' },
                () => setRefreshKey((k) => k + 1)
            )
            .subscribe();

        return () => {
            isMounted = false;
            void supabase.removeChannel(channel);
        };
    }, [refreshKey, supabase]);

    const totalStorageFiles = Object.values(bucketCounts).reduce((a, b) => a + b, 0);

    async function handlePostNotice(e: React.FormEvent) {
        e.preventDefault();
        if (!noticeTitle.trim()) return;

        try {
            setPostingNotice(true);
            const { data: { user } } = await supabase.auth.getUser();

            const expiresAt = new Date();
            expiresAt.setHours(23, 59, 59, 999);

            const { error } = await supabase.from('announcements').insert({
                title: noticeTitle.trim(),
                message: noticeMsg.trim() || null,
                is_urgent: noticeUrgent,
                author_name: 'Laundry Admin',
                created_by: user?.id,
                expires_at: expiresAt.toISOString(),
            });

            if (error) throw error;

            await supabase.from('activity_logs').insert({
                user_id: user?.id,
                actor_name: 'Laundry Admin',
                event_type: 'notice_broadcast',
                description: `Broadcasted Notice: "${noticeTitle.trim()}"`,
                meta: {
                    title: noticeTitle.trim(),
                    body: noticeMsg.trim() || null,
                    is_urgent: noticeUrgent,
                },
            });

            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'notice_broadcast',
                        payload: {
                            title: noticeTitle.trim(),
                            body: noticeMsg.trim() || undefined,
                        },
                    }),
                });
            } catch (pushErr) {
                console.warn('Could not dispatch push for admin notice:', pushErr);
            }

            setNoticeFeedback('Notice published & pushed to hostel phones!');
            setTimeout(() => {
                setShowNoticeModal(false);
                setNoticeTitle('');
                setNoticeMsg('');
                setNoticeUrgent(false);
                setNoticeFeedback(null);
                setRefreshKey((k) => k + 1);
            }, 1000);
        } catch (err: unknown) {
            console.error('Failed to post notice:', err);
            setNoticeFeedback('Failed to post notice. Please try again.');
        } finally {
            setPostingNotice(false);
        }
    }

    async function handlePurgeExpiredSlips() {
        try {
            setCleaningStorage(true);
            setStorageFeedback(null);
            const res = await fetch('/api/admin/storage-cleanup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'purge_expired_slips' }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Cleanup failed');
            setStorageFeedback(`Purged ${data.removedDbRows} expired slip(s) and ${data.removedFiles} file(s).`);
            setSelectedPaths([]);
            setRefreshKey((k) => k + 1);
        } catch (err: unknown) {
            setStorageFeedback(err instanceof Error ? err.message : 'Cleanup failed.');
        } finally {
            setCleaningStorage(false);
        }
    }

    async function handleDeleteSelectedFiles() {
        if (selectedPaths.length === 0) return;
        try {
            setCleaningStorage(true);
            setStorageFeedback(null);
            const res = await fetch('/api/admin/storage-cleanup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'delete_files',
                    bucket: selectedBucket,
                    paths: selectedPaths,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Delete failed');
            setStorageFeedback(`Deleted ${data.removedFiles} file(s) from ${selectedBucket}.`);
            setSelectedPaths([]);
            setRefreshKey((k) => k + 1);
        } catch (err: unknown) {
            setStorageFeedback(err instanceof Error ? err.message : 'Delete failed.');
        } finally {
            setCleaningStorage(false);
        }
    }

    return (
        <div className="space-y-6">
            {/* Top Bar */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                System Overview
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
                                PULSE LIVE
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            REAL-TIME METRICS &amp; COMMUNITY ACTIVITY
                        </p>
                    </div>
                </div>

                <div className="hidden lg:flex items-center gap-2.5">
                    {lastUpdated && (
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                            Synced: {lastUpdated}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setRefreshKey((k) => k + 1)}
                        disabled={refreshing}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* 4 Live Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {/* 1. Hostel Mates */}
                <Link
                    href="/admin/students"
                    className="rounded-2xl p-3.5 sm:p-5 bg-[#090E13] border border-violet-500/30 hover:border-violet-500/50 shadow-[0_0_20px_rgba(139,92,246,0.12)] flex flex-col justify-between space-y-2 sm:space-y-3 transition group cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-bold text-violet-300 uppercase tracking-wider font-mono truncate">
                            Hostel Mates
                        </span>
                        <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400 shrink-0">
                            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.totalStudents}
                        </span>
                        <p className="text-[10px] sm:text-[11px] text-[#94A3B8] mt-0.5 truncate">On roster →</p>
                    </div>
                </Link>

                {/* 2. Slips Today */}
                <div className="rounded-2xl p-3.5 sm:p-5 bg-[#090E13] border border-emerald-500/30 shadow-[0_0_20px_rgba(52,211,153,0.12)] flex flex-col justify-between space-y-2 sm:space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-bold text-emerald-300 uppercase tracking-wider font-mono truncate">
                            Slips Today
                        </span>
                        <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                            <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.slipsToday}
                        </span>
                        <p className="text-[10px] sm:text-[11px] text-[#94A3B8] mt-0.5 truncate">Submitted today</p>
                    </div>
                </div>

                {/* 3. Slips in Vault */}
                <div className="rounded-2xl p-3.5 sm:p-5 bg-[#090E13] border border-sky-500/30 shadow-[0_0_20px_rgba(56,189,248,0.12)] flex flex-col justify-between space-y-2 sm:space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-bold text-sky-300 uppercase tracking-wider font-mono truncate">
                            In Vault
                        </span>
                        <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.slipsTotal}
                        </span>
                        <p className="text-[10px] sm:text-[11px] text-[#94A3B8] mt-0.5 truncate">Across students</p>
                    </div>
                </div>

                {/* 4. Active Notices */}
                <Link
                    href="/admin/helpdesk"
                    className="rounded-2xl p-3.5 sm:p-5 bg-[#090E13] border border-amber-500/30 hover:border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.12)] flex flex-col justify-between space-y-2 sm:space-y-3 transition group cursor-pointer"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] sm:text-xs font-bold text-amber-300 uppercase tracking-wider font-mono truncate">
                            Notices
                        </span>
                        <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                            <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-2xl sm:text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.activeNotices}
                        </span>
                        <p className="text-[10px] sm:text-[11px] text-[#94A3B8] mt-0.5 truncate">Live on board →</p>
                    </div>
                </Link>
            </div>

            {/* Split Row: Live Counter Operation + 4-Bucket Storage Health */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                <div
                    className={`rounded-3xl p-5 border transition flex flex-col justify-between space-y-4 ${stats.isOverride
                        ? 'bg-rose-950/20 border-rose-500/35 shadow-[0_0_25px_rgba(244,63,94,0.15)]'
                        : 'bg-[#090E13] border-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.1)]'
                        }`}
                >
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

                    <div className="space-y-2">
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

                {/* 4 Real Active Buckets */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                                <HardDrive className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-white">Storage Health</h3>
                                <p className="text-[11px] text-[#94A3B8]">4 Buckets · Supabase Free Tier</p>
                            </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setStorageFeedback(null);
                                    setSelectedPaths([]);
                                    setShowStorageModal(true);
                                }}
                                className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 transition flex items-center gap-1 cursor-pointer"
                            >
                                <Trash2 className="w-3 h-3" />
                                <span>Clean Storage</span>
                            </button>
                            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 flex items-center gap-1">
                                🛡️ Auto-Purge Active (14-Day Rolling)
                            </span>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-mono">
                            <span className="text-white font-bold">
                                {loading ? '-' : `${totalStorageFiles} files · ${storageSummary.usedMb} MB (${storageSummary.usedPercent}%)`}
                            </span>
                            <span className="text-[#94A3B8]">1024 MB pool</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-white/[0.05] p-0.5 border border-white/10 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-teal-500 via-cyan-400 to-emerald-400 shadow-[0_0_12px_rgba(45,212,191,0.5)] transition-all duration-500"
                                style={{ width: `${Math.min(100, Math.max(storageSummary.usedPercent, totalStorageFiles > 0 ? 1.5 : 0))}%` }}
                            />
                        </div>
                        <p className="text-[10px] text-[#94A3B8]">
                            Rolling 14-day auto-expiry keeps storage usage negligible indefinitely.
                        </p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/5">
                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-2">
                            Live Storage Buckets
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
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

                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition space-y-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-white font-semibold flex items-center gap-1.5">
                                        <span>🔍</span> Lost &amp; Found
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
                    </div>
                </div>
            </div>

            {/* Operations Attention Banner */}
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
                        <p className="text-[11px] text-[#94A3B8]">Live stream of community actions across JIIT Laundry</p>
                    </div>
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Live Sync</span>
                    </div>
                </div>

                {recentActivity.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/5 text-center text-xs text-[#94A3B8]">
                        No activity logs recorded yet. When students upload slips, post items, or raise tickets, they will stream in here live.
                    </div>
                ) : (
                    <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.1)_transparent]">
                        {recentActivity.map((ev: ActivityEvent) => {
                            const isSlip = ev.event_type.startsWith('slip');
                            const isCard = ev.event_type.startsWith('card');
                            const isTicket = ev.event_type.includes('ticket') || ev.event_type.includes('report');
                            const isLF = ev.event_type.includes('lost') || ev.event_type.includes('found');
                            const isNotice = ev.event_type.includes('notice');
                            const isStudent = ev.event_type.includes('student');

                            const dotColor = isSlip
                                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                                : isCard
                                    ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]'
                                    : isTicket
                                        ? 'bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                                        : isLF
                                            ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                                            : isNotice
                                                ? 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.6)]'
                                                : isStudent
                                                    ? 'bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.6)]'
                                                    : 'bg-white/60';

                            const tagBg = isSlip
                                ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                                : isCard
                                    ? 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20'
                                    : isTicket
                                        ? 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                                        : isLF
                                            ? 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                                            : isNotice
                                                ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
                                                : isStudent
                                                    ? 'text-violet-400 bg-violet-500/10 border-violet-500/20'
                                                    : 'text-white/60 bg-white/5 border-white/10';

                            const timeStr = ev.created_at ? new Date(ev.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';

                            return (
                                <div
                                    key={ev.id}
                                    className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-white/10 transition text-xs group"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                        <span className="font-semibold text-white truncate">
                                            {ev.description}
                                        </span>
                                        <span className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border shrink-0 hidden sm:inline ${tagBg}`}>
                                            {ev.event_type.replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-mono text-[#94A3B8] shrink-0 pl-2">
                                        {timeStr}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Quick Broadcast Notice Modal */}
            {showNoticeModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-amber-500/40 shadow-[0_0_40px_rgba(245,158,11,0.2)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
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

            {/* Storage Cleanup Modal */}
            {showStorageModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-lg rounded-3xl bg-[#0D1117] border border-white/15 p-6 space-y-4 shadow-2xl">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2">
                                <HardDrive className="w-5 h-5 text-cyan-400" />
                                <h3 className="text-sm font-bold text-white">Storage Cleanup Manager</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowStorageModal(false)}
                                className="text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {storageFeedback && (
                            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200 font-semibold">
                                {storageFeedback}
                            </div>
                        )}

                        {/* 1-Tap Safe Purge */}
                        <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-bold text-white">Purge Expired &amp; Orphaned Slips</p>
                                <p className="text-[10px] text-[#94A3B8]">
                                    Removes expired slips and unlinked files in laundry-slips.
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={cleaningStorage}
                                onClick={handlePurgeExpiredSlips}
                                className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs font-bold hover:bg-amber-500/30 transition cursor-pointer shrink-0 disabled:opacity-50"
                            >
                                {cleaningStorage ? 'Purging...' : '1-Tap Purge'}
                            </button>
                        </div>

                        {/* Bucket Tabs */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {(['laundry-slips', 'laundry-cards', 'lost-found-images', 'report-images'] as const).map((b) => (
                                <button
                                    key={b}
                                    type="button"
                                    onClick={() => {
                                        setSelectedBucket(b);
                                        setSelectedPaths([]);
                                    }}
                                    className={`px-2 py-1.5 rounded-xl text-[10px] font-mono font-bold border transition cursor-pointer truncate ${selectedBucket === b
                                            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                                            : 'bg-white/[0.02] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    {b} ({storageSummary.buckets[b]?.count ?? 0})
                                </button>
                            ))}
                        </div>

                        {/* File List */}
                        {(() => {
                            const files = storageSummary.buckets[selectedBucket]?.files || [];
                            const allSelected = files.length > 0 && selectedPaths.length === files.length;
                            return (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                                        <button
                                            type="button"
                                            onClick={() => setSelectedPaths(allSelected ? [] : files.map((f) => f.path))}
                                            className="text-cyan-300 font-semibold hover:underline cursor-pointer"
                                        >
                                            {allSelected ? 'Deselect All' : `Select All (${files.length})`}
                                        </button>
                                        <span>{selectedPaths.length} selected</span>
                                    </div>

                                    <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                                        {files.length === 0 ? (
                                            <p className="text-xs text-[#94A3B8] text-center py-6">Bucket is empty.</p>
                                        ) : (
                                            files.map((f) => {
                                                const checked = selectedPaths.includes(f.path);
                                                const kb = (f.size / 1024).toFixed(1);
                                                return (
                                                    <label
                                                        key={f.path}
                                                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.02] border border-white/8 hover:border-white/20 cursor-pointer text-xs"
                                                    >
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={(e) => {
                                                                    setSelectedPaths((prev) =>
                                                                        e.target.checked
                                                                            ? [...prev, f.path]
                                                                            : prev.filter((p) => p !== f.path)
                                                                    );
                                                                }}
                                                                className="rounded border-white/20 accent-rose-500"
                                                            />
                                                            <span className="text-white/90 font-mono text-[11px] truncate">{f.name}</span>
                                                        </div>
                                                        <span className="text-[10px] font-mono text-[#94A3B8] shrink-0">{kb} KB</span>
                                                    </label>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            );
                        })()}

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setShowStorageModal(false)}
                                className="px-4 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                disabled={cleaningStorage || selectedPaths.length === 0}
                                onClick={handleDeleteSelectedFiles}
                                className="px-4 py-2 rounded-xl bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-bold hover:bg-rose-500/35 transition cursor-pointer disabled:opacity-40 flex items-center gap-1.5"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Selected ({selectedPaths.length})</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}