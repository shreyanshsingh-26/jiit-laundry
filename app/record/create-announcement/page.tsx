'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Zap,
    AlertTriangle,
    Loader2,
    CheckCircle2,
    ShieldAlert,
    Clock,
} from 'lucide-react';

export default function CreateAnnouncementPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loadingUser, setLoadingUser] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [authorName, setAuthorName] = useState<string>('Hostel Resident');

    // Form inputs
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [isUrgent, setIsUrgent] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Quick templates for fast hostel notices
    const templates = [
        'Counter queue is very long right now (20+ students)',
        'Laundry counter is closed early today',
        'Staff is taking a 15-minute break',
        'Clothes delivery delayed until next slot',
    ];

    useEffect(() => {
        let isMounted = true;

        async function fetchUserProfile() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!isMounted) return;
                if (!user) {
                    router.replace('/login');
                    return;
                }
                setUserId(user.id);

                const { data: profile } = await supabase
                    .from('profiles')
                    .select('full_name')
                    .eq('id', user.id)
                    .maybeSingle();

                if (isMounted && profile?.full_name) {
                    setAuthorName(profile.full_name);
                }
            } catch (err) {
                console.error('Error fetching profile:', err);
            } finally {
                if (isMounted) setLoadingUser(false);
            }
        }

        void fetchUserProfile();

        return () => {
            isMounted = false;
        };
    }, [router, supabase]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);

        if (!title.trim()) {
            setErrorMsg('Please enter a notice title or headline.');
            return;
        }

        if (!userId) {
            setErrorMsg('User authentication error. Please log in again.');
            return;
        }

        try {
            setSubmitting(true);

            // Notice auto-expires tonight at 11:59:59 PM
            const endOfToday = new Date();
            endOfToday.setHours(23, 59, 59, 999);

            const { data: newNotice, error } = await supabase
                .from('announcements')
                .insert({
                    created_by: userId,
                    author_name: authorName,
                    title: title.trim(),
                    message: message.trim() ? message.trim() : '',
                                        is_urgent: isUrgent,
                    upvotes_count: 0,
                    upvoters: [],
                    expires_at: endOfToday.toISOString(),
                })
                .select()
                .maybeSingle();

            if (error) throw error;

            // 📝 Log broadcast to activity_logs for Admin Pulse
            try {
                const urgentTag = isUrgent ? ' (URGENT)' : '';
                await supabase.from('activity_logs').insert({
                    user_id: userId,
                    actor_name: authorName,
                    event_type: 'notice_broadcast',
                    description: `Posted Flash Notice: "${title.trim()}"${urgentTag}`,
                    meta: {
                        notice_id: newNotice?.id,
                        title: title.trim(),
                        is_urgent: isUrgent,
                        has_details: Boolean(message.trim()),
                    },
                });
            } catch (logErr) {
                console.warn('Could not write notice activity log:', logErr);
            }

            // 🔔 Dispatch Push Notification for both urgent & non-urgent notices
            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'notice_posted',
                        payload: {
                            title: title.trim(),
                            body: message.trim() || undefined,
                        },
                    }),
                });
            } catch (pushErr) {
                console.warn('Could not dispatch push for notice:', pushErr);
            }

            // Redirect back to record page to see the newly posted notice
            router.push('/record');
        } catch (err: unknown) {
            console.error('Failed to post announcement:', err);
            let msg = 'Failed to publish announcement. Please try again.';
            if (err instanceof Error) {
                msg = err.message;
            } else if (typeof err === 'object' && err !== null && 'message' in err) {
                msg = String((err as Record<string, unknown>).message);
            }
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    if (loadingUser) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Preparing notice board...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 relative overflow-x-hidden pb-16">
            {/* Ambient background glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[300px] bg-gradient-to-b from-amber-500/10 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

            <div className="max-w-md w-full mx-auto relative z-10 space-y-4">
                {/* Header */}
                <header className="flex items-center justify-between pb-2 border-b border-white/10">
                    <button
                        onClick={() => router.back()}
                        className="w-9 h-9 rounded-xl glass-panel border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white flex items-center justify-center gap-1.5">
                            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                            <span>Post Flash Notice</span>
                        </h1>
                        <p className="text-[10px] text-[#94A3B8] font-mono">BROADCAST TO HOSTEL RESIDENTS</p>
                    </div>
                    <div className="w-9" />
                </header>

                {/* Guidelines Banner */}
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-200/90 leading-relaxed">
                        Flash notices auto-expire at <strong>11:59 PM tonight</strong>. Post updates regarding queue length, staff availability, or counter delays.
                    </div>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Error display */}
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/35 flex items-center gap-2 text-xs text-red-200">
                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Quick Templates */}
                    <div className="space-y-1.5">
                        <label className="text-[11px] font-mono text-[#94A3B8] uppercase tracking-wider">
                            ⚡ Quick Templates (Tap to fill)
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {templates.map((tpl, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => setTitle(tpl)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-white/80 hover:text-white hover:bg-white/[0.08] text-[11px] text-left transition active:scale-98"
                                >
                                    {tpl}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Notice Title */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-white flex items-center justify-between">
                            <span>Notice Headline <span className="text-red-400">*</span></span>
                            <span className="text-[10px] font-mono text-[#94A3B8]">{title.length}/100</span>
                        </label>
                        <input
                            type="text"
                            maxLength={100}
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g. Counter queue is very long right now"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-sm focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition"
                        />
                    </div>

                    {/* Notice Details */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-white flex items-center justify-between">
                            <span>Additional Details (Optional)</span>
                            <span className="text-[10px] font-mono text-[#94A3B8]">{message.length}/300</span>
                        </label>
                        <textarea
                            rows={3}
                            maxLength={300}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Add helpful details (e.g. queue reaches up to the mess stairs, come after 5:30 PM)..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-sm focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition resize-none"
                        />
                    </div>

                    {/* Urgent Toggle */}
                    <div
                        onClick={() => setIsUrgent(!isUrgent)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${isUrgent
                                ? 'bg-red-500/15 border-red-500/40 shadow-[0_0_20px_rgba(239,68,68,0.2)]'
                                : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                            }`}
                    >
                        <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${isUrgent ? 'bg-red-500/20 text-red-300' : 'bg-white/[0.05] text-[#94A3B8]'}`}>
                                <ShieldAlert className="w-4 h-4" />
                            </div>
                            <div>
                                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                                    <span>Mark as Urgent Notice</span>
                                    {isUrgent && <span className="text-[10px] text-red-400 font-mono font-black">● URGENT</span>}
                                </p>
                                <p className="text-[10px] text-[#94A3B8]">Highlighted with red borders on residents&apos; noticeboards</p>
                            </div>
                        </div>

                        {/* Checkbox toggle indicator */}
                        <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${isUrgent ? 'bg-red-500 border-red-400 text-white' : 'border-white/30'}`}>
                            {isUrgent && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </div>
                    </div>

                    {/* Author Preview */}
                    <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Posting as:</span>
                        <strong className="text-white font-mono">{authorName}</strong>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/20 active:scale-98 transition disabled:opacity-50 cursor-pointer"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Publishing Notice...</span>
                            </>
                        ) : (
                            <>
                                <Zap className="w-4 h-4" />
                                <span>Publish Notice</span>
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}