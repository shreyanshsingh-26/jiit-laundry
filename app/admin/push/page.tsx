'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
    Bell,
    Send,
    Sun,
    Clock,
    Sparkles,
    CalendarDays,
    Users,
    AlertCircle,
    X,
    Loader2,
    Megaphone,
    ShieldCheck,
    Trash2,
    Zap,
} from 'lucide-react';

interface ActiveNoticeRow {
    id: string;
    title: string;
    message: string | null;
    is_urgent: boolean;
    author_name: string;
    created_at: string;
    expires_at: string;
}

interface PushHistoryRow {
    id: string;
    actor_name: string;
    description: string;
    created_at: string;
    meta?: { title?: string; body?: string; is_urgent?: boolean };
}

function getTodayCycleLabel(): { label: string; days: string; cycleKey: string } {
    const day = new Date().getDay();
    if (day === 1 || day === 4) return { label: 'Cycle A', days: 'Mon & Thu', cycleKey: 'mon_thu' };
    if (day === 2 || day === 5) return { label: 'Cycle B', days: 'Tue & Fri', cycleKey: 'tue_fri' };
    if (day === 3 || day === 6) return { label: 'Cycle C', days: 'Wed & Sat', cycleKey: 'wed_sat' };
    return { label: 'No Cycle Today', days: 'Sunday Closed', cycleKey: 'none' };
}

export default function AdminPushPage() {
    const supabase = useMemo(() => createClient(), []);

    const [todayCycle] = useState(getTodayCycleLabel());
    const [subCount, setSubCount] = useState<number | null>(null);
    const [cycleStudentsCount, setCycleStudentsCount] = useState<number | null>(null);
    const [loadingCounts, setLoadingCounts] = useState(true);

    // Failsafe Modal State
    const [pushModalOpen, setPushModalOpen] = useState(false);
    const [pushTarget, setPushTarget] = useState<'morning' | 'reminder' | null>(null);
    const [dispatchingPush, setDispatchingPush] = useState(false);
    const [lastDispatched, setLastDispatched] = useState<{ morning?: string; reminder?: string }>({});
    const [pushBanner, setPushBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    // Custom Broadcast Form State
    const [customTitle, setCustomTitle] = useState('');
    const [customBody, setCustomBody] = useState('');
    const [customAudience, setCustomAudience] = useState<'cycle' | 'all'>('cycle');
    const [sendingCustom, setSendingCustom] = useState(false);

    // Live Published Notices & Push History State
    const [activeNotices, setActiveNotices] = useState<ActiveNoticeRow[]>([]);
    const [pushHistory, setPushHistory] = useState<PushHistoryRow[]>([]);
    const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);

    const loadNoticeHistory = useCallback(async () => {
        const nowIso = new Date().toISOString();
        const [{ data: noticesData }, { data: logsData }] = await Promise.all([
            supabase
                .from('announcements')
                .select('id, title, message, is_urgent, author_name, created_at, expires_at')
                .gt('expires_at', nowIso)
                .order('created_at', { ascending: false }),
            supabase
                .from('activity_logs')
                .select('id, actor_name, description, created_at, meta')
                .eq('event_type', 'notice_broadcast')
                .order('created_at', { ascending: false })
                .limit(15),
        ]);
        if (noticesData) setActiveNotices(noticesData as ActiveNoticeRow[]);
        if (logsData) setPushHistory(logsData as PushHistoryRow[]);
    }, [supabase]);

    useEffect(() => {
        async function loadAudienceStats() {
            try {
                setLoadingCounts(true);

                // 1. Fetch total subscriptions count
                const res = await fetch('/api/admin/push-stats');
                const data = await res.json();
                setSubCount(data.count ?? 0);

                // 2. Count of students scheduled today
                if (todayCycle.cycleKey !== 'none') {
                    const { count: cycleCount } = await supabase
                        .from('laundry_assignments')
                        .select('*', { count: 'exact', head: true })
                        .eq('cycle_days', todayCycle.cycleKey);

                    setCycleStudentsCount(cycleCount ?? 0);
                } else {
                    setCycleStudentsCount(0);
                }
            } catch (err) {
                console.error('Failed to load audience stats:', err);
            } finally {
                setLoadingCounts(false);
            }
        }

        loadAudienceStats();
    }, [supabase, todayCycle.cycleKey]);
    useEffect(() => {
        const initTimer = setTimeout(() => {
            void loadNoticeHistory();
        }, 0);
        const channel = supabase
            .channel('admin_push_notices_realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
                void loadNoticeHistory();
            })
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, () => {
                void loadNoticeHistory();
            })
            .subscribe();

        return () => {
            clearTimeout(initTimer);
            void supabase.removeChannel(channel);
        };
    }, [supabase, loadNoticeHistory]);

    const handleDeleteActiveNotice = async (id: string) => {
        try {
            setDeletingNoticeId(id);
            await supabase.from('announcements').delete().eq('id', id);
            setActiveNotices((prev) => prev.filter((n) => n.id !== id));
        } finally {
            setDeletingNoticeId(null);
        }
    };

    const handleRepushNotice = async (title: string, bodyText?: string | null) => {
        try {
            const res = await fetch('/api/push/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'notice_broadcast',
                    payload: {
                        title,
                        body: bodyText || undefined,
                        targetAudience: 'all_students',
                    },
                }),
            });
            const data = await res.json();
            if (data.success) {
                setPushBanner({ type: 'success', message: `📢 Re-pushed "${title}" to all subscribed devices!` });
            } else {
                setPushBanner({ type: 'error', message: `⚠️ ${data.message || data.error || 'Failed to re-push'}` });
            }
            setTimeout(() => setPushBanner(null), 5000);
        } catch {
            setPushBanner({ type: 'error', message: '❌ Failed to re-push notice.' });
            setTimeout(() => setPushBanner(null), 5000);
        }
    };

    const handleConfirmFailsafePush = async () => {
        if (!pushTarget) return;
        try {
            setDispatchingPush(true);
            const endpoint = pushTarget === 'morning'
                ? '/api/cron/laundry-morning'
                : '/api/cron/laundry-reminder';
            const res = await fetch(endpoint);
            const data = await res.json();

            const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            setLastDispatched((prev) => ({ ...prev, [pushTarget]: timeStr }));

            if (data.success) {
                setPushBanner({
                    type: 'success',
                    message: `🚀 ${pushTarget === 'morning' ? '10 AM Morning Reminder' : '3 PM Counter Alert'} sent to ${data.count ?? data.delivered ?? 'targeted'} students!`,
                });
            } else {
                setPushBanner({
                    type: 'error',
                    message: `⚠️ ${data.message || data.error || 'Push delivered with response code'}`,
                });
            }
            setTimeout(() => setPushBanner(null), 5000);
            setPushModalOpen(false);
            setPushTarget(null);
        } catch (err) {
            console.error('Push dispatch failed:', err);
            setPushBanner({ type: 'error', message: '❌ Network failed when calling push trigger.' });
            setTimeout(() => setPushBanner(null), 5000);
        } finally {
            setDispatchingPush(false);
        }
    };

    const handleSendCustomBroadcast = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!customTitle.trim() || !customBody.trim()) return;

        try {
            setSendingCustom(true);
            const { data: { user } } = await supabase.auth.getUser();

            // 1. Publish to Flash Noticeboard (expires tonight 11:59:59 PM)
            const expiresAt = new Date();
            expiresAt.setHours(23, 59, 59, 999);

            const { error: annErr } = await supabase.from('announcements').insert({
                title: customTitle.trim(),
                message: customBody.trim(),
                is_urgent: true,
                author_name: 'Laundry Admin',
                created_by: user?.id,
                upvotes_count: 0,
                upvoters: [],
                expires_at: expiresAt.toISOString(),
            });
            if (annErr) throw annErr;

            // 2. Log to activity_logs for Admin Pulse & History
            await supabase.from('activity_logs').insert({
                user_id: user?.id,
                actor_name: 'Laundry Admin',
                event_type: 'notice_broadcast',
                description: `Emergency Broadcast: "${customTitle.trim()}"`,
                meta: {
                    title: customTitle.trim(),
                    body: customBody.trim(),
                    target_audience: customAudience,
                    is_urgent: true,
                },
            });

            // 3. Dispatch Web Push to student devices
            const res = await fetch('/api/push/notify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'notice_broadcast',
                    payload: {
                        title: customTitle.trim(),
                        body: customBody.trim(),
                        targetAudience: customAudience === 'cycle' ? 'cycle_today' : 'all_students',
                        cycleDays: customAudience === 'cycle' ? todayCycle.cycleKey : undefined,
                    },
                }),
            });

            const data = await res.json();
            if (data.success) {
                setPushBanner({
                    type: 'success',
                    message: `📢 Published to Flash Noticeboard & dispatched to ${data.count ?? data.sentCount ?? 'active'} devices!`,
                });
                setCustomTitle('');
                setCustomBody('');
                void loadNoticeHistory();
            } else {
                setPushBanner({
                    type: 'error',
                    message: `⚠️ Saved to Noticeboard, but push returned: ${data.message || data.error || 'No targeted devices'}`,
                });
                void loadNoticeHistory();
            }
            setTimeout(() => setPushBanner(null), 5000);
        } catch (err) {
            console.error('Custom broadcast error:', err);
            setPushBanner({ type: 'error', message: '❌ Failed to broadcast push notification.' });
            setTimeout(() => setPushBanner(null), 5000);
        } finally {
            setSendingCustom(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-fuchsia-500/15 border border-fuchsia-500/30 flex items-center justify-center text-fuchsia-400 shrink-0 shadow-[0_0_20px_rgba(232,121,249,0.25)]">
                        <Bell className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                Push &amp; Broadcast Center
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                                LIVE DISPATCHER
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            CRON FAILSAFES &bull; STUDENT BROADCASTS &bull; AUDIENCE TARGETING
                        </p>
                    </div>
                </div>
            </div>

            {/* Live Result Toast Banner */}
            {pushBanner && (
                <div
                    className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 shadow-xl animate-in fade-in duration-200 ${pushBanner.type === 'success'
                        ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/80 border-rose-500/40 text-rose-200'
                        }`}
                >
                    <Sparkles className="w-4 h-4 shrink-0 animate-pulse" />
                    <span>{pushBanner.message}</span>
                    <button onClick={() => setPushBanner(null)} className="ml-auto text-white/60 hover:text-white">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Audience Overview Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-[#090E13] border border-white/10 flex items-center justify-between">
                    <div>
                        <span className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Active Today</span>
                        <p className="text-base font-extrabold text-white mt-0.5">{todayCycle.label}</p>
                        <span className="text-[10px] text-emerald-400 font-mono">{todayCycle.days}</span>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
                        <CalendarDays className="w-4 h-4" />
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#090E13] border border-white/10 flex items-center justify-between">
                    <div>
                        <span className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Students On Today&apos;s Cycle</span>
                        <p className="text-2xl font-black text-white font-mono mt-0.5">
                            {loadingCounts ? '-' : cycleStudentsCount}
                        </p>
                        <span className="text-[10px] text-slate-400">Scheduled turn</span>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center">
                        <Users className="w-4 h-4" />
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#090E13] border border-white/10 flex items-center justify-between">
                    <div>
                        <span className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Devices Subscribed</span>
                        <p className="text-2xl font-black text-white font-mono mt-0.5">
                            {loadingCounts ? '-' : subCount}
                        </p>
                        <span className="text-[10px] text-emerald-400 font-mono">Ready for web push</span>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                        <ShieldCheck className="w-4 h-4" />
                    </div>
                </div>
            </div>

            {/* Section 1: Automated Daily Failsafes */}
            <div className="rounded-3xl p-6 bg-[#090E13] border border-white/10 space-y-4">
                {/* Clean, Executive Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                                <Sun className="w-4 h-4" />
                            </div>
                            <h2 className="text-sm font-bold text-white tracking-wide">
                                Automated Schedule Failsafes
                            </h2>
                        </div>
                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                            Bypass cron-job.org to test or immediately trigger scheduled routine reminders.
                        </p>
                    </div>

                    <span className="self-start sm:self-center px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.2)] flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        1-Tap Emergency Bypass
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Morning Reminder Card */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-amber-500/40 transition flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-amber-300 font-mono flex items-center gap-1.5">
                                    <Sun className="w-4 h-4 text-amber-400" /> 10:00 AM Drop-off Reminder
                                </span>
                                {lastDispatched.morning ? (
                                    <span className="text-[10px] font-mono text-emerald-400">
                                        ✓ Sent at {lastDispatched.morning}
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-mono text-[#94A3B8]">Cron at 10:00 AM</span>
                                )}
                            </div>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                Pings today&apos;s cycle students: <em>&quot;☀️ Laundry Drop-off Today: Counter opens 4:00 PM – 6:30 PM. Keep your laundry bag and slip ready!&quot;</em>
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setPushTarget('morning');
                                setPushModalOpen(true);
                            }}
                            className="w-full py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-lg shadow-amber-500/10"
                        >
                            <Send className="w-3.5 h-3.5 text-amber-400" />
                            <span>Force Dispatch 10 AM Push</span>
                        </button>
                    </div>

                    {/* Afternoon Reminder Card */}
                    <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-teal-500/40 transition flex flex-col justify-between gap-4">
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-teal-300 font-mono flex items-center gap-1.5">
                                    <Clock className="w-4 h-4 text-teal-400" /> 3:00 PM Counter Alert
                                </span>
                                {lastDispatched.reminder ? (
                                    <span className="text-[10px] font-mono text-emerald-400">
                                        ✓ Sent at {lastDispatched.reminder}
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-mono text-[#94A3B8]">Cron at 3:00 PM</span>
                                )}
                            </div>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                Pings today&apos;s cycle students: <em>&quot;🧺 Counter Opens in 1 Hour: 4:00 PM – 6:30 PM today. Keep your laundry bag and slip ready.&quot;</em>
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => {
                                setPushTarget('reminder');
                                setPushModalOpen(true);
                            }}
                            className="w-full py-2.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-200 text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-lg shadow-teal-500/10"
                        >
                            <Send className="w-3.5 h-3.5 text-teal-400" />
                            <span>Force Dispatch 3 PM Push</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Section 2: Custom Emergency Broadcast */}
            <div className="rounded-3xl p-6 bg-[#090E13] border border-white/10 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                    <div className="space-y-0.5">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                            <Megaphone className="w-4 h-4 text-fuchsia-400" /> Custom Emergency Push Broadcast
                        </h2>
                        <p className="text-xs text-[#94A3B8]">
                            Broadcast an urgent instant push notification to student phones with vibration and sound.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSendCustomBroadcast} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                Push Notification Title *
                            </label>
                            <input
                                type="text"
                                required
                                value={customTitle}
                                onChange={(e) => setCustomTitle(e.target.value)}
                                placeholder="e.g. Counter Closing Early Today (5:30 PM)"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 focus:outline-none focus:border-fuchsia-400 transition"
                            />
                        </div>

                        <div>
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                Target Audience *
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setCustomAudience('cycle')}
                                    className={`py-2 px-3 rounded-xl text-xs font-bold transition border text-left flex items-center gap-1.5 ${customAudience === 'cycle'
                                        ? 'bg-fuchsia-500/20 border-fuchsia-500/40 text-fuchsia-200'
                                        : 'bg-white/[0.02] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    <span className="w-2 h-2 rounded-full bg-fuchsia-400" />
                                    <span>Today&apos;s Cycle ({todayCycle.days})</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setCustomAudience('all')}
                                    className={`py-2 px-3 rounded-xl text-xs font-bold transition border text-left flex items-center gap-1.5 ${customAudience === 'all'
                                        ? 'bg-fuchsia-500/20 border-fuchsia-500/40 text-fuchsia-200'
                                        : 'bg-white/[0.02] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                                    <span>All Students (Hostel-wide)</span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                            Push Message Body *
                        </label>
                        <textarea
                            rows={3}
                            required
                            value={customBody}
                            onChange={(e) => setCustomBody(e.target.value)}
                            placeholder="e.g. Due to water pipeline maintenance at the laundry plant, drop-offs are closing at 5:30 PM today instead of 6:30 PM."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-fuchsia-400 transition"
                        />
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={sendingCustom || !customTitle.trim() || !customBody.trim()}
                            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 hover:from-fuchsia-500 hover:to-violet-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-fuchsia-500/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                            {sendingCustom ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Broadcasting...</span>
                                </>
                            ) : (
                                <>
                                    <Send className="w-3.5 h-3.5" />
                                    <span>Broadcast Push Now</span>
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>

            {/* Section 3: Live Published Notices & Push History */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Active Flash Notices */}
                <div className="rounded-3xl p-6 bg-[#090E13] border border-white/10 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-white/10">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                            <Zap className="w-4 h-4 text-amber-400" /> Live on Flash Noticeboard ({activeNotices.length})
                        </h2>
                        <span className="text-[10px] font-mono text-[#94A3B8]">EXPIRES 11:59 PM</span>
                    </div>

                    {activeNotices.length === 0 ? (
                        <p className="text-xs text-[#94A3B8] py-4 text-center">No active notices on the board right now.</p>
                    ) : (
                        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                            {activeNotices.map((n) => (
                                <div key={n.id} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${n.is_urgent ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
                                                    {n.is_urgent ? 'URGENT' : 'NOTICE'}
                                                </span>
                                                <span className="text-[10px] text-[#94A3B8]">{n.author_name}</span>
                                            </div>
                                            <p className="text-xs font-bold text-white mt-1">{n.title}</p>
                                            {n.message && <p className="text-[11px] text-[#94A3B8] mt-0.5">{n.message}</p>}
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleRepushNotice(n.title, n.message)}
                                                className="px-2.5 py-1 rounded-lg bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 text-[10px] font-bold hover:bg-fuchsia-500/25 transition cursor-pointer"
                                            >
                                                Re-push
                                            </button>
                                            <button
                                                type="button"
                                                disabled={deletingNoticeId === n.id}
                                                onClick={() => handleDeleteActiveNotice(n.id)}
                                                className="p-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 transition cursor-pointer disabled:opacity-50"
                                                title="Delete notice"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Push Broadcast History */}
                <div className="rounded-3xl p-6 bg-[#090E13] border border-white/10 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-white/10">
                        <h2 className="text-sm font-bold text-white flex items-center gap-2">
                            <Bell className="w-4 h-4 text-fuchsia-400" /> Recent Push &amp; Notice Log
                        </h2>
                        <span className="text-[10px] font-mono text-emerald-400">LIVE SYNC</span>
                    </div>

                    {pushHistory.length === 0 ? (
                        <p className="text-xs text-[#94A3B8] py-4 text-center">No broadcast records logged yet.</p>
                    ) : (
                        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                            {pushHistory.map((log) => (
                                <div key={log.id} className="p-3 rounded-2xl bg-white/[0.02] border border-white/8 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-white truncate">{log.description}</p>
                                        <p className="text-[10px] font-mono text-[#94A3B8]">
                                            {log.actor_name} &bull; {new Date(log.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                        </p>
                                    </div>
                                    {log.meta?.title && (
                                        <button
                                            type="button"
                                            onClick={() => handleRepushNotice(log.meta!.title!, log.meta!.body)}
                                            className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/15 text-white/80 hover:text-white text-[10px] font-bold shrink-0 cursor-pointer"
                                        >
                                            Re-send
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Failsafe Confirmation Modal */}
            {pushModalOpen && pushTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-fuchsia-500/40 p-6 space-y-4 shadow-2xl relative">
                        <div className="flex items-center justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2 text-fuchsia-400">
                                <AlertCircle className="w-5 h-5 text-amber-400" />
                                <h3 className="text-sm font-bold text-white">Confirm Push Dispatch</h3>
                            </div>
                            <button
                                type="button"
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
                                push notification to all students assigned to today&apos;s active laundry cycle (
                                <strong className="text-fuchsia-300">{todayCycle.days}</strong>).
                            </p>
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/90 leading-relaxed">
                                ⚠️ This triggers an actual push notification sound &amp; vibration on all subscribed student devices.
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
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
                                type="button"
                                onClick={handleConfirmFailsafePush}
                                disabled={dispatchingPush}
                                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-fuchsia-500/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
                            >
                                {dispatchingPush ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Dispatching...</span>
                                    </>
                                ) : (
                                    <>
                                        <Send className="w-3.5 h-3.5" />
                                        <span>Confirm &amp; Send Now</span>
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