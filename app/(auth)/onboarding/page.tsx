/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { getWhatsAppUrl, openEmail } from '@/lib/platform-utils';
import {
    Building2,
    User,
    Phone,
    Hash,
    CheckCircle2,
    AlertCircle,
    Loader2,
    BellRing,
    ShieldCheck,
    ArrowRight,
    MessageCircle,
    Mail,
    HelpCircle,
} from 'lucide-react';

type LaundryCycle = 'mon_thu' | 'tue_fri' | 'wed_sat';

const ADMIN_EMAIL = 'jiitlaundry.help@gmail.com';
const ADMIN_WA = '918586992630';

const CYCLE_OPTIONS: { id: LaundryCycle; label: string; days: string; desc: string }[] = [
    {
        id: 'mon_thu',
        label: 'Monday & Thursday',
        days: 'Mon / Thu',
        desc: 'Counter open 4:00 PM - 6:30 PM on Mon & Thu',
    },
    {
        id: 'tue_fri',
        label: 'Tuesday & Friday',
        days: 'Tue / Fri',
        desc: 'Counter open 4:00 PM - 6:30 PM on Tue & Fri',
    },
    {
        id: 'wed_sat',
        label: 'Wednesday & Saturday',
        days: 'Wed / Sat',
        desc: 'Counter open 4:00 PM - 6:30 PM on Wed & Sat',
    },
];

export default function OnboardingPage() {
    const router = useRouter();
    const supabase = createClient();

    const [initialLoading, setInitialLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isConflictError, setIsConflictError] = useState(false);
    const [showSuccessToast, setShowSuccessToast] = useState(false);

    // Form State
    const [userId, setUserId] = useState('');
    const [email, setEmail] = useState('');
    const [fullName, setFullName] = useState('');
    const [whatsapp, setWhatsapp] = useState('');
    const [laundryNumber, setLaundryNumber] = useState('');
    const [cycle, setCycle] = useState<LaundryCycle>('mon_thu');

    // Verify auth session on page load
    useEffect(() => {
        async function checkUser() {
            try {
                const { data: { user }, error } = await supabase.auth.getUser();

                if (error || !user) {
                    router.replace('/login');
                    return;
                }

                // If user already completed onboarding, redirect them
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

                setUserId(user.id);
                setEmail(user.email || '');

                // Strip enrollment number (e.g. "SHREYANSH SINGH 2501030078" -> "Shreyansh Singh")
                const rawName = user.user_metadata?.full_name || user.user_metadata?.name || '';
                const cleanName = rawName.replace(/\s*\d+.*$/, '').trim();
                setFullName(cleanName || rawName);
            } catch (err: unknown) {
                console.error('Auth check error:', err);
            } finally {
                setInitialLoading(false);
            }
        }

        checkUser();
    }, [router, supabase]);

    // Check if all fields are valid
    const isFormValid =
        fullName.trim().length >= 3 &&
        whatsapp.replace(/\D/g, '').length === 10 &&
        laundryNumber.trim().length >= 1;

    // Contact Admin Helpers
    const handleWhatsAppConflict = () => {
        const text =
            `Hi Admin, I am trying to complete my onboarding on JIIT Laundry, ` +
            `but my card #${laundryNumber.trim().toUpperCase()} is showing as already registered to someone else.\n\n` +
            `• Student: ${fullName.trim()}\n` +
            `• Email: ${email}\n` +
            `• Mobile: +91${whatsapp.replace(/\D/g, '')}\n\n` +
            `Please help resolve this number conflict so I can onboard.`;
        window.open(getWhatsAppUrl(ADMIN_WA, text), '_blank');
    };

    const handleEmailConflict = () => {
        const subject = `Laundry #${laundryNumber.trim().toUpperCase()} Already Registered - ${fullName.trim()}`;
        const body =
            `Hi Admin,\n\nI am trying to complete onboarding on JIIT Laundry, but my laundry card number #${laundryNumber.trim().toUpperCase()} is already registered to another student.\n\n` +
            `Student Name: ${fullName.trim()}\n` +
            `College Email: ${email}\n` +
            `WhatsApp: +91${whatsapp.replace(/\D/g, '')}\n\n` +
            `Please check the physical card allocation and clear this conflict.\n\nThank you,\n${fullName.trim()}`;
        openEmail(ADMIN_EMAIL, subject, body);
    };

    // Submit all details in one continuous flow
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);
        setIsConflictError(false);

        // 1. Validate Name
        if (!fullName.trim() || fullName.trim().length < 3) {
            setErrorMessage('Please enter your full student name (at least 3 characters).');
            return;
        }

        // 2. Validate WhatsApp
        const cleanPhone = whatsapp.replace(/\D/g, '');
        if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
            setErrorMessage('Please enter a valid 10-digit Indian WhatsApp number (e.g. 9876543210).');
            return;
        }

        // 3. Validate Laundry Number
        const cleanNumber = laundryNumber.trim().toUpperCase();
        if (!cleanNumber) {
            setErrorMessage('Please enter your assigned hostel laundry card/token number.');
            return;
        }

        try {
            setSubmitting(true);

            // Check if laundry number is already taken by another active student
            const { data: existing } = await supabase
                .from('laundry_assignments')
                .select('id')
                .eq('laundry_number', cleanNumber)
                .eq('status', 'active')
                .maybeSingle();

            if (existing) {
                setIsConflictError(true);
                setErrorMessage(`Laundry #${cleanNumber} is already registered to another active student in the system.`);
                setSubmitting(false);
                return;
            }

            // 4. Get active authenticated user directly
            const { data: { user } } = await supabase.auth.getUser();
            const currentUserId = user?.id || userId;

            if (!currentUserId) {
                setErrorMessage('Session expired. Please log in again.');
                setSubmitting(false);
                return;
            }

            // 5. Save/Update Profile (.upsert handles retries cleanly)
            const { error: profileError } = await supabase.from('profiles').upsert({
                id: currentUserId,
                full_name: fullName.trim(),
                email: user?.email || email,
                whatsapp_number: `+91${cleanPhone}`,
                role: 'student',
            });

            if (profileError) {
                throw profileError;
            }

            // 6. Save Laundry Assignment
            const { error: assignmentError } = await supabase.from('laundry_assignments').insert({
                user_id: currentUserId,
                laundry_number: cleanNumber,
                cycle_days: cycle,
                status: 'active',
            });

            if (assignmentError) {
                throw assignmentError;
            }

            // 7. Smooth Top Toast Notification — auto-redirects in 2.5 seconds
            setShowSuccessToast(true);
            setTimeout(() => {
                router.replace('/record');
            }, 2500);

        } catch (err: unknown) {
            console.error('Submission error:', err);
            const errObj = err as Record<string, unknown>;
            const msg = (errObj?.message as string) || (err instanceof Error ? err.message : 'An error occurred during onboarding.');
            setErrorMessage(msg);
            setSubmitting(false);
        }
    };

    if (initialLoading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Verifying student account...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col justify-between p-4 sm:p-6 relative overflow-x-hidden">

            {/* Floating Top Success Toast */}
            {showSuccessToast && (
                <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[92%] sm:w-auto p-3.5 rounded-2xl border border-[#2DD4BF]/50 shadow-[0_10px_35px_rgba(45,212,191,0.3)] backdrop-blur-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300"
                    style={{ background: 'linear-gradient(135deg, rgba(45,212,191,0.15) 0%, rgba(7,11,14,0.95) 100%)' }}>
                    <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5 text-[#2DD4BF]" />
                    </div>
                    <div>
                        <p className="font-bold text-xs text-white flex items-center gap-1.5">
                            <span>Congratulations!</span>
                            <span className="text-sm">🎉</span>
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                            Profile created successfully. Welcome to JIIT Laundry!
                        </p>
                    </div>
                </div>
            )}

            {/* Background Ambient Glows */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[500px] h-[450px] bg-gradient-to-tr from-[#2DD4BF]/15 via-[#0D9488]/10 to-transparent rounded-full blur-[90px] pointer-events-none z-0" />
            <div className="absolute bottom-1/4 right-0 w-72 h-72 bg-[#0D9488]/10 rounded-full blur-[90px] pointer-events-none z-0" />

            {/* Top Header */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-4">
                <div className="flex items-center gap-3">
                    <div className="relative w-10 h-10 rounded-2xl overflow-hidden flex items-center justify-center p-0.5 border border-white/20 shadow-md shadow-[#2DD4BF]/15 bg-white/[0.06] backdrop-blur-md">
                        <Image src="/logo.png" alt="JIIT Laundry Logo" fill className="object-cover rounded-[14px]" priority />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-base tracking-wide text-white drop-shadow-sm">
                            JIIT Laundry
                        </h1>
                        <p className="text-[10px] text-[#2DD4BF] font-mono tracking-wider font-semibold">STUDENT ONBOARDING</p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full border border-white/10 bg-white/[0.04] text-[#2DD4BF] shadow-sm backdrop-blur-md">
                    <Building2 className="w-3.5 h-3.5 text-[#2DD4BF]" />
                    <span>Hostel {new Date().getFullYear()}</span>
                </div>
            </header>

            {/* Main Continuous Form */}
            <main className="relative z-20 max-w-md w-full mx-auto pb-6 space-y-4">

                {/* Intro Banner */}
                <div className="space-y-1">
                    <h2 className="text-xl font-bold text-white tracking-tight">
                        Link Your Laundry Card
                    </h2>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                        Fill in your hostel laundry details once to enable smart drop-off tracking and lost clothing alerts.
                    </p>
                </div>

                {/* Error Banner with Conflict Resolver */}
                {errorMessage && (
                    <div className="p-4 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs backdrop-blur-xl shadow-lg animate-in fade-in slide-in-from-top-2 space-y-3">
                        <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                            <div className="space-y-1 flex-1">
                                <p className="font-bold text-rose-300">Registration Blocked</p>
                                <p className="text-xs text-rose-200/90 leading-relaxed">{errorMessage}</p>
                            </div>
                        </div>

                        {/* If duplicate number conflict, show instant contact actions */}
                        {isConflictError && (
                            <div className="pt-2 border-t border-rose-500/25 space-y-2">
                                <p className="text-[11px] text-white/80 font-medium">
                                    Is this your genuine card number? Contact admin to resolve the clash:
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={handleWhatsAppConflict}
                                        className="py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm"
                                    >
                                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                        <span>WhatsApp Admin</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleEmailConflict}
                                        className="py-2 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white/90 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm"
                                    >
                                        <Mail className="w-3.5 h-3.5 text-cyan-300" />
                                        <span>Email Warden</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">

                    {/* SECTION 1: Personal Details */}
                    <div className="rounded-3xl p-5 sm:p-6 space-y-3.5 border border-white/15 shadow-xl relative overflow-hidden bg-white/[0.04] backdrop-blur-xl">
                        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                        <div className="flex items-center gap-2 pb-1 border-b border-white/10">
                            <User className="w-4 h-4 text-[#2DD4BF]" />
                            <h3 className="text-xs font-bold text-white uppercase tracking-wider">1. Student Profile</h3>
                        </div>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">Full Name</label>
                                <input
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="e.g. Ishika Pathak"
                                    className="w-full px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white text-sm focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition placeholder:text-white/30"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">College Email</label>
                                <div className="w-full px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-white/70 text-[13px] flex items-center justify-between font-mono">
                                    <span className="truncate">{email}</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-[#2DD4BF] border border-teal-500/30 shrink-0 ml-2">
                                        Verified
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* SECTION 2: WhatsApp Contact */}
                    <div className="rounded-3xl p-5 sm:p-6 space-y-3.5 border border-white/15 shadow-xl relative overflow-hidden bg-white/[0.04] backdrop-blur-xl">
                        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                        <div className="flex items-center gap-2 pb-1 border-b border-white/10">
                            <Phone className="w-4 h-4 text-[#2DD4BF]" />
                            <h3 className="text-xs font-bold text-white uppercase tracking-wider">2. WhatsApp Contact</h3>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">Mobile Number</label>
                            <div className="flex items-center rounded-xl bg-white/[0.06] border border-white/15 focus-within:border-[#2DD4BF] focus-within:ring-1 focus-within:ring-[#2DD4BF] transition overflow-hidden">
                                <span className="px-3.5 py-3 text-sm text-[#2DD4BF] font-mono border-r border-white/10 bg-white/[0.02]">+91</span>
                                <input
                                    type="tel"
                                    maxLength={10}
                                    value={whatsapp}
                                    onChange={(e) => setWhatsapp(e.target.value.replace(/\D/g, ''))}
                                    placeholder="9876543210"
                                    className="w-full px-4 py-3 bg-transparent text-white text-sm focus:outline-none placeholder:text-white/30 font-mono tracking-wider"
                                />
                            </div>
                            <p className="text-[11px] text-[#94A3B8]/80 mt-1.5 leading-relaxed">
                                Used to notify you if another student finds your tagged cloth. Your number is never shown publicly.
                            </p>
                        </div>
                    </div>

                    {/* SECTION 3: Laundry Number & Cycle */}
                    <div className="rounded-3xl p-5 sm:p-6 space-y-4 border border-white/15 shadow-xl relative overflow-hidden bg-white/[0.04] backdrop-blur-xl">
                        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                        <div className="flex items-center gap-2 pb-1 border-b border-white/10">
                            <Hash className="w-4 h-4 text-[#2DD4BF]" />
                            <h3 className="text-xs font-bold text-white uppercase tracking-wider">3. Laundry Card & Cycle</h3>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-[#94A3B8] mb-1.5">Physical Laundry Card Number</label>
                            <input
                                type="text"
                                value={laundryNumber}
                                onChange={(e) => setLaundryNumber(e.target.value.toUpperCase())}
                                placeholder="e.g. 2450"
                                className="w-full px-4 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white text-sm font-mono tracking-widest focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition placeholder:text-white/30 placeholder:tracking-normal uppercase"
                            />
                            <p className="text-[11px] text-[#94A3B8]/70 mt-1">
                                The printed number on your physical hostel laundry card.
                            </p>
                        </div>

                        <div className="space-y-2 pt-1">
                            <label className="block text-xs font-semibold text-[#94A3B8]">Assigned Drop-off Cycle</label>
                            <div className="space-y-2">
                                {CYCLE_OPTIONS.map((c) => {
                                    const isSelected = cycle === c.id;
                                    return (
                                        <div
                                            key={c.id}
                                            onClick={() => setCycle(c.id)}
                                            className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${isSelected
                                                ? 'bg-teal-950/40 border-[#2DD4BF] shadow-[0_0_16px_rgba(45,212,191,0.2)]'
                                                : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                                                }`}
                                        >
                                            <div>
                                                <span className={`text-sm font-bold ${isSelected ? 'text-[#2DD4BF]' : 'text-white'}`}>
                                                    {c.label}
                                                </span>
                                                <p className="text-[11px] text-[#94A3B8] mt-0.5">{c.desc}</p>
                                            </div>
                                            <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ml-3 ${isSelected ? 'border-[#2DD4BF] bg-[#2DD4BF]' : 'border-white/30'}`}>
                                                {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[#070B0E]" />}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Reminder Notice Capsule */}
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-center gap-2.5 shadow-sm">
                        <BellRing className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="leading-relaxed text-amber-200/90">
                            You will automatically receive reminders at <strong className="text-amber-300">2:00 PM</strong> on your cycle days.
                        </span>
                    </div>

                    {/* Submit Button */}
                    <div className="pt-2">
                        <button
                            type="submit"
                            disabled={!isFormValid || submitting}
                            className={`w-full py-4 px-6 rounded-2xl font-bold text-sm transition-all duration-300 flex items-center justify-center gap-2.5 relative overflow-hidden group ${!isFormValid || submitting
                                ? 'bg-white/[0.03] text-white/25 border border-white/10 cursor-not-allowed shadow-none'
                                : 'bg-gradient-to-b from-[#162E35] to-[#0D1C22] text-white border border-[#2DD4BF]/50 shadow-[0_4px_25px_-2px_rgba(45,212,191,0.28)] hover:shadow-[0_4px_30px_0px_rgba(45,212,191,0.4)] hover:border-[#2DD4BF]/75 active:scale-[0.98] cursor-pointer'
                                }`}
                        >
                            {isFormValid && !submitting && (
                                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#2DD4BF]/50 to-transparent pointer-events-none" />
                            )}
                            {submitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin text-[#2DD4BF]" />
                                    <span className="text-[#2DD4BF] tracking-wide font-medium">Setting up your profile...</span>
                                </>
                            ) : (
                                <>
                                    <span className="tracking-wide text-white drop-shadow-sm font-semibold">Enter Laundry Hub →</span>
                                    <ArrowRight className="w-4 h-4 text-[#2DD4BF] group-hover:translate-x-0.5 transition-transform" />
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </main>

            {/* Footer with Contact Support Pill */}
            <footer className="relative z-20 max-w-md w-full mx-auto text-center pt-2 pb-2 space-y-2 text-[11px] text-[#94A3B8]/80">
                <div className="flex items-center justify-center gap-3">
                    <button
                        type="button"
                        onClick={handleWhatsAppConflict}
                        className="inline-flex items-center gap-1.5 text-xs text-[#2DD4BF] hover:text-white transition cursor-pointer"
                    >
                        <HelpCircle className="w-3.5 h-3.5 text-[#2DD4BF]" />
                        <span>Having trouble onboarding? Contact Admin</span>
                    </button>
                </div>
                <div className="flex items-center justify-center gap-1.5 text-xs text-white/40">
                    <ShieldCheck className="w-4 h-4 text-[#2DD4BF]/70" />
                    <span>Built for JIIT Hostellers</span>
                </div>
            </footer>
        </div>
    );
}