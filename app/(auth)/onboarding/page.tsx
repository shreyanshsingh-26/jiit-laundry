/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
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
    ShieldAlert,
    Camera,
    X,
    UploadCloud,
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

const CYCLE_LABELS: Record<LaundryCycle, string> = {
    mon_thu: 'Mon & Thu',
    tue_fri: 'Tue & Fri',
    wed_sat: 'Wed & Sat',
};

async function compressImage(file: File, maxDim = 1200, quality = 0.8): Promise<Blob | File> {
    if (file.size < 500 * 1024) return file;

    return new Promise((resolve) => {
        let objectUrl = '';
        try {
            objectUrl = URL.createObjectURL(file);
        } catch {
            return resolve(file);
        }

        const img = new window.Image();
        img.src = objectUrl;

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            try {
                let width = img.width;
                let height = img.height;
                if (width > height) {
                    if (width > maxDim) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return resolve(file);
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob((blob) => (blob ? resolve(blob) : resolve(file)), 'image/jpeg', quality);
            } catch {
                resolve(file);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
        };
    });
}

export default function OnboardingPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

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

    // Modals
    const [showDisputeModal, setShowDisputeModal] = useState(false);
    const [showContactModal, setShowContactModal] = useState(false);

    // Dispute Form State
    const [disputeCardPhoto, setDisputeCardPhoto] = useState<File | null>(null);
    const [disputePhotoPreview, setDisputePhotoPreview] = useState<string | null>(null);
    const [disputeNote, setDisputeNote] = useState('');
    const [submittingDispute, setSubmittingDispute] = useState(false);
    const [disputeSubmitted, setDisputeSubmitted] = useState(false);
    const disputeFileInputRef = useRef<HTMLInputElement>(null);

    // Verify auth session on page load
    useEffect(() => {
        let isMounted = true;

        async function checkUser() {
            try {
                const { data: { user }, error } = await supabase.auth.getUser();

                if (error || !user) {
                    router.replace('/login');
                    return;
                }

                const { data: profile } = await supabase
                    .from('profiles')
                    .select('id, role')
                    .eq('id', user.id)
                    .maybeSingle();

                if (!isMounted) return;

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

                const rawName = user.user_metadata?.full_name || user.user_metadata?.name || '';
                const cleanName = rawName.replace(/\s*\d+.*$/, '').trim();
                setFullName(cleanName || rawName);
            } catch (err: unknown) {
                console.error('Auth check error:', err);
            } finally {
                if (isMounted) setInitialLoading(false);
            }
        }

        void checkUser();

        return () => {
            isMounted = false;
        };
    }, [router, supabase]);

    // 🔒 Strict Form Validation: Name >= 3, WhatsApp = 10 digits, Laundry = Exactly 4 digits
    const isLaundryNumberValid = /^\d{4}$/.test(laundryNumber);
    const isFormValid =
        fullName.trim().length >= 3 &&
        whatsapp.replace(/\D/g, '').length === 10 &&
        isLaundryNumberValid;

    // Contact Admin Helpers
    const handleWhatsAppConflict = () => {
        const text =
            `Hi Admin, I am trying to complete my onboarding on JIIT Laundry, ` +
            `but my card #${laundryNumber.trim()} is showing as already registered to someone else.\n\n` +
            `• Student: ${fullName.trim()}\n` +
            `• Email: ${email}\n` +
            `• Mobile: +91${whatsapp.replace(/\D/g, '')}\n\n` +
            `Please help resolve this number conflict so I can onboard.`;
        window.open(getWhatsAppUrl(ADMIN_WA, text), '_blank');
    };

    const handleGeneralWhatsAppSupport = () => {
        const text =
            `Hi Admin, I need help with my JIIT Laundry onboarding.\n\n` +
            `• Student: ${fullName.trim() || 'Student'}\n` +
            `• Email: ${email}\n` +
            `• Mobile: +91${whatsapp.replace(/\D/g, '') || 'N/A'}\n\n` +
            `Please assist me.`;
        window.open(getWhatsAppUrl(ADMIN_WA, text), '_blank');
    };

    const handleEmailConflict = () => {
        const subject = `Laundry #${laundryNumber.trim()} Already Registered - ${fullName.trim()}`;
        const body =
            `Hi Admin,\n\nI am trying to complete onboarding on JIIT Laundry, but my laundry card number #${laundryNumber.trim()} is already registered to another student.\n\n` +
            `Student Name: ${fullName.trim()}\n` +
            `College Email: ${email}\n` +
            `WhatsApp: +91${whatsapp.replace(/\D/g, '')}\n\n` +
            `Please check the physical card allocation and clear this conflict.\n\nThank you,\n${fullName.trim()}`;
        openEmail(ADMIN_EMAIL, subject, body);
    };

    const handleGeneralEmailSupport = () => {
        const subject = `Need Help with JIIT Laundry Onboarding - ${fullName.trim() || 'Student'}`;
        const body =
            `Hi Admin,\n\nI am facing an issue while setting up my JIIT Laundry account.\n\n` +
            `Student Name: ${fullName.trim() || 'Student'}\n` +
            `Email: ${email}\n` +
            `WhatsApp: +91${whatsapp.replace(/\D/g, '') || 'N/A'}\n\n` +
            `Please help me complete onboarding.\n\nThank you!`;
        openEmail(ADMIN_EMAIL, subject, body);
    };

    const handleDisputePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setDisputeCardPhoto(file);
        setDisputePhotoPreview(URL.createObjectURL(file));
        e.target.value = '';
    };

    const handleSubmitDispute = async () => {
        if (!userId) return;
        try {
            setSubmittingDispute(true);

            let uploadedUrl: string | null = null;
            if (disputeCardPhoto) {
                const compressed = await compressImage(disputeCardPhoto, 1200, 0.85);
                const fileName = `${userId}/${Date.now()}_dispute_card_${Math.random().toString(36).substring(7)}.jpg`;
                const { error: uploadError } = await supabase.storage
                    .from('report-images')
                    .upload(fileName, compressed, { contentType: 'image/jpeg' });
                if (!uploadError) {
                    const { data } = supabase.storage.from('report-images').getPublicUrl(fileName);
                    if (data?.publicUrl) uploadedUrl = data.publicUrl;
                }
            }

            const cleanNumber = laundryNumber.trim();
            const cleanPhone = whatsapp.replace(/\D/g, '');

            const { error: repError } = await supabase.from('reports').insert({
                user_id: userId,
                student_name: fullName.trim() || 'Student',
                laundry_number: cleanNumber,
                category: 'card_clash',
                title: `Ownership Dispute for Card #${cleanNumber}`,
                description: disputeNote.trim()
                    ? `${disputeNote.trim()}\n\n[Claimed Card: #${cleanNumber} | Phone: +91${cleanPhone}]`
                    : `Student claims physical ownership of card #${cleanNumber}.\n\n[Claimed Card: #${cleanNumber} | Phone: +91${cleanPhone}]`,
                incident_date: new Date().toISOString().split('T')[0],
                image_url: uploadedUrl,
                status: 'open',
            });

            if (repError) throw repError;

            await supabase.from('profiles').upsert({
                id: userId,
                full_name: fullName.trim(),
                email: email,
                whatsapp_number: `+91${cleanPhone}`,
                role: 'student',
            });

            // 📝 Log Dispute to activity_logs for Admin Pulse
            try {
                await supabase.from('activity_logs').insert({
                    user_id: userId,
                    actor_name: fullName.trim() || 'Student',
                    event_type: 'card_clash_reported',
                    description: `Raised Card Clash dispute for Card #${cleanNumber}`,
                    meta: {
                        laundry_number: cleanNumber,
                        phone: cleanPhone,
                        has_card_proof: Boolean(uploadedUrl),
                        incident_date: new Date().toISOString().split('T')[0],
                    },
                });
            } catch (logErr) {
                console.warn('Could not write dispute activity log:', logErr);
            }

            setDisputeSubmitted(true);
        } catch (err) {
            console.error('Failed to submit dispute:', err);
            alert('Failed to submit dispute. You can also reach out via WhatsApp.');
        } finally {
            setSubmittingDispute(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);
        setIsConflictError(false);

        if (!fullName.trim() || fullName.trim().length < 3) {
            setErrorMessage('Please enter your full student name (at least 3 characters).');
            return;
        }

        const cleanPhone = whatsapp.replace(/\D/g, '');
        if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
            setErrorMessage('Please enter a valid 10-digit Indian WhatsApp number (e.g. 9876543210).');
            return;
        }

        const cleanNumber = laundryNumber.trim();
        if (!/^\d{4}$/.test(cleanNumber)) {
            setErrorMessage('Hostel laundry card number must be exactly 4 digits (e.g. 0421 or 2450).');
            return;
        }

        try {
            setSubmitting(true);

            // Check if laundry number is already taken
            const { data: existing } = await supabase
                .from('laundry_assignments')
                .select('id')
                .eq('laundry_number', cleanNumber)
                .eq('status', 'active')
                .maybeSingle();

            if (existing) {
                setIsConflictError(true);
                setErrorMessage(`Card #${cleanNumber} is already registered to another student.`);
                setSubmitting(false);
                return;
            }

            const { data: { user } } = await supabase.auth.getUser();
            const currentUserId = user?.id || userId;

            if (!currentUserId) {
                setErrorMessage('Session expired. Please log in again.');
                setSubmitting(false);
                return;
            }

            const { error: profileError } = await supabase.from('profiles').upsert({
                id: currentUserId,
                full_name: fullName.trim(),
                email: user?.email || email,
                whatsapp_number: `+91${cleanPhone}`,
                role: 'student',
            });

            if (profileError) throw profileError;

            const { error: assignmentError } = await supabase.from('laundry_assignments').insert({
                user_id: currentUserId,
                laundry_number: cleanNumber,
                cycle_days: cycle,
                status: 'active',
            });

            if (assignmentError) throw assignmentError;

            // 📝 Log successful onboarding to activity_logs for Admin Pulse
            try {
                const cycleLabel = CYCLE_LABELS[cycle] || cycle;
                await supabase.from('activity_logs').insert({
                    user_id: currentUserId,
                    actor_name: fullName.trim(),
                    event_type: 'student_onboarded',
                    description: `Completed onboarding: Laundry #${cleanNumber} (${cycleLabel})`,
                    meta: {
                        laundry_number: cleanNumber,
                        cycle,
                        phone: cleanPhone,
                        email: user?.email || email,
                    },
                });
            } catch (logErr) {
                console.warn('Could not write onboarding activity log:', logErr);
            }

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

            {/* Ambient Background Glows */}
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

                <div className="space-y-1">
                    <h2 className="text-xl font-bold text-white tracking-tight">
                        Link Your Laundry Card
                    </h2>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                        Fill in your hostel laundry details once to enable smart drop-off tracking and lost clothing alerts.
                    </p>
                </div>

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
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-xs font-semibold text-[#94A3B8]">
                                    Physical Laundry Card Number
                                </label>
                                {/* 🔢 Live 4-Digit Validation Indicator */}
                                {laundryNumber.length === 0 ? (
                                    <span className="text-[10px] font-mono font-bold text-slate-400">
                                        4 digits required
                                    </span>
                                ) : isLaundryNumberValid ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                                        <CheckCircle2 className="w-3 h-3" />
                                        <span>4 Digits</span>
                                    </span>
                                ) : (
                                    <span className="text-[10px] font-mono font-bold text-amber-400 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30">
                                        {laundryNumber.length}/4 digits
                                    </span>
                                )}
                            </div>

                            <div className="relative">
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="\d{4}"
                                    maxLength={4}
                                    value={laundryNumber}
                                    onChange={(e) => {
                                        // 🔒 Strictly allow only digits and max 4 characters
                                        const cleanVal = e.target.value.replace(/\D/g, '').slice(0, 4);
                                        setLaundryNumber(cleanVal);
                                    }}
                                    placeholder="e.g. 0421 or 2450"
                                    className={`w-full px-4 py-3 rounded-xl bg-white/[0.06] border text-white text-base font-mono tracking-widest focus:outline-none transition placeholder:text-white/30 placeholder:tracking-normal ${
                                        isLaundryNumberValid
                                            ? 'border-emerald-500/50 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400'
                                            : laundryNumber.length > 0
                                                ? 'border-amber-500/50 focus:border-amber-400 focus:ring-1 focus:ring-amber-400'
                                                : 'border-white/15 focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF]'
                                    }`}
                                />
                                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-white/30 pointer-events-none">
                                    #ID
                                </span>
                            </div>
                            <p className="text-[11px] text-[#94A3B8]/70 mt-1">
                                The 4-digit number printed on your physical hostel laundry card (e.g. <span className="text-white font-mono">0421</span>, <span className="text-white font-mono">2450</span>).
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

                    {/* Reminder Notice */}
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

            {/* ====== FULL SCREEN BLURRED MODAL: CONFLICT OR GENERAL ERROR POPUP ====== */}
            {errorMessage && !showDisputeModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-rose-500/30 p-6 space-y-4 shadow-[0_0_50px_rgba(244,63,94,0.25)] text-center animate-in zoom-in-95 duration-200 relative">

                        {/* Close Icon */}
                        <button
                            type="button"
                            onClick={() => setErrorMessage(null)}
                            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>

                        {/* Big Error Icon */}
                        <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400 shadow-lg shadow-rose-500/15">
                            {isConflictError ? (
                                <ShieldAlert className="w-7 h-7 text-rose-400" />
                            ) : (
                                <AlertCircle className="w-7 h-7 text-rose-400" />
                            )}
                        </div>

                        {/* Title & Message */}
                        <div className="space-y-1.5">
                            <h3 className="text-base font-extrabold text-white">
                                {isConflictError
                                    ? 'Laundry Number Already Taken'
                                    : 'Registration Blocked'}
                            </h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                {isConflictError
                                    ? 'This laundry number is already registered to another account. If this laundry number belongs to you, raise an ownership dispute or contact the admin for verification.'
                                    : errorMessage}
                            </p>
                        </div>

                        {/* Action Buttons */}
                        {isConflictError ? (
                            <div className="space-y-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setErrorMessage(null);
                                        setShowDisputeModal(true);
                                        setDisputeSubmitted(false);
                                    }}
                                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-rose-500/25 active:scale-98 transition cursor-pointer"
                                >
                                    <ShieldAlert className="w-4 h-4 text-slate-950" />
                                    <span>Raise Ownership Dispute (Upload Card)</span>
                                </button>

                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <button
                                        type="button"
                                        onClick={handleWhatsAppConflict}
                                        className="py-2 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-300 text-[10px] font-semibold flex items-center justify-center gap-1 transition active:scale-95 cursor-pointer"
                                    >
                                        <MessageCircle className="w-3 h-3 text-emerald-400 shrink-0" />
                                        <span>WhatsApp Admin</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleEmailConflict}
                                        className="py-2 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white/90 text-[10px] font-semibold flex items-center justify-center gap-1 transition active:scale-95 cursor-pointer"
                                    >
                                        <Mail className="w-3 h-3 text-cyan-300 shrink-0" />
                                        <span>Email Admin</span>
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setErrorMessage(null)}
                                className="w-full py-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white text-xs font-bold transition active:scale-98 cursor-pointer mt-2"
                            >
                                Okay, Let Me Fix It
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* ====== FULL SCREEN BLURRED MODAL: DISPUTE PHOTO UPLOAD ====== */}
            {showDisputeModal && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-white/20 p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
                        {/* Header */}
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                                    <ShieldAlert className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-white">Raise Ownership Dispute</h3>
                                    <p className="text-[11px] text-[#94A3B8] font-mono">
                                        CARD #{laundryNumber.trim()}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowDisputeModal(false)}
                                className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {disputeSubmitted ? (
                            <div className="py-6 text-center space-y-3">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <h4 className="text-sm font-bold text-white">Dispute Dispatched!</h4>
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                    Your claim for Card #{laundryNumber.trim()} has been submitted to the Admin Clash Resolver. The admin will verify your card photo and reach out to you via WhatsApp at +91 {whatsapp}.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setShowDisputeModal(false)}
                                    className="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-white text-xs font-bold transition cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                    Another student might have entered your card number by mistake. Upload a clear photo of your physical card to prove ownership.
                                </p>

                                {/* Student Meta Card */}
                                <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/10 space-y-1 text-xs">
                                    <p className="text-[#94A3B8]">
                                        Claimant: <strong className="text-white">{fullName}</strong>
                                    </p>
                                    <p className="text-[#94A3B8]">
                                        WhatsApp: <strong className="text-white">+91 {whatsapp}</strong>
                                    </p>
                                </div>

                                {/* Photo Upload Box */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-white flex items-center gap-1.5">
                                        <Camera className="w-3.5 h-3.5 text-amber-400" />
                                        <span>Physical Card Photo Proof</span>
                                        <span className="text-amber-400">*</span>
                                    </label>

                                    <input
                                        type="file"
                                        ref={disputeFileInputRef}
                                        accept="image/*"
                                        onChange={handleDisputePhotoSelect}
                                        className="hidden"
                                    />

                                    {disputePhotoPreview ? (
                                        <div className="relative h-36 rounded-2xl overflow-hidden border border-white/20 bg-black/40 group">
                                            <img
                                                src={disputePhotoPreview}
                                                alt="Disputed card preview"
                                                className="w-full h-full object-cover"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setDisputeCardPhoto(null);
                                                    setDisputePhotoPreview(null);
                                                }}
                                                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-500 transition cursor-pointer"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => disputeFileInputRef.current?.click()}
                                            className="w-full h-32 rounded-2xl border border-dashed border-white/20 hover:border-amber-400/50 bg-white/[0.02] flex flex-col items-center justify-center gap-2 text-white/60 hover:text-white transition cursor-pointer"
                                        >
                                            <UploadCloud className="w-6 h-6 text-amber-400" />
                                            <span className="text-xs font-semibold">+ Tap to Snap or Upload Card Photo</span>
                                            <span className="text-[10px] text-[#94A3B8]">Show printed number clearly</span>
                                        </button>
                                    )}
                                </div>

                                {/* Additional Note */}
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-white">
                                        Note to Admin <span className="text-[10px] font-normal text-[#94A3B8]">(Optional)</span>
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={disputeNote}
                                        onChange={(e) => setDisputeNote(e.target.value)}
                                        placeholder="e.g. This is my laundry card issued by college"
                                        className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-amber-400 transition resize-none leading-relaxed"
                                    />
                                </div>

                                {/* Submit Dispute Button */}
                                <button
                                    type="button"
                                    onClick={handleSubmitDispute}
                                    disabled={!disputeCardPhoto || submittingDispute}
                                    className={`w-full py-3.5 rounded-2xl font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition ${!disputeCardPhoto || submittingDispute
                                        ? 'bg-white/[0.04] border border-white/10 text-white/30 cursor-not-allowed'
                                        : 'bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-slate-950 font-black shadow-lg shadow-rose-500/20 active:scale-98 cursor-pointer'
                                        }`}
                                >
                                    {submittingDispute ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>Submitting Dispute...</span>
                                        </>
                                    ) : (
                                        <>
                                            <ShieldAlert className="w-4 h-4" />
                                            <span>Submit Ownership Dispute</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ====== FULL SCREEN BLURRED MODAL: CONTACT ADMIN HELP MODAL ====== */}
            {showContactModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-white/20 p-6 space-y-4 shadow-2xl text-center animate-in zoom-in-95 duration-200 relative">
                        <button
                            type="button"
                            onClick={() => setShowContactModal(false)}
                            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>

                        <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center mx-auto text-[#2DD4BF]">
                            <HelpCircle className="w-6 h-6" />
                        </div>

                        <div className="space-y-1">
                            <h3 className="text-base font-bold text-white">Need Help Onboarding?</h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                Reach out directly to the JIIT Laundry app administrator for assistance with your account.
                            </p>
                        </div>

                        <div className="space-y-2 pt-2">
                            <button
                                type="button"
                                onClick={handleGeneralWhatsAppSupport}
                                className="w-full py-3 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer shadow-sm"
                            >
                                <MessageCircle className="w-4 h-4 text-emerald-400" />
                                <span>Chat on WhatsApp (+91 8586992630)</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleGeneralEmailSupport}
                                className="w-full py-3 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
                            >
                                <Mail className="w-4 h-4 text-cyan-300" />
                                <span>Send Support Email</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Footer with Contact Support Pill */}
            <footer className="relative z-20 max-w-md w-full mx-auto text-center pt-2 pb-2 space-y-2 text-[11px] text-[#94A3B8]/80">
                <div className="flex items-center justify-center gap-3">
                    <button
                        type="button"
                        onClick={() => setShowContactModal(true)}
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