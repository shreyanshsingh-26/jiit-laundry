/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    Shield,
    UserCheck,
    AlertCircle,
    Loader2,
    ArrowRight,
    Lock,
} from 'lucide-react';

export default function AdminOnboardingPage() {
    const router = useRouter();
    const supabase = createClient();

    const [initialLoading, setInitialLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // Form State (Defaulting to anonymous desk identity)
    const [userId, setUserId] = useState('');
    const [email, setEmail] = useState('');
    const [deskName, setDeskName] = useState('JIIT Laundry Desk');
    const [supportWhatsapp, setSupportWhatsapp] = useState('8586992630');

    useEffect(() => {
        async function verifyAdminAuth() {
            try {
                const { data: { user }, error } = await supabase.auth.getUser();

                if (error || !user) {
                    router.replace('/login');
                    return;
                }

                setUserId(user.id);
                setEmail(user.email || '');

                // Check if profile already exists
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('id, role')
                    .eq('id', user.id)
                    .maybeSingle();

                if (profile) {
                    if (profile.role === 'admin') {
                        router.replace('/admin/dashboard');
                    } else {
                        router.replace('/record');
                    }
                    return;
                }
            } catch (err: unknown) {
                console.error('Admin auth check error:', err);
            } finally {
                setInitialLoading(false);
            }
        }

        verifyAdminAuth();
    }, [router, supabase]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);

        const cleanPhone = supportWhatsapp.replace(/\D/g, '');
        if (cleanPhone.length !== 10) {
            setErrorMessage('Please enter a valid 10-digit WhatsApp support number.');
            return;
        }

        if (!deskName.trim()) {
            setErrorMessage('Please enter a public desk/team name.');
            return;
        }

        try {
            setSubmitting(true);

            const { data: { user } } = await supabase.auth.getUser();
            const currentUserId = user?.id || userId;

            // Upsert anonymous admin profile
            const { error: profileError } = await supabase.from('profiles').upsert({
                id: currentUserId,
                full_name: deskName.trim(),
                email: user?.email || email,
                whatsapp_number: `+91${cleanPhone}`,
                role: 'admin',
            });

            if (profileError) throw profileError;

            // Route directly to Admin Dashboard
            router.replace('/admin/dashboard');

        } catch (err: unknown) {
            console.error('Admin onboarding error:', err);
            const errObj = err as Record<string, unknown>;
            const msg = (errObj?.message as string) || (err instanceof Error ? err.message : 'Failed to setup admin account.');
            setErrorMessage(msg);
            setSubmitting(false);
        }
    };

    if (initialLoading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-violet-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Verifying admin credentials...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6 relative overflow-x-hidden">
            {/* Ambient Violet Glows */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[500px] h-[450px] bg-gradient-to-tr from-violet-600/15 via-indigo-600/10 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute bottom-1/4 right-0 w-72 h-72 bg-violet-600/10 rounded-full blur-[90px] pointer-events-none z-0" />

            {/* Header */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl flex items-center justify-center border border-violet-500/30 bg-violet-500/15 backdrop-blur-md shadow-md shadow-violet-500/20">
                        <Shield className="w-5 h-5 text-violet-400" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-base tracking-wide text-white drop-shadow-sm">
                            JIIT Laundry
                        </h1>
                        <p className="text-[10px] text-violet-400 font-mono tracking-wider font-semibold">ADMIN CONTROL DESK</p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full border border-violet-500/30 bg-violet-500/10 text-violet-300 shadow-sm backdrop-blur-md">
                    <Lock className="w-3 h-3 text-violet-400" />
                    <span>Protected</span>
                </div>
            </header>

            {/* Main Setup Card */}
            <main className="relative z-20 max-w-md w-full mx-auto pb-6 space-y-4">
                <div className="space-y-1">
                    <h2 className="text-xl font-bold text-white tracking-tight">
                        Setup Admin Helpdesk
                    </h2>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                        Configure the public identity students will see on announcements and support redirects. Your personal identity stays hidden.
                    </p>
                </div>

                {errorMessage && (
                    <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2.5 backdrop-blur-xl shadow-lg">
                        <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                        <p className="text-xs text-rose-200 leading-relaxed">{errorMessage}</p>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="rounded-3xl p-5 sm:p-6 space-y-4 border border-white/15 shadow-xl relative overflow-hidden bg-white/[0.04] backdrop-blur-xl">
                        <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-violet-400 to-transparent pointer-events-none" />

                        {/* Desk Public Display Name */}
                        <div>
                            <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                                Public Support / Desk Name
                            </label>
                            <input
                                type="text"
                                value={deskName}
                                onChange={(e) => setDeskName(e.target.value)}
                                placeholder="e.g. JIIT Laundry Desk"
                                className="w-full px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white text-sm focus:outline-none focus:border-violet-400 focus:ring-1 focus:ring-violet-400 transition"
                            />
                            <p className="text-[11px] text-[#94A3B8]/80 mt-1">
                                Shown on broadcasts and notices (e.g. &quot;Posted by JIIT Laundry Desk&quot;).
                            </p>
                        </div>

                        {/* Public Support WhatsApp */}
                        <div>
                            <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                                Helpdesk WhatsApp Number (Secondary Phone)
                            </label>
                            <div className="flex items-center rounded-xl bg-white/[0.06] border border-white/15 focus-within:border-violet-400 focus-within:ring-1 focus-within:ring-violet-400 transition overflow-hidden">
                                <span className="px-3.5 py-3 text-sm text-violet-400 font-mono border-r border-white/10 bg-white/[0.02]">+91</span>
                                <input
                                    type="tel"
                                    maxLength={10}
                                    value={supportWhatsapp}
                                    onChange={(e) => setSupportWhatsapp(e.target.value.replace(/\D/g, ''))}
                                    placeholder="8586992630"
                                    className="w-full px-4 py-3 bg-transparent text-white text-sm focus:outline-none font-mono tracking-wider"
                                />
                            </div>
                            <p className="text-[11px] text-[#94A3B8]/80 mt-1">
                                Students will be redirected here when they report issues or have number conflicts.
                            </p>
                        </div>

                        {/* Authenticated Admin Email (Read-only) */}
                        <div>
                            <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">
                                Linked Admin Google Account
                            </label>
                            <div className="w-full px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-white/70 text-[13px] flex items-center justify-between font-mono">
                                <span className="truncate">{email}</span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 shrink-0 ml-2">
                                    Root Admin
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-4 px-6 rounded-2xl font-bold text-sm transition-all duration-300 flex items-center justify-center gap-2.5 relative overflow-hidden bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white border border-violet-400/50 shadow-[0_4px_25px_rgba(139,92,246,0.3)] hover:shadow-[0_4px_30px_rgba(139,92,246,0.45)] active:scale-[0.98] cursor-pointer"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                                    <span className="tracking-wide font-medium">Activating desk...</span>
                                </>
                            ) : (
                                <>
                                    <span className="tracking-wide font-semibold">Enter Admin Dashboard</span>
                                    <ArrowRight className="w-4 h-4 text-violet-200" />
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </main>

            {/* Footer */}
            <footer className="relative z-20 max-w-md w-full mx-auto text-center pt-2 pb-1 text-[11px] text-[#94A3B8]/70">
                <div className="flex items-center justify-center gap-1.5 text-xs">
                    <UserCheck className="w-4 h-4 text-violet-400" />
                    <span>Identity Protected · Anonymous Admin Console</span>
                </div>
            </footer>
        </div>
    );
}