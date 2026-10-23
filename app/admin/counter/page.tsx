'use client';

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
    Radio,
    ShieldCheck,
    AlertTriangle,
    RefreshCw,
    CheckCircle2,
    XCircle,
    Clock,
    CalendarDays,
    Zap,
    Info,
    Timer,
    X,
    ExternalLink,
} from 'lucide-react';

interface CounterOverride {
    id: string;
    is_override: boolean;
    reason: string | null;
    updated_at: string;
    updated_by: string | null;
    expires_at: string | null;
}

type DurationType = 'manual' | '30min' | '1hr' | '2hr' | 'today';

interface DayInfo {
    label: string;
    cycleKey: 'mon_thu' | 'tue_fri' | 'wed_sat';
    days: string;
    color: string;
    bg: string;
    border: string;
}

const CYCLE_INFO: DayInfo[] = [
    { label: 'Cycle A', cycleKey: 'mon_thu', days: 'Mon & Thu', color: 'text-violet-400', bg: 'bg-violet-500/15', border: 'border-violet-500/30' },
    { label: 'Cycle B', cycleKey: 'tue_fri', days: 'Tue & Fri', color: 'text-sky-400', bg: 'bg-sky-500/15', border: 'border-sky-500/30' },
    { label: 'Cycle C', cycleKey: 'wed_sat', days: 'Wed & Sat', color: 'text-emerald-400', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30' },
];

// Counter overrides force-close the counter
const OVERRIDE_REASONS = [
    { label: '🔧 Machine Breakdown', value: 'Machine breakdown — counter closed temporarily' },
    { label: '🎌 Holiday', value: 'Counter closed today due to a holiday' },
    { label: '🔨 Maintenance', value: 'Counter closed for maintenance work' },
    { label: '🚨 Emergency', value: 'Counter closed due to an emergency' },
    { label: '👤 Staff Unavailable', value: 'Counter closed — staff unavailable today' },
    { label: '🚫 No Submission Today', value: 'No laundry submission today — counter closed' },
];

const DURATION_OPTIONS: { label: string; value: DurationType; desc: string }[] = [
    { label: 'Manual Restore', value: 'manual', desc: 'Stays closed until you manually reopen' },
    { label: '30 Minutes', value: '30min', desc: 'Auto-restores after 30 min' },
    { label: '1 Hour', value: '1hr', desc: 'Auto-restores after 1 hour' },
    { label: '2 Hours', value: '2hr', desc: 'Auto-restores after 2 hours' },
    { label: 'Close for Today', value: 'today', desc: 'Auto-restores at midnight tonight' },
];

function getTodayCycle(): DayInfo | null {
    const day = new Date().getDay();
    if (day === 1 || day === 4) return CYCLE_INFO[0];
    if (day === 2 || day === 5) return CYCLE_INFO[1];
    if (day === 3 || day === 6) return CYCLE_INFO[2];
    return null;
}

function isCounterOpenBySchedule(): boolean {
    const now = new Date();
    const total = now.getHours() * 60 + now.getMinutes();
    const day = now.getDay();
    if (day === 0) return false;
    return total >= 16 * 60 && total <= 18 * 60 + 30;
}

function getExpiresAt(duration: DurationType): string | null {
    if (duration === 'manual') return null;
    const now = new Date();
    if (duration === '30min') { now.setMinutes(now.getMinutes() + 30); return now.toISOString(); }
    if (duration === '1hr') { now.setHours(now.getHours() + 1); return now.toISOString(); }
    if (duration === '2hr') { now.setHours(now.getHours() + 2); return now.toISOString(); }
    if (duration === 'today') {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        return end.toISOString();
    }
    return null;
}

function formatCountdown(expiresAt: string): string {
    const diff = new Date(expiresAt).getTime() - Date.now();
    if (diff <= 0) return 'Expiring...';
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    if (h > 0) return `${h}h ${m}m remaining`;
    if (m > 0) return `${m}m ${s}s remaining`;
    return `${s}s remaining`;
}

function getProgressPct(override: CounterOverride): number {
    if (!override.expires_at || !override.updated_at) return 100;
    const total = new Date(override.expires_at).getTime() - new Date(override.updated_at).getTime();
    const elapsed = Date.now() - new Date(override.updated_at).getTime();
    if (total <= 0) return 100;
    return Math.max(0, 100 - Math.min(100, (elapsed / total) * 100));
}

export default function CounterDeskPage() {
    const supabase = useMemo(() => createClient(), []);
    const [override, setOverride] = useState<CounterOverride | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [lastUpdated, setLastUpdated] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);

    const [overrideReason, setOverrideReason] = useState('');
    const [selectedDuration, setSelectedDuration] = useState<DurationType>('manual');
    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [, setTick] = useState(0);

    const todayCycle = getTodayCycle();
    const scheduleOpen = isCounterOpenBySchedule();
    const isOverrideActive = override?.is_override === true;
    const isTimed = isOverrideActive && Boolean(override?.expires_at);
    const effectivelyOpen = isOverrideActive ? false : scheduleOpen;
    const selectedDurationLabel = DURATION_OPTIONS.find((d) => d.value === selectedDuration)?.label || '';

    // Log admin actions to activity_logs for audit trail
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
            console.error('Failed to write activity log:', err);
        }
    };

    // Fetch override status & auto-clear if expired
    useEffect(() => {
        let isMounted = true;
        async function fetchOverride() {
            try {
                setLoading(true);
                const { data } = await supabase
                    .from('counter_overrides')
                    .select('id, is_override, reason, updated_at, updated_by, expires_at')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                const ovData = data as CounterOverride | null;

                // Auto-clear if override expired
                if (ovData?.is_override && ovData.expires_at) {
                    if (new Date(ovData.expires_at).getTime() <= Date.now()) {
                        const { data: { user } } = await supabase.auth.getUser();
                        await supabase
                            .from('counter_overrides')
                            .update({
                                is_override: false,
                                reason: null,
                                expires_at: null,
                                updated_at: new Date().toISOString(),
                                updated_by: user?.email || null,
                            })
                            .eq('id', ovData.id);

                        void logActivity('counter_auto_restored', 'Counter override expired and auto-restored to schedule');

                        if (isMounted) {
                            setOverride({ ...ovData, is_override: false, expires_at: null });
                            setLastUpdated(new Date().toLocaleTimeString());
                        }
                        return;
                    }
                }

                if (isMounted) {
                    setOverride(ovData);
                    setLastUpdated(new Date().toLocaleTimeString());
                }
            } catch (err) {
                console.error('Failed to fetch counter override:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void fetchOverride();
        return () => { isMounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]);

    // Live Realtime sync for counter override across all admin tabs/devices
    useEffect(() => {
        const channel = supabase
            .channel('counter_desk_realtime')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'counter_overrides' },
                () => {
                    setRefreshKey((k) => k + 1);
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [supabase]);

    // 1-second interval ticker for active timed overrides
    useEffect(() => {
        if (!isOverrideActive || !override?.expires_at) return;

        const intervalId = setInterval(() => {
            setTick((t) => t + 1);

            // Auto-refresh when expired
            if (override.expires_at && new Date(override.expires_at).getTime() <= Date.now()) {
                setRefreshKey((prev) => prev + 1);
            }
        }, 1000);

        return () => clearInterval(intervalId);
    }, [isOverrideActive, override?.expires_at]);

    const countdown = isTimed && override?.expires_at ? formatCountdown(override.expires_at) : '';
    const progressPct = isTimed && override ? getProgressPct(override) : 100;

    async function handleSetOverride() {
        if (!overrideReason.trim()) {
            setErrorMsg('Please enter a reason for the override.');
            return;
        }
        try {
            setSaving(true);
            setErrorMsg('');
            setSuccessMsg('');
            setShowConfirmModal(false);

            const { data: { user } } = await supabase.auth.getUser();
            const expiresAt = getExpiresAt(selectedDuration);
            const payload = {
                is_override: true,
                reason: overrideReason.trim(),
                updated_at: new Date().toISOString(),
                updated_by: user?.email || null,
                expires_at: expiresAt,
            };

            let resError = null;
            let currentId = override?.id;

            if (currentId) {
                const { error } = await supabase
                    .from('counter_overrides')
                    .update(payload)
                    .eq('id', currentId);
                resError = error;
            } else {
                const { data: inserted, error } = await supabase
                    .from('counter_overrides')
                    .insert(payload)
                    .select('id')
                    .maybeSingle();
                resError = error;
                if (inserted?.id) currentId = inserted.id;
            }

            if (resError) {
                console.error('Supabase error applying override:', resError);
                setErrorMsg(resError.message || 'Failed to save override to database.');
                return;
            }

            // Write to audit activity trail
            await logActivity(
                'counter_override',
                `Counter force-closed: "${overrideReason.trim()}" (${selectedDurationLabel})`,
                { reason: overrideReason.trim(), duration: selectedDuration, expires_at: expiresAt }
            );

            // Immediately reflect in local state
            setOverride({
                id: currentId || 'active',
                is_override: true,
                reason: overrideReason.trim(),
                updated_at: new Date().toISOString(),
                updated_by: user?.email || null,
                expires_at: expiresAt,
            });

            setSuccessMsg(
                selectedDuration === 'manual'
                    ? 'Counter force-closed. Restore manually when ready.'
                    : `Counter force-closed. Auto-restores: ${selectedDurationLabel}.`
            );
            setOverrideReason('');
            setSelectedDuration('manual');
            setRefreshKey((k) => k + 1);
        } catch (err: unknown) {
            console.error('Failed to set override:', err);
            const msg = err instanceof Error ? err.message : 'Failed to apply override.';
            setErrorMsg(msg);
        } finally {
            setSaving(false);
        }
    }

    async function handleExtend(minutes: number) {
        if (!override?.id) return;
        try {
            setSaving(true);
            setErrorMsg('');
            const base = override.expires_at ? new Date(override.expires_at) : new Date();
            base.setMinutes(base.getMinutes() + minutes);
            const newExpiry = base.toISOString();

            const { error } = await supabase
                .from('counter_overrides')
                .update({ expires_at: newExpiry, updated_at: new Date().toISOString() })
                .eq('id', override.id);

            if (error) {
                console.error('Failed to extend override:', error);
                setErrorMsg(error.message || 'Could not extend override.');
                return;
            }

            await logActivity(
                'counter_override',
                `Override extended by ${minutes} minutes (until ${new Date(newExpiry).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
                { minutes, new_expires_at: newExpiry }
            );

            setOverride((prev) => (prev ? { ...prev, expires_at: newExpiry } : null));
            setSuccessMsg(`Override extended by ${minutes} minutes.`);
            setRefreshKey((k) => k + 1);
        } catch (err) {
            console.error('Failed to extend override:', err);
        } finally {
            setSaving(false);
        }
    }

    async function handleClearOverride() {
        try {
            setSaving(true);
            setErrorMsg('');
            setSuccessMsg('');

            const { data: { user } } = await supabase.auth.getUser();
            const payload = {
                is_override: false,
                reason: null,
                updated_at: new Date().toISOString(),
                updated_by: user?.email || null,
                expires_at: null,
            };

            let resError = null;
            if (override?.id) {
                const { error } = await supabase
                    .from('counter_overrides')
                    .update(payload)
                    .eq('id', override.id);
                resError = error;
            } else {
                const { error } = await supabase
                    .from('counter_overrides')
                    .insert(payload);
                resError = error;
            }

            if (resError) {
                console.error('Supabase error clearing override:', resError);
                setErrorMsg(resError.message || 'Failed to clear override.');
                return;
            }

            await logActivity('counter_restored', 'Counter restored to automatic schedule');

            setOverride((prev) =>
                prev ? { ...prev, is_override: false, reason: null, expires_at: null } : null
            );
            setSuccessMsg('Override cleared. Counter is back on automatic schedule.');
            setRefreshKey((k) => k + 1);
        } catch (err: unknown) {
            console.error('Failed to clear override:', err);
            const msg = err instanceof Error ? err.message : 'Failed to clear override.';
            setErrorMsg(msg);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-6">
                                   {/* Page Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    {/* 📻 Glowing Emerald/Rose Status Squircle */}
                    <div
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center shrink-0 border transition ${
                            isOverrideActive
                                ? 'bg-rose-500/15 border-rose-500/30 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.25)]'
                                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.2)]'
                        }`}
                    >
                        <Radio className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                Counter Operations Desk
                            </h1>
                            <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border flex items-center gap-1 ${
                                    isOverrideActive
                                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        isOverrideActive ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                                    }`}
                                />
                                {isOverrideActive ? 'OVERRIDDEN' : effectivelyOpen ? 'OPEN NOW' : 'AUTO SCHEDULE'}
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            LIVE STUDENT STATUS &amp; OVERRIDE CONTROLS
                        </p>
                    </div>
                </div>

                {/* 🖥️ Desktop Only: Synced Time & Refresh (Hidden on mobile) */}
                <div className="hidden lg:flex items-center gap-2.5">
                    {lastUpdated && (
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                            Synced: {lastUpdated}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => setRefreshKey((k) => k + 1)}
                        disabled={loading}
                        className="px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

                        {/* Live Status Banner — Glowing Cyber Card */}
            <div
                className={`rounded-3xl p-4 sm:p-5 border transition relative overflow-hidden ${
                    isOverrideActive
                        ? 'bg-gradient-to-br from-rose-950/40 via-[#0D1117] to-[#090E13] border-rose-500/40 shadow-[0_0_35px_rgba(244,63,94,0.18)]'
                        : effectivelyOpen
                        ? 'bg-gradient-to-br from-emerald-950/40 via-[#0D1117] to-[#090E13] border-emerald-500/40 shadow-[0_0_35px_rgba(16,185,129,0.18)]'
                        : 'bg-gradient-to-br from-slate-900/60 via-[#0D1117] to-[#090E13] border-white/10 shadow-[0_0_25px_rgba(255,255,255,0.03)]'
                }`}
            >
                {/* Ambient Top Glow Line */}
                <div
                    className={`absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent ${
                        isOverrideActive
                            ? 'via-rose-500/60'
                            : effectivelyOpen
                            ? 'via-emerald-400/60'
                            : 'via-sky-400/40'
                    } to-transparent`}
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        {/* 🌟 Icon Squircle */}
                        <div
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-inner ${
                                isOverrideActive
                                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 shadow-[0_0_15px_rgba(244,63,94,0.3)]'
                                    : effectivelyOpen
                                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                                    : 'bg-sky-500/10 border-sky-500/20 text-sky-400 shadow-[0_0_15px_rgba(56,189,248,0.15)]'
                            }`}
                        >
                            {isOverrideActive ? (
                                <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" />
                            ) : effectivelyOpen ? (
                                <Radio className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
                            ) : (
                                <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
                            )}
                        </div>

                        {/* Title & Description */}
                        <div className="min-w-0">
                            <h2
                                className={`text-base sm:text-lg font-black tracking-tight ${
                                    isOverrideActive
                                        ? 'text-rose-300'
                                        : effectivelyOpen
                                        ? 'text-emerald-300'
                                        : 'text-white'
                                }`}
                            >
                                {isOverrideActive
                                    ? 'Counter Force-Closed'
                                    : effectivelyOpen
                                    ? 'Counter is OPEN'
                                    : 'Counter is Closed'}
                            </h2>
                            <p className="text-xs text-[#94A3B8] leading-snug mt-0.5">
                                {isOverrideActive
                                    ? `"${override?.reason || 'No reason given'}" · Students see crimson alert`
                                    : effectivelyOpen
                                    ? 'Automatic schedule — 4:00 PM to 6:30 PM'
                                    : 'Outside counter hours · Daily window: 4:00 – 6:30 PM'}
                            </p>

                            {isTimed && countdown && (
                                <p className="text-xs font-mono text-rose-300 mt-1 flex items-center gap-1.5 font-bold">
                                    <Timer className="w-3.5 h-3.5" />
                                    <span>{countdown}</span>
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Mode Pill Badge */}
                    <div className="flex items-center justify-between sm:flex-col sm:items-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-white/5">
                        <span
                            className={`px-3 py-1 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 border shadow-sm ${
                                isOverrideActive
                                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            }`}
                        >
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                    isOverrideActive ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                                }`}
                            />
                            {isOverrideActive ? 'MANUAL OVERRIDE' : 'AUTO SCHEDULE'}
                        </span>

                        {isTimed && override?.expires_at && (
                            <span className="text-[10px] font-mono text-[#94A3B8]">
                                Expires {new Date(override.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        )}
                    </div>
                </div>

                {/* Timed progress bar */}
                {isTimed && (
                    <div className="mt-3.5 space-y-1">
                        <div className="w-full h-1.5 rounded-full bg-white/[0.05] overflow-hidden">
                            <div
                                className="h-full rounded-full bg-rose-400 transition-all duration-1000 shadow-[0_0_8px_rgba(244,63,94,0.6)]"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                        <p className="text-[10px] font-mono text-[#94A3B8]">Override duration remaining</p>
                    </div>
                )}

                {/* Subtle Footer Timestamp */}
                {override?.updated_at && (
                    <div className="text-[10px] font-mono text-[#94A3B8]/60 mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between">
                        <span>Status: {isOverrideActive ? 'Manual Override Active' : 'Automatic Schedule'}</span>
                        <span>Updated: {new Date(override.updated_at).toLocaleDateString([], { month: 'short', day: 'numeric' })}, {new Date(override.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                )}
            </div>

            {/* Two-column: Schedule + Override Control */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Today's Schedule */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 space-y-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                            <CalendarDays className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-white">Today&apos;s Schedule</h3>
                            <p className="text-[11px] text-[#94A3B8]">Assigned cycle for today</p>
                        </div>
                    </div>

                    {todayCycle ? (
                        <div className={`p-4 rounded-2xl ${todayCycle.bg} border ${todayCycle.border}`}>
                            <div className="flex items-center justify-between mb-2">
                                <span className={`text-xs font-mono font-bold uppercase ${todayCycle.color}`}>{todayCycle.label}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full ${todayCycle.bg} border ${todayCycle.border} ${todayCycle.color} font-mono`}>{todayCycle.days}</span>
                            </div>
                            <p className="text-white font-semibold text-sm">Students on this cycle can submit today</p>
                            <p className="text-[11px] text-[#94A3B8] mt-1">Counter window: <span className="text-white font-mono">4:00 PM – 6:30 PM</span></p>
                        </div>
                    ) : (
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                            <p className="text-white font-semibold">Sunday — No counter today</p>
                            <p className="text-xs text-[#94A3B8] mt-1">Counter resumes Monday for Cycle A.</p>
                        </div>
                    )}

                    <div className="space-y-2">
                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Weekly Cycle Schedule</p>
                        <div className="space-y-1.5">
                            {CYCLE_INFO.map((c) => (
                                <div key={c.cycleKey} className={`flex items-center justify-between px-3 py-2 rounded-xl ${todayCycle?.cycleKey === c.cycleKey ? `${c.bg} border ${c.border}` : 'bg-white/[0.02] border border-white/5'}`}>
                                    <span className={`text-xs font-semibold ${todayCycle?.cycleKey === c.cycleKey ? c.color : 'text-[#94A3B8]'}`}>{c.label}</span>
                                    <span className="text-[11px] font-mono text-white/70">{c.days}</span>
                                    {todayCycle?.cycleKey === c.cycleKey && (
                                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full ${c.bg} ${c.color} border ${c.border}`}>TODAY</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center gap-2.5">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                            <p className="text-[11px] font-bold text-white">Daily Counter Window</p>
                            <p className="text-[10px] text-[#94A3B8] font-mono">4:00 PM – 6:30 PM (Mon–Sat)</p>
                        </div>
                        <span className={`ml-auto text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${scheduleOpen ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-white/[0.04] text-[#94A3B8] border border-white/10'}`}>
                            {scheduleOpen ? 'NOW OPEN' : 'CLOSED'}
                        </span>
                    </div>
                </div>

                {/* Right: Override Control */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 space-y-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                            <Zap className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-white">Override Control</h3>
                            <p className="text-[11px] text-[#94A3B8]">Force-close or restore the counter</p>
                        </div>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2.5">
                        <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-amber-200/80">
                            Override force-closes the counter for <strong>all students</strong> immediately. They see a <span className="text-rose-300 font-semibold">crimson alert card</span> with your reason.
                        </p>
                    </div>

                    {successMsg && (
                        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <p className="text-xs text-emerald-300">{successMsg}</p>
                        </div>
                    )}
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2">
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <p className="text-xs text-rose-300">{errorMsg}</p>
                        </div>
                    )}

                    {!isOverrideActive ? (
                        <div className="space-y-4">
                            {/* Override Quick Presets */}
                            <div>
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-2">
                                    Quick Presets — Closes Counter
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {OVERRIDE_REASONS.map((qr) => (
                                        <button
                                            key={qr.value}
                                            type="button"
                                            onClick={() => setOverrideReason(qr.value)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition active:scale-95 cursor-pointer ${overrideReason === qr.value
                                                ? 'bg-rose-500/25 border-rose-500/50 text-rose-200'
                                                : 'bg-white/[0.04] border-white/10 text-white/70 hover:text-white hover:bg-white/[0.08]'
                                                }`}
                                        >
                                            {qr.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Info-only scenario — Previous Lot Delayed */}
                            <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 space-y-2">
                                <p className="text-[10px] font-mono text-sky-300 uppercase font-bold flex items-center gap-1.5">
                                    🔄 Previous Lot Delayed?
                                </p>
                                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                                    If the previous batch wasn&apos;t returned and will come tomorrow, <strong className="text-white">don&apos;t use an override</strong> — the counter can still stay open for fresh submissions.
                                    Post it as an <span className="text-sky-300 font-semibold">announcement notice</span> instead so students are informed without closing the counter.
                                </p>
                                <a
                                    href="/admin/helpdesk?create=lot_delayed"
                                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300 hover:text-sky-200 transition"
                                >
                                    <ExternalLink className="w-3 h-3" />
                                    Broadcast &quot;Previous Lot Delayed&quot; Notice
                                </a>
                            </div>

                            {/* Custom Reason */}
                            <div>
                                <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                    Reason (editable)
                                </label>
                                <textarea
                                    value={overrideReason}
                                    onChange={(e) => setOverrideReason(e.target.value)}
                                    placeholder="e.g. Machine breakdown — counter closed today"
                                    rows={2}
                                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-rose-500/50 focus:bg-white/[0.06] transition"
                                />
                            </div>

                            {/* Duration Selector */}
                            <div>
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-2">Duration</p>
                                <div className="space-y-1.5">
                                    {DURATION_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setSelectedDuration(opt.value)}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition active:scale-95 cursor-pointer ${selectedDuration === opt.value
                                                ? 'bg-violet-500/15 border-violet-500/40 text-white'
                                                : 'bg-white/[0.02] border-white/5 text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                                                }`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2.5 h-2.5 rounded-full border-2 flex-shrink-0 ${selectedDuration === opt.value ? 'border-violet-400 bg-violet-400' : 'border-white/20'
                                                    }`} />
                                                <span className="font-semibold">{opt.label}</span>
                                            </div>
                                            <span className="text-[10px] font-mono text-[#94A3B8]">{opt.desc}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Student Preview */}
                            {overrideReason.trim() && (
                                <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/25 space-y-1">
                                    <p className="text-[10px] font-mono text-rose-300 font-bold uppercase">👁 Students Will See:</p>
                                    <p className="text-xs text-white font-semibold">&quot;{overrideReason.trim()}&quot;</p>
                                    <p className="text-[10px] text-[#94A3B8]">Duration: {selectedDurationLabel}</p>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => {
                                    if (!overrideReason.trim()) {
                                        setErrorMsg('Please enter or select a reason first.');
                                        return;
                                    }
                                    setErrorMsg('');
                                    setShowConfirmModal(true);
                                }}
                                disabled={saving}
                                className="w-full py-3 rounded-xl bg-rose-500/20 border border-rose-500/35 text-rose-300 text-sm font-bold hover:bg-rose-500/30 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                <AlertTriangle className="w-4 h-4" />
                                {saving ? 'Applying Override...' : 'Force-Close Counter Now'}
                            </button>
                        </div>
                    ) : (
                        /* Active override state */
                        <div className="space-y-4">
                            <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30 space-y-3">
                                <div>
                                    <p className="text-[10px] font-mono text-rose-300 font-bold uppercase mb-1">Active Override Reason:</p>
                                    <p className="text-sm text-white font-semibold">&quot;{override?.reason || 'No reason given'}&quot;</p>
                                </div>
                                {isTimed && countdown ? (
                                    <div className="flex items-center gap-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20">
                                        <Timer className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                                        <span className="text-xs font-mono text-rose-200 font-bold">{countdown}</span>
                                        <span className="text-[10px] text-[#94A3B8] ml-auto">
                                            until {override?.expires_at ? new Date(override.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2 p-2 rounded-lg bg-white/[0.03] border border-white/10">
                                        <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                                        <span className="text-[11px] text-[#94A3B8] font-mono">Manual restore required</span>
                                    </div>
                                )}
                                <p className="text-[10px] text-[#94A3B8]">All students see a force-closed alert on their screen.</p>
                                {override?.updated_by && (
                                    <p className="text-[10px] text-[#94A3B8] font-mono">Set by: {override.updated_by}</p>
                                )}
                            </div>

                            {isTimed && (
                                <div>
                                    <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-2">Extend Override</p>
                                    <div className="flex gap-2">
                                        <button type="button" onClick={() => void handleExtend(15)} disabled={saving}
                                            className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-50">
                                            +15 min
                                        </button>
                                        <button type="button" onClick={() => void handleExtend(30)} disabled={saving}
                                            className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-50">
                                            +30 min
                                        </button>
                                        <button type="button" onClick={() => void handleExtend(60)} disabled={saving}
                                            className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/[0.08] transition cursor-pointer disabled:opacity-50">
                                            +1 hr
                                        </button>
                                    </div>
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => void handleClearOverride()}
                                disabled={saving}
                                className="w-full py-3 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-sm font-bold hover:bg-emerald-500/30 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                {saving ? 'Restoring...' : 'Restore Auto-Schedule Now'}
                            </button>
                            <p className="text-[10px] text-center text-[#94A3B8]">
                                Counter resumes its normal 4:00–6:30 PM schedule after restoring.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Confirmation Modal */}
            {showConfirmModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-rose-500/40 shadow-[0_0_40px_rgba(244,63,94,0.2)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                                    <AlertTriangle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-white">Enable Manual Override?</h3>
                                    <p className="text-[11px] text-[#94A3B8]">This will affect all students immediately.</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-2.5 p-4 rounded-2xl bg-white/[0.02] border border-white/10">
                            <div className="flex justify-between text-xs gap-4">
                                <span className="text-[#94A3B8] font-mono uppercase text-[10px] font-bold shrink-0">Reason</span>
                                <span className="text-white font-semibold text-right">&quot;{overrideReason}&quot;</span>
                            </div>
                            <div className="border-t border-white/5" />
                            <div className="flex justify-between text-xs">
                                <span className="text-[#94A3B8] font-mono uppercase text-[10px] font-bold">Duration</span>
                                <span className="text-white font-semibold">{selectedDurationLabel}</span>
                            </div>
                            <div className="border-t border-white/5" />
                            <div className="flex justify-between text-xs">
                                <span className="text-[#94A3B8] font-mono uppercase text-[10px] font-bold">Effect</span>
                                <span className="text-rose-300 font-semibold">All students see crimson alert</span>
                            </div>
                            {selectedDuration !== 'manual' && (
                                <>
                                    <div className="border-t border-white/5" />
                                    <div className="flex justify-between text-xs">
                                        <span className="text-[#94A3B8] font-mono uppercase text-[10px] font-bold">Auto-Restore</span>
                                        <span className="text-emerald-300 font-semibold">
                                            {selectedDuration === '30min' && 'In 30 minutes'}
                                            {selectedDuration === '1hr' && 'In 1 hour'}
                                            {selectedDuration === '2hr' && 'In 2 hours'}
                                            {selectedDuration === 'today' && 'At midnight tonight'}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => setShowConfirmModal(false)}
                                className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleSetOverride()}
                                disabled={saving}
                                className="flex-1 py-2.5 rounded-xl bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-bold hover:bg-rose-500/35 transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {saving ? 'Applying...' : 'Confirm Override'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}