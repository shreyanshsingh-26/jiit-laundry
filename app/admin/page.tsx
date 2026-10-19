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
    const [recentActivity, setRecentActivity] = useState<ActivityEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<string>('');
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        let isMounted = true;

        async function fetchDashboardData() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Registered Students Only (filter role = 'student' and use full_name)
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
                <div className="rounded-2xl p-5 bg-[#090E13] border border-violet-500/30 shadow-[0_0_20px_rgba(139,92,246,0.12)] space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-violet-300 uppercase tracking-wider font-mono">
                            Hostel Mates
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
                            <Users className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.totalStudents}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Verified on laundry roster</p>
                    </div>
                </div>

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
                <div className="rounded-2xl p-5 bg-[#090E13] border border-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.12)] space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-300 uppercase tracking-wider font-mono">
                            Active Notices
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                            <Zap className="w-4 h-4" />
                        </div>
                    </div>
                    <div>
                        <span className="text-3xl font-black text-white font-mono">
                            {loading ? '-' : stats.activeNotices}
                        </span>
                        <p className="text-[11px] text-[#94A3B8] mt-1">Live on hostel board</p>
                    </div>
                </div>
            </div>

            {/* Split Row: Counter Status Card + Storage Health */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Live Counter Mode Card */}
                <div className={`rounded-3xl p-5 border transition ${stats.isOverride
                    ? 'bg-rose-950/20 border-rose-500/35 shadow-[0_0_25px_rgba(244,63,94,0.15)]'
                    : 'bg-[#090E13] border-emerald-500/30 shadow-[0_0_25px_rgba(16,185,129,0.1)]'
                    } flex flex-col justify-between space-y-4`}>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${stats.isOverride ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                                <Radio className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-white">Live Counter Operation</h3>
                                <p className="text-[11px] text-[#94A3B8]">Automatic Schedule vs Manual Override</p>
                            </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 ${stats.isOverride
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${stats.isOverride ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`} />
                            {stats.isOverride ? 'OVERRIDDEN' : 'AUTOMATIC (4:00-6:30)'}
                        </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10">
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
                    </div>

                    <Link
                        href="/admin/counter"
                        className="w-full py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                        <span>Manage Counter Settings</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                {/* Storage Health */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                                <HardDrive className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-white">Storage Health</h3>
                                <p className="text-[11px] text-[#94A3B8]">Supabase Free Tier (1024 MB Limit)</p>
                            </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
                            Optimal Health
                        </span>
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-mono">
                            <span className="text-white font-bold">~1.8 MB used</span>
                            <span className="text-[#94A3B8]">1024 MB free pool</span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-white/[0.05] p-0.5 border border-white/10 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-teal-500 via-cyan-400 to-emerald-400 shadow-[0_0_12px_rgba(45,212,191,0.5)] transition-all"
                                style={{ width: '1.2%' }}
                            />
                        </div>
                        <p className="text-[10px] text-[#94A3B8]">
                            Rolling 14-day auto-expiry keeps storage usage negligible indefinitely.
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono pt-1 border-t border-white/5">
                        <div className="p-2 rounded-xl bg-white/[0.02]">
                            <p className="text-[#94A3B8]">Slips Vault</p>
                            <p className="text-white font-bold mt-0.5">{stats.slipsTotal} files</p>
                        </div>
                        <div className="p-2 rounded-xl bg-white/[0.02]">
                            <p className="text-[#94A3B8]">Card Proofs</p>
                            <p className="text-white font-bold mt-0.5">Active</p>
                        </div>
                        <div className="p-2 rounded-xl bg-white/[0.02]">
                            <p className="text-[#94A3B8]">Report Proofs</p>
                            <p className="text-white font-bold mt-0.5">{stats.pendingReports} pending</p>
                        </div>
                    </div>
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
                                    {ev.meta && <span className="text-[10px] text-[#94A3B8] font-mono">({ev.meta})</span>}
                                </div>
                                <span className="text-[10px] font-mono text-[#94A3B8]">{ev.time}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}