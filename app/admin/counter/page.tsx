'use client';

import { useState, useEffect } from 'react';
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
} from 'lucide-react';

interface CounterOverride {
    id: string;
    is_override: boolean;
    reason: string | null;
    updated_at: string;
    updated_by: string | null;
}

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

export default function CounterDeskPage() {
    const supabase = createClient();
    const [override, setOverride] = useState<CounterOverride | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [lastUpdated, setLastUpdated] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);
    const [overrideReason, setOverrideReason] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const todayCycle = getTodayCycle();
    const scheduleOpen = isCounterOpenBySchedule();

    useEffect(() => {
        let isMounted = true;
        async function fetchOverride() {
            try {
                setLoading(true);
                const { data } = await supabase
                    .from('counter_overrides')
                    .select('id, is_override, reason, updated_at, updated_by')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();
                if (isMounted) {
                    setOverride(data as CounterOverride | null);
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
    }, [refreshKey, supabase]);

    const isOverrideActive = override?.is_override === true;
    const effectivelyOpen = isOverrideActive ? false : scheduleOpen;

    async function handleSetOverride() {
        if (!overrideReason.trim()) {
            setErrorMsg('Please enter a reason for the override.');
            return;
        }
        try {
            setSaving(true);
            setErrorMsg('');
            setSuccessMsg('');
            const { data: { user } } = await supabase.auth.getUser();
            if (override?.id) {
                await supabase.from('counter_overrides').update({
                    is_override: true,
                    reason: overrideReason.trim(),
                    updated_at: new Date().toISOString(),
                    updated_by: user?.email || null,
                }).eq('id', override.id);
            } else {
                await supabase.from('counter_overrides').insert({
                    is_override: true,
                    reason: overrideReason.trim(),
                    updated_by: user?.email || null,
                });
            }
            setSuccessMsg('Counter has been force-closed. Students will see the alert immediately.');
            setOverrideReason('');
            setRefreshKey((k) => k + 1);
        } catch (err) {
            console.error('Failed to set override:', err);
            setErrorMsg('Failed to apply override. Please try again.');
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
            if (override?.id) {
                await supabase.from('counter_overrides').update({
                    is_override: false,
                    reason: null,
                    updated_at: new Date().toISOString(),
                    updated_by: user?.email || null,
                }).eq('id', override.id);
            } else {
                await supabase.from('counter_overrides').insert({
                    is_override: false,
                    reason: null,
                    updated_by: user?.email || null,
                });
            }
            setSuccessMsg('Override cleared. Counter is back on automatic schedule.');
            setRefreshKey((k) => k + 1);
        } catch (err) {
            console.error('Failed to clear override:', err);
            setErrorMsg('Failed to clear override. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-white/10">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                        <Radio className="w-5 h-5 text-emerald-400" />
                        Counter Override Desk
                    </h1>
                    <p className="text-xs text-[#94A3B8] font-mono mt-0.5">LIVE COUNTER CONTROL · STUDENT-FACING STATUS</p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    {lastUpdated && (
                        <span className="text-[11px] font-mono text-[#94A3B8] hidden md:inline">Synced: {lastUpdated}</span>
                    )}
                    <button
                        type="button"
                        onClick={() => setRefreshKey((k) => k + 1)}
                        disabled={loading}
                        className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Live Status Banner */}
            <div className={`rounded-3xl p-6 border transition ${isOverrideActive
                    ? 'bg-rose-950/25 border-rose-500/40 shadow-[0_0_30px_rgba(244,63,94,0.18)]'
                    : effectivelyOpen
                        ? 'bg-emerald-950/20 border-emerald-500/35 shadow-[0_0_30px_rgba(16,185,129,0.12)]'
                        : 'bg-[#090E13] border-white/10'
                }`}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${isOverrideActive ? 'bg-rose-500/20 border border-rose-500/40'
                                : effectivelyOpen ? 'bg-emerald-500/20 border border-emerald-500/40'
                                    : 'bg-white/[0.04] border border-white/10'
                            }`}>
                            {isOverrideActive ? '🚨' : effectivelyOpen ? '🟢' : '🔴'}
                        </div>
                        <div>
                            <h2 className={`text-xl font-black ${isOverrideActive ? 'text-rose-300' : effectivelyOpen ? 'text-emerald-300' : 'text-white'}`}>
                                {isOverrideActive ? 'Counter Force-Closed' : effectivelyOpen ? 'Counter is OPEN' : 'Counter is Closed'}
                            </h2>
                            <p className="text-xs text-[#94A3B8] mt-0.5">
                                {isOverrideActive
                                    ? `Reason: "${override?.reason || 'No reason given'}" · Students see the crimson alert`
                                    : effectivelyOpen
                                        ? 'Automatic schedule — 4:00 PM to 6:30 PM · Students can submit slips'
                                        : 'Outside counter hours (4:00–6:30 PM) · Auto-resumes on next cycle day'}
                            </p>
                        </div>
                    </div>
                    <span className={`px-3 py-1.5 rounded-full text-[11px] font-mono font-bold flex items-center gap-2 shrink-0 ${isOverrideActive
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}>
                        <span className={`w-2 h-2 rounded-full ${isOverrideActive ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`} />
                        {isOverrideActive ? 'MANUAL OVERRIDE' : 'AUTO SCHEDULE'}
                    </span>
                </div>
                {override?.updated_at && (
                    <p className="text-[10px] font-mono text-[#94A3B8] mt-3 pt-3 border-t border-white/5">
                        Last changed: {new Date(override.updated_at).toLocaleString()}
                        {override.updated_by ? ` · by ${override.updated_by}` : ''}
                    </p>
                )}
            </div>

            {/* Two-column: Schedule Info + Control Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Today's Schedule */}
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
                            <p className="text-xs text-[#94A3B8] mt-1">Counter resumes Monday for Cycle A students.</p>
                        </div>
                    )}

                    <div className="space-y-2">
                        <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Weekly Cycle Schedule</p>
                        <div className="space-y-1.5">
                            {CYCLE_INFO.map((c) => (
                                <div key={c.cycleKey} className={`flex items-center justify-between px-3 py-2 rounded-xl ${todayCycle?.cycleKey === c.cycleKey ? `${c.bg} border ${c.border}` : 'bg-white/[0.02] border border-white/5'
                                    }`}>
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
                        <span className={`ml-auto text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${scheduleOpen ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-white/[0.04] text-[#94A3B8] border border-white/10'
                            }`}>
                            {scheduleOpen ? 'NOW OPEN' : 'CLOSED'}
                        </span>
                    </div>
                </div>

                {/* Override Control Panel */}
                <div className="rounded-3xl p-5 bg-[#090E13] border border-white/10 space-y-4">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                            <Zap className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-white">Override Control</h3>
                            <p className="text-[11px] text-[#94A3B8]">Manually force-close or restore the counter</p>
                        </div>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2.5">
                        <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-[11px] text-amber-200/80">
                            Override force-closes the counter for <strong>all students</strong> immediately. Students see a <span className="text-rose-300">crimson alert card</span> with your reason.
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
                        <div className="space-y-3">
                            <div>
                                <label className="text-[11px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">Reason for Force-Closing</label>
                                <textarea
                                    value={overrideReason}
                                    onChange={(e) => setOverrideReason(e.target.value)}
                                    placeholder="e.g. Machine breakdown — counter closed today"
                                    rows={3}
                                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-rose-500/50 focus:bg-white/[0.06] transition"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleSetOverride}
                                disabled={saving || !overrideReason.trim()}
                                className="w-full py-3 rounded-xl bg-rose-500/20 border border-rose-500/35 text-rose-300 text-sm font-bold hover:bg-rose-500/30 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                <AlertTriangle className="w-4 h-4" />
                                {saving ? 'Applying Override...' : 'Force-Close Counter Now'}
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30">
                                <p className="text-[10px] font-mono text-rose-300 font-bold uppercase mb-1">Active Override Reason:</p>
                                <p className="text-sm text-white font-semibold">&quot;{override?.reason || 'No reason given'}&quot;</p>
                                <p className="text-[10px] text-[#94A3B8] mt-2">All students see a force-closed alert on their screen.</p>
                            </div>
                            <button
                                type="button"
                                onClick={handleClearOverride}
                                disabled={saving}
                                className="w-full py-3 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-sm font-bold hover:bg-emerald-500/30 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                {saving ? 'Clearing Override...' : 'Restore Auto-Schedule'}
                            </button>
                            <p className="text-[10px] text-center text-[#94A3B8]">Counter will reopen on its normal schedule (4:00–6:30 PM) after clearing.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}