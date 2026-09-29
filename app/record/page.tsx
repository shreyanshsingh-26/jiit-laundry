'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Bell,
    User,
    PlusCircle,
    FileText,
    Clock,
    CalendarDays,
    ShieldCheck,
    ChevronLeft,
    ChevronRight,
    ThumbsUp,
    Camera,
    Image as ImageIcon,
    Download,
    Share2,
    ZoomIn,
    Loader2,
    Hash,
    MessageSquare,
    Search,
    ExternalLink,
    X,
    CreditCard,
    Zap,
    Trash2,
    Wifi,
    AlertTriangle
} from 'lucide-react';

type LaundryCycle = 'mon_thu' | 'tue_fri' | 'wed_sat';

interface Announcement {
    id: string;
    created_by: string;
    author_name: string;
    title: string;
    message: string | null;
    is_urgent: boolean;
    upvotes_count: number;
    upvoters?: string[];
    created_at: string;
    expires_at: string;
}

interface LaundrySlip {
    id: string;
    user_id: string;
    laundry_date: string;
    slip_label: string;
    item_notes: string | null;
    file_path: string | null;
    file_url: string;
    expires_at: string;
    created_at: string;
}

interface UserProfile {
    id: string;
    full_name: string;
    email: string;
    whatsapp_number: string;
    role: string;
}

interface LaundryAssignment {
    id?: string;
    laundry_number: string;
    cycle_days?: LaundryCycle;
    cycle?: LaundryCycle;
    status: string;
    card_image_url?: string | null;
}

async function compressImage(file: File, maxDim = 1280, quality = 0.8): Promise<Blob> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = document.createElement('img');
            img.src = event.target?.result as string;
            img.onload = () => {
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
            };
            img.onerror = () => reject(new Error('Failed to compress image'));
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
    });
}

export default function RecordPage() {
    const router = useRouter();
    const supabase = createClient();

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [assignment, setAssignment] = useState<LaundryAssignment | null>(null);
    const [slips, setSlips] = useState<LaundrySlip[]>([]);
    const [announcements, setAnnouncements] = useState<Announcement[]>([]);

    const [now, setNow] = useState(new Date());
    const [activeSlide, setActiveSlide] = useState(0);
    const carouselRef = useRef<HTMLDivElement>(null);

    // Modals & Viewers
    const [zoomImage, setZoomImage] = useState<string | null>(null);
    const [zoomScale, setZoomScale] = useState(1);
    const [showPdfPreview, setShowPdfPreview] = useState(false);
    const [showSameDayModal, setShowSameDayModal] = useState(false);
    const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);

    // Delete Slip Confirmation Modal State
    const [slipToDelete, setSlipToDelete] = useState<LaundrySlip | null>(null);
    const [deletingSlip, setDeletingSlip] = useState(false);

    // Upload Loaders
    const [uploadingSlip, setUploadingSlip] = useState(false);
    const [uploadingCard, setUploadingCard] = useState(false);

    // File Input Refs
    const slipInputRef = useRef<HTMLInputElement>(null);
    const cardInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        async function loadData() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.replace('/login');
                    return;
                }
                setUserId(user.id);

                const { data: profData } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', user.id)
                    .maybeSingle();

                if (!profData) {
                    router.replace('/onboarding');
                    return;
                }
                setProfile(profData);

                // Fetch Laundry Assignment (supports cycle_days column)
                const { data: assignData } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('user_id', user.id)
                    .eq('status', 'active')
                    .maybeSingle();

                if (assignData) {
                    setAssignment(assignData);
                }

                // Fetch Slips
                const { data: slipsData } = await supabase
                    .from('laundry_slips')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('laundry_date', { ascending: false })
                    .order('created_at', { ascending: false });

                if (slipsData) setSlips(slipsData);

                // Fetch Announcements
                const todayIso = new Date().toISOString();
                const { data: annData } = await supabase
                    .from('announcements')
                    .select('*')
                    .gt('expires_at', todayIso)
                    .order('created_at', { ascending: false });

                if (annData) setAnnouncements(annData);
            } catch (err) {
                console.error('Error loading record data:', err);
            } finally {
                setLoading(false);
            }
        }

        loadData();
        const timer = setInterval(() => setNow(new Date()), 10000);
        return () => clearInterval(timer);
    }, [router, supabase]);

    const cycleDaysMap: Record<LaundryCycle, { days: number[]; label: string; name: string }> = {
        mon_thu: { days: [1, 4], label: 'Mon / Thu', name: 'Monday & Thursday' },
        tue_fri: { days: [2, 5], label: 'Tue / Fri', name: 'Tuesday & Friday' },
        wed_sat: { days: [3, 6], label: 'Wed / Sat', name: 'Wednesday & Saturday' },
    };

    const currentCycle: LaundryCycle = (assignment?.cycle_days || assignment?.cycle || 'mon_thu') as LaundryCycle;
    const cycleInfo = cycleDaysMap[currentCycle] || cycleDaysMap.mon_thu;
    const todayDay = now.getDay();
    const isTodayCycleDay = cycleInfo.days.includes(todayDay);

    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const openMinutes = 16 * 60; // 4:00 PM
    const closeMinutes = 18 * 60 + 30; // 6:30 PM

    const isCounterOpen = isTodayCycleDay && currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
    const isBeforeOpen = isTodayCycleDay && currentMinutes < openMinutes;
    const isAfterClose = isTodayCycleDay && currentMinutes > closeMinutes;

    const nextCycleDayName = useMemo(() => {
        const days = cycleInfo.days;
        for (let i = 1; i <= 7; i++) {
            const target = (todayDay + i) % 7;
            if (days.includes(target)) {
                const nextDate = new Date(now);
                nextDate.setDate(now.getDate() + i);
                return nextDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            }
        }
        return 'Upcoming cycle';
    }, [cycleInfo.days, todayDay, now]);

    const closingCountdown = useMemo(() => {
        if (!isCounterOpen) return '';
        const diff = closeMinutes - currentMinutes;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m left`;
    }, [isCounterOpen, closeMinutes, currentMinutes]);

    const openingCountdown = useMemo(() => {
        if (!isBeforeOpen) return '';
        const diff = openMinutes - currentMinutes;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        return hrs > 0 ? `Opens in ${hrs}h ${mins}m` : `Opens in ${mins}m`;
    }, [isBeforeOpen, openMinutes, currentMinutes]);

    const counterProgress = useMemo(() => {
        if (!isCounterOpen) return 0;
        const total = closeMinutes - openMinutes;
        const elapsed = currentMinutes - openMinutes;
        return Math.min(100, Math.max(0, (elapsed / total) * 100));
    }, [isCounterOpen, currentMinutes, openMinutes, closeMinutes]);

    const handleScrollCarousel = (direction: 'left' | 'right') => {
        if (!carouselRef.current) return;
        const container = carouselRef.current;
        const cardWidth = container.clientWidth * 0.88;
        const newIndex = direction === 'left' ? Math.max(0, activeSlide - 1) : Math.min(announcements.length - 1, activeSlide + 1);
        setActiveSlide(newIndex);
        container.scrollTo({ left: newIndex * cardWidth, behavior: 'smooth' });
    };

    const handleUpvote = async (ann: Announcement) => {
        if (!userId) return;
        const alreadyUpvoted = ann.upvoters?.includes(userId);
        const newUpvoters = alreadyUpvoted
            ? (ann.upvoters || []).filter((id) => id !== userId)
            : [...(ann.upvoters || []), userId];
        const newCount = alreadyUpvoted ? Math.max(1, ann.upvotes_count - 1) : ann.upvotes_count + 1;

        setAnnouncements((prev) =>
            prev.map((item) => (item.id === ann.id ? { ...item, upvotes_count: newCount, upvoters: newUpvoters } : item))
        );

        try {
            await supabase
                .from('announcements')
                .update({ upvotes_count: newCount, upvoters: newUpvoters })
                .eq('id', ann.id);
        } catch (err) {
            console.error('Error updating upvote:', err);
        }
    };

    // Upload Physical Laundry Card Photo
    const handleCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !userId) return;

        try {
            setUploadingCard(true);
            const compressedBlob = await compressImage(file, 1280, 0.85);
            const fileName = `${userId}/physical_card_${Date.now()}.jpg`;

            const { error: uploadErr } = await supabase.storage
                .from('laundry-cards')
                .upload(fileName, compressedBlob, { contentType: 'image/jpeg', upsert: true });

            if (uploadErr) throw uploadErr;

            const { data: urlData } = supabase.storage.from('laundry-cards').getPublicUrl(fileName);
            const cardUrl = urlData.publicUrl;

            await supabase
                .from('laundry_assignments')
                .update({ card_image_url: cardUrl })
                .eq('user_id', userId)
                .eq('status', 'active');

            setAssignment((prev) => (prev ? { ...prev, card_image_url: cardUrl } : null));
        } catch (err) {
            console.error('Card upload failed:', err);
            alert('Could not upload laundry card photo.');
        } finally {
            setUploadingCard(false);
            e.target.value = '';
        }
    };

    // Slip Upload Logic
    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const todayStr = new Date().toISOString().split('T')[0];
        const existingToday = slips.find((s) => s.laundry_date === todayStr);

        if (existingToday) {
            setPendingUploadFile(file);
            setShowSameDayModal(true);
        } else {
            processUpload(file, 'new');
        }
        e.target.value = '';
    };

    const processUpload = async (file: File, mode: 'new' | 'replace' | 'additional') => {
        if (!userId) return;
        try {
            setUploadingSlip(true);
            setShowSameDayModal(false);

            const compressedBlob = await compressImage(file, 1280, 0.8);
            const todayStr = new Date().toISOString().split('T')[0];
            const fileName = `${userId}/${Date.now()}_slip.jpg`;

            const { error: uploadErr } = await supabase.storage
                .from('laundry-slips')
                .upload(fileName, compressedBlob, { contentType: 'image/jpeg', upsert: true });

            if (uploadErr) throw uploadErr;

            const { data: urlData } = supabase.storage.from('laundry-slips').getPublicUrl(fileName);
            const publicUrl = urlData.publicUrl;

            const expDate = new Date();
            expDate.setDate(expDate.getDate() + 14);

            if (mode === 'replace') {
                const existingToday = slips.find((s) => s.laundry_date === todayStr);
                if (existingToday) {
                    await supabase
                        .from('laundry_slips')
                        .update({ file_path: fileName, file_url: publicUrl, created_at: new Date().toISOString() })
                        .eq('id', existingToday.id);

                    setSlips((prev) =>
                        prev.map((s) => (s.id === existingToday.id ? { ...s, file_path: fileName, file_url: publicUrl } : s))
                    );
                }
            } else {
                const label = mode === 'additional' ? 'Additional Slip' : 'Main Slip';
                const { data: newSlip } = await supabase
                    .from('laundry_slips')
                    .insert({
                        user_id: userId,
                        laundry_date: todayStr,
                        slip_label: label,
                        file_path: fileName,
                        file_url: publicUrl,
                        expires_at: expDate.toISOString(),
                    })
                    .select()
                    .single();

                if (newSlip) setSlips((prev) => [newSlip, ...prev]);
            }
        } catch (err) {
            console.error('Slip upload failed:', err);
            alert('Failed to upload slip photo.');
        } finally {
            setUploadingSlip(false);
            setPendingUploadFile(null);
        }
    };

    // Confirmed Delete Slip (Storage + DB)
    const confirmDeleteSlip = async () => {
        if (!slipToDelete) return;
        try {
            setDeletingSlip(true);

            // 1. Delete image from Supabase Storage
            if (slipToDelete.file_path) {
                await supabase.storage.from('laundry-slips').remove([slipToDelete.file_path]);
            }

            // 2. Delete row from Database
            const { error } = await supabase.from('laundry_slips').delete().eq('id', slipToDelete.id);
            if (error) throw error;

            // 3. Update local state
            setSlips((prev) => prev.filter((s) => s.id !== slipToDelete.id));
            setSlipToDelete(null);
        } catch (err) {
            console.error('Delete slip failed:', err);
            alert('Could not delete slip.');
        } finally {
            setDeletingSlip(false);
        }
    };

    const handleDownload = async (url: string, filename: string) => {
        try {
            const res = await fetch(url);
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
        } catch {
            window.open(url, '_blank');
        }
    };

    const handleShare = async (title: string, text: string, url: string) => {
        if (navigator.share) {
            try {
                await navigator.share({ title, text, url });
            } catch { }
        } else {
            window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${url}`)}`, '_blank');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Syncing laundry status...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col justify-between pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            {/* Background Ambient Glows */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[350px] bg-gradient-to-b from-[#2DD4BF]/12 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/2 right-[-80px] w-64 h-64 bg-[#0D9488]/10 rounded-full blur-[90px] pointer-events-none z-0" />

            {/* Hidden file inputs */}
            <input type="file" ref={slipInputRef} accept="image/*" capture="environment" onChange={handleFileSelect} className="hidden" />
            <input type="file" ref={cardInputRef} accept="image/*" capture="environment" onChange={handleCardUpload} className="hidden" />

            {/* ========================================================================= */}
            {/* 1. TOP APP HEADER                                                         */}
            {/* ========================================================================= */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">

                    <div className="relative w-8 h-8 rounded-xl overflow-hidden glass-panel flex items-center justify-center p-0.5 border border-white/20">
                        <Image src="/logo.png" alt="Logo" fill className="object-cover rounded-[10px]" priority />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] text-[#2DD4BF] font-mono font-semibold tracking-wider">HOSTEL {new Date().getFullYear()}</p>
                    </div>
                </div>
                {/* Global Controls: Report + Notification Center + Profile */}
                <div className="flex items-center gap-2">
                    {/* 1. Report Issue Pill */}
                    <button
                        onClick={() => router.push('/report')}
                        className="px-2.5 py-1.5 rounded-full glass-panel border border-amber-500/30 text-amber-300 hover:text-amber-200 hover:border-amber-400/50 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm"
                        title="Report an issue"
                    >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Report</span>
                    </button>

                    {/* 2. Notification Center */}
                    <button
                        onClick={() => alert('Notification Center: You have active reminders enabled for drop-off at 2:00 PM.')}
                        className="w-8 h-8 rounded-xl glass-panel border border-white/15 flex items-center justify-center text-white/80 hover:text-white relative active:scale-95 transition cursor-pointer"
                        title="Notification Center"
                    >
                        <Bell className="w-4 h-4 text-[#2DD4BF]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute top-2 right-2 ring-2 ring-[#070B0E]" />
                    </button>

                    {/* 3. My Profile */}
                    <button
                        onClick={() => router.push('/profile')}
                        className="w-8 h-8 rounded-xl glass-panel border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                        title="My Profile"
                    >
                        <User className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            {/* ========================================================================= */}
            {/* MAIN CONTENT                                                              */}
            {/* ========================================================================= */}
            <main className="relative z-20 max-w-md w-full mx-auto space-y-4">
                {/* ======================================================================= */}
                {/* 2. LIVE STATUS HERO CARD                                                */}
                {/* ======================================================================= */}
                <div className="glass-panel rounded-3xl p-5 border border-teal-500/35 shadow-[0_0_30px_rgba(45,212,191,0.12)] relative overflow-hidden">
                    <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#2DD4BF]/50 to-transparent pointer-events-none" />

                    <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] pb-2 border-b border-white/10">
                        <span className="uppercase tracking-widest text-[#2DD4BF] font-bold flex items-center gap-1.5">
                            <span className="relative flex h-2 w-2">
                                {isCounterOpen && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />}
                                <span className={`relative inline-flex rounded-full h-2 w-2 ${isCounterOpen ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                            </span>
                            LIVE STATUS
                        </span>
                        <span className="text-white/70 font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#2DD4BF]" />
                            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>

                    <div className="pt-3 pb-2 space-y-1">
                        {isCounterOpen ? (
                            <>
                                <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                                    <span className="text-emerald-400">●</span> Counter Open Now
                                </h2>
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                    Drop off your clothes before <strong className="text-white">6:30 PM</strong> today.
                                </p>
                                <div className="pt-2">
                                    <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                                        <div className="bg-gradient-to-r from-teal-400 to-emerald-400 h-full rounded-full transition-all duration-500" style={{ width: `${counterProgress}%` }} />
                                    </div>
                                    <div className="flex justify-between items-center text-[10px] font-mono pt-1 text-[#94A3B8]">
                                        <span>Opened 4:00 PM</span>
                                        <span className="text-amber-300 font-bold">{closingCountdown}</span>
                                    </div>
                                </div>
                            </>
                        ) : isBeforeOpen ? (
                            <>
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <span className="text-amber-400">●</span> Opens Today at 4:00 PM
                                </h2>
                                <p className="text-xs text-[#94A3B8]">
                                    Counter opens 4:00 PM – 6:30 PM. <span className="text-teal-300">{openingCountdown}</span>.
                                </p>
                            </>
                        ) : isAfterClose ? (
                            <>
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <span className="text-red-400">●</span> Counter Closed for Today
                                </h2>
                                <p className="text-xs text-[#94A3B8]">
                                    Slot concluded at 6:30 PM. Next drop-off: <strong className="text-white">{nextCycleDayName}</strong>.
                                </p>
                            </>
                        ) : (
                            <>
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <span className="text-sky-400">●</span> Next Drop-off: {nextCycleDayName}
                                </h2>
                                <p className="text-xs text-[#94A3B8]">Today is not your scheduled cycle. Prepare clothes for your next turn!</p>
                            </>
                        )}
                    </div>

                    <div className="pt-2.5 mt-2 border-t border-white/5 flex items-center justify-between text-xs">
                        <span className="px-2.5 py-1 rounded-full bg-teal-500/10 border border-teal-500/25 text-[#2DD4BF] font-mono font-semibold text-[11px]">
                            {cycleInfo.label} Cycle
                        </span>
                        <span className="text-[11px] text-[#94A3B8]">Counter: 4:00 – 6:30 PM</span>
                    </div>
                </div>

                {/* ======================================================================= */}
                {/* 3. FLASH NOTICEBOARD (With Header Action Buttons)                       */}
                {/* ======================================================================= */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white tracking-wide uppercase">
                            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                            <span>Flash Noticeboard</span>
                        </div>

                        {/* Contextual Noticeboard Actions */}
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => router.push('/record/my-announcements')}
                                className="px-2 py-1 rounded-lg glass-panel border border-white/10 text-[10px] font-semibold text-white/70 hover:text-white transition cursor-pointer"
                                title="View my notices"
                            >
                                My Notices
                            </button>

                            {isTodayCycleDay ? (
                                <button
                                    onClick={() => router.push('/record/create-announcement')}
                                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm active:scale-95 transition cursor-pointer"
                                    title="Post flash announcement"
                                >
                                    <PlusCircle className="w-3 h-3" />
                                    <span>+ Post</span>
                                </button>
                            ) : (
                                <div
                                    className="px-2 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-white/30 text-[10px] font-medium flex items-center gap-1 cursor-not-allowed"
                                    title="Only hostellers on today's cycle can post"
                                >
                                    <PlusCircle className="w-3 h-3" />
                                    <span>+ Post</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Carousel Body */}
                    {announcements.length === 0 ? (
                        <div className="p-4 rounded-2xl glass-panel border border-white/10 text-center space-y-1">
                            <p className="text-xs font-semibold text-white/80">No active flash notices right now</p>
                            <p className="text-[11px] text-[#94A3B8]">Counter operations are running normally.</p>
                        </div>
                    ) : (
                        <div ref={carouselRef} className="flex gap-3 overflow-x-auto scrollbar-none snap-x snap-mandatory scroll-smooth pb-1">
                            {announcements.map((ann) => {
                                const isVerifiedByMe = ann.upvoters?.includes(userId || '');
                                return (
                                    <div key={ann.id} className="min-w-[85%] snap-start glass-panel rounded-2xl p-4 border border-white/15 space-y-2.5 shadow-lg relative overflow-hidden">
                                        <div className={`absolute top-0 left-0 bottom-0 w-1 ${ann.is_urgent ? 'bg-red-500' : 'bg-amber-400'}`} />
                                        <div className="flex items-center justify-between text-[10px] pl-1">
                                            <span className={`font-bold px-2 py-0.5 rounded-full ${ann.is_urgent ? 'bg-red-500/20 text-red-300 border border-red-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
                                                {ann.is_urgent ? '🔴 URGENT' : '⚠️ NOTICE'}
                                            </span>
                                            <span className="text-[#94A3B8] font-mono">⏰ Exp 11:59 PM</span>
                                        </div>
                                        <div className="pl-1 space-y-1">
                                            <h4 className="text-sm font-bold text-white leading-tight">{ann.title}</h4>
                                            {ann.message && <p className="text-xs text-[#94A3B8] leading-relaxed line-clamp-2">{ann.message}</p>}
                                        </div>
                                        <div className="flex items-center justify-between pt-1 pl-1 border-t border-white/10 text-xs">
                                            <span className="text-[11px] text-[#94A3B8] truncate max-w-[140px]">👤 {ann.author_name}</span>
                                            <button
                                                onClick={() => handleUpvote(ann)}
                                                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition active:scale-95 cursor-pointer ${isVerifiedByMe
                                                    ? 'bg-teal-500/25 border border-[#2DD4BF] text-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.25)]'
                                                    : 'bg-white/[0.06] border border-white/15 text-white/80 hover:text-white'
                                                    }`}
                                            >
                                                <ThumbsUp className={`w-3 h-3 ${isVerifiedByMe ? 'text-[#2DD4BF]' : ''}`} />
                                                <span>{ann.upvotes_count}</span>
                                                <span className="text-[10px]">{isVerifiedByMe ? '✓ Verified' : 'Verify'}</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {announcements.length > 1 && (
                        <div className="flex justify-center items-center gap-1.5 pt-1">
                            {announcements.slice(0, 5).map((_, idx) => (
                                <div key={idx} className={`h-1.5 rounded-full transition-all duration-200 ${activeSlide === idx ? 'w-5 bg-[#2DD4BF]' : 'w-1.5 bg-white/20'}`} />
                            ))}
                        </div>
                    )}
                </div>

                {/* ======================================================================= */}
                {/* 4. LUXURY HOLOGRAPHIC RFID PHYSICAL LAUNDRY CARD                        */}
                {/* ======================================================================= */}
                <div className="rounded-3xl p-5 border border-teal-500/35 bg-gradient-to-br from-[#0e2127] via-[#081519] to-[#040a0c] space-y-4 shadow-[0_12px_35px_rgba(0,0,0,0.6),0_0_25px_rgba(45,212,191,0.1)] relative overflow-hidden">
                    {/* Holographic Top Specular Line */}
                    <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#2DD4BF]/60 to-transparent pointer-events-none" />

                    {/* Top Row: Chip + Header + Status Badge */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-[#2DD4BF] shadow-inner">
                                <CreditCard className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                                    Hostel Laundry Card

                                </h3>

                            </div>
                        </div>

                        <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 rounded-full shadow-sm">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Active</span>
                        </div>
                    </div>

                    {/* Embossed Card Token Box */}
                    <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between shadow-inner backdrop-blur-sm">
                        <div className="space-y-0.5">
                            <span className="text-[10px] text-[#94A3B8] font-mono tracking-widest uppercase">Laundry Number</span>
                            <p className="text-lg font-extrabold text-white tracking-widest font-mono drop-shadow-[0_0_8px_rgba(45,212,191,0.3)] flex items-center gap-1.5">
                                <span className="text-[#2DD4BF]">#</span>
                                {assignment?.laundry_number ? assignment.laundry_number : '----'}
                            </p>
                        </div>

                        <div className="text-right space-y-0.5">
                            <span className="text-[10px] text-[#94A3B8] font-mono uppercase">Assigned Cycle</span>
                            <p className="text-xs font-bold text-[#2DD4BF] font-mono">
                                {cycleInfo.label}
                            </p>
                        </div>
                    </div>

                    {/* Card Photo Preview Area */}
                    {assignment?.card_image_url ? (
                        <div className="space-y-2.5">
                            <div
                                onClick={() => { setZoomImage(assignment.card_image_url!); setZoomScale(1); }}
                                className="relative w-full h-40 rounded-2xl overflow-hidden bg-black/60 border border-teal-500/30 group cursor-pointer shadow-lg"
                            >
                                <img
                                    src={assignment.card_image_url}
                                    alt="Physical Laundry Card"
                                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1.5 backdrop-blur-[2px]">
                                    <ZoomIn className="w-4 h-4 text-[#2DD4BF]" />
                                    <span>Tap to inspect card</span>
                                </div>
                            </div>

                            {/* 3 Action Buttons */}
                            <div className="grid grid-cols-3 gap-2">
                                <button
                                    onClick={() => cardInputRef.current?.click()}
                                    disabled={uploadingCard}
                                    className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                >
                                    <Camera className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                    <span>Replace</span>
                                </button>
                                <button
                                    onClick={() => handleDownload(assignment.card_image_url!, `JIIT_LaundryCard_${assignment.laundry_number}.jpg`)}
                                    className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 text-sky-400" />
                                    <span>Save</span>
                                </button>
                                <button
                                    onClick={() => handleShare('Hostel Laundry Card', `My JIIT Laundry Card #${assignment.laundry_number}`, assignment.card_image_url!)}
                                    className="py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span>Share</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="p-4 rounded-2xl bg-white/[0.02] border border-dashed border-teal-500/35 text-center space-y-2.5">
                            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center mx-auto text-[#2DD4BF]">
                                <Camera className="w-5 h-5" />
                            </div>
                            <div className="space-y-0.5">
                                <p className="text-xs font-bold text-white">Save Digital Copy of Card</p>
                                <p className="text-[10px] text-[#94A3B8]">
                                    Snap a photo of your card once. Show it directly at the counter if card is misplaced.
                                </p>
                            </div>
                            <button
                                onClick={() => cardInputRef.current?.click()}
                                disabled={uploadingCard}
                                className="px-4 py-2.5 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-500/30 active:scale-95 transition cursor-pointer shadow-sm"
                            >
                                {uploadingCard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                                <span>+ Upload Card Photo</span>
                            </button>
                        </div>
                    )}
                </div>

                {/* ======================================================================= */}
                {/* 5. 14-DAY SLIP RECORD BOOK                                              */}
                {/* ======================================================================= */}
                <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between px-1">
                        <div>
                            <h3 className="text-xs font-bold text-white tracking-wider uppercase flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                <span>Your Slip Record</span>
                            </h3>
                            <p className="text-[10px] text-[#94A3B8]">Auto-maintained 14-day rolling slip vault</p>
                        </div>
                        <button
                            onClick={() => slipInputRef.current?.click()}
                            disabled={uploadingSlip}
                            className="px-3 py-1.5 rounded-xl bg-teal-500/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold flex items-center gap-1.5 hover:bg-teal-500/25 active:scale-95 transition cursor-pointer"
                        >
                            {uploadingSlip ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Uploading...</span>
                                </>
                            ) : (
                                <>
                                    <Camera className="w-3.5 h-3.5" />
                                    <span>+ Slip</span>
                                </>
                            )}
                        </button>
                    </div>

                    {slips.length === 0 ? (
                        <div className="glass-panel rounded-3xl p-6 border border-white/10 text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
                                <ImageIcon className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-bold text-white">No laundry slips uploaded yet</p>
                                <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">Snap a photo of the laundry slip each time you submit your clothes for proof.</p>
                            </div>
                            <button
                                onClick={() => slipInputRef.current?.click()}
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs inline-flex items-center gap-2 shadow-md active:scale-95 transition cursor-pointer"
                            >
                                <Camera className="w-4 h-4" />
                                <span>Snap First Slip</span>
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {slips.map((slip) => {
                                const formattedDate = new Date(slip.laundry_date).toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                });
                                const formattedTime = new Date(slip.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                                return (
                                    <div key={slip.id} className="glass-panel rounded-3xl p-4 border border-white/15 space-y-3 shadow-md relative overflow-hidden">
                                        {/* Header with Title and Trash Button */}
                                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                                <CalendarDays className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                                <span>{formattedDate} · {formattedTime}</span>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-500/15 text-[#2DD4BF] border border-teal-500/25">
                                                    {slip.slip_label || 'Slip'}
                                                </span>

                                                {/* Custom Confirmation Trigger Button */}
                                                <button
                                                    onClick={() => setSlipToDelete(slip)}
                                                    className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/25 flex items-center justify-center text-red-400 hover:text-red-300 hover:bg-red-500/20 active:scale-90 transition cursor-pointer"
                                                    title="Delete this slip"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>

                                        <div
                                            onClick={() => { setZoomImage(slip.file_url); setZoomScale(1); }}
                                            className="relative w-full h-44 rounded-2xl overflow-hidden bg-black/40 border border-white/10 group cursor-pointer"
                                        >
                                            <img
                                                src={slip.file_url}
                                                alt="Laundry voucher slip"
                                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                            />
                                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1.5 backdrop-blur-[2px]">
                                                <ZoomIn className="w-4 h-4" />
                                                <span>Tap to zoom voucher</span>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 pt-1">
                                            <button
                                                onClick={() => slipInputRef.current?.click()}
                                                className="py-2.5 px-2 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                            >
                                                <Camera className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                                <span>Replace</span>
                                            </button>
                                            <button
                                                onClick={() => handleDownload(slip.file_url, `JIIT_LaundrySlip_${slip.laundry_date}.jpg`)}
                                                className="py-2.5 px-2 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                            >
                                                <Download className="w-3.5 h-3.5 text-sky-400" />
                                                <span>Save</span>
                                            </button>
                                            <button
                                                onClick={() => handleShare('Hostel Laundry Slip', `My JIIT Laundry Slip for ${formattedDate}`, slip.file_url)}
                                                className="py-2.5 px-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                                            >
                                                <Share2 className="w-3.5 h-3.5" />
                                                <span>Share</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* ======================================================================= */}
                {/* 6. DOWNLOAD OFFICIAL LAUNDRY SLIP BOOK (PDF)                            */}
                {/* ======================================================================= */}
                <div className="glass-panel rounded-3xl p-5 border border-white/15 space-y-3 mt-4 text-center">
                    <div className="space-y-1">
                        <h4 className="text-sm font-bold text-white flex items-center justify-center gap-1.5">
                            <FileText className="w-4 h-4 text-[#2DD4BF]" />
                            <span>Official Laundry Slip Format</span>
                        </h4>
                        <p className="text-xs text-[#94A3B8]">
                            Out of pages or misplaced your physical book?
                            Download and print the 4-per-page A4 laundry slip.
                        </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                        <button
                            onClick={() => setShowPdfPreview(true)}
                            className="py-3 px-2 rounded-xl glass-panel border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 hover:border-[#2DD4BF]/50 transition cursor-pointer"
                        >
                            <ExternalLink className="w-3.5 h-3.5 text-[#2DD4BF]" />
                            <span>Preview</span>
                        </button>
                        <a
                            href="/laundry-slip-format.pdf"
                            download="JIIT_Official_Laundry_Slip.pdf"
                            className="py-3 px-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-98 transition"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                        </a>
                        <button
                            onClick={() => handleShare('JIIT Laundry Slip PDF', 'Official JIIT Hostel Laundry Voucher slip format', `${window.location.origin}/laundry-slip-format.pdf`)}
                            className="py-3 px-2 rounded-xl glass-panel border border-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-98 hover:border-white/30 transition cursor-pointer"
                        >
                            <Share2 className="w-3.5 h-3.5 text-[#2DD4BF]" />
                            <span>Share</span>
                        </button>
                    </div>
                </div>
            </main>

            {/* ========================================================================= */}
            {/* 7. FLOATING 4-TAB NAVBAR                                                  */}
            {/* ========================================================================= */}
            <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm">
                <div className="glass-panel rounded-full p-2 border border-white/20 shadow-[0_10px_35px_rgba(0,0,0,0.6)] backdrop-blur-2xl flex items-center justify-around">
                    <button onClick={() => router.push('/record')} className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 shadow-[0_0_15px_rgba(45,212,191,0.3)] transition cursor-pointer">
                        <FileText className="w-4 h-4" />
                        <span className="text-[10px] font-bold">Records</span>
                    </button>
                    <button onClick={() => router.push('/lost-found')} className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer">
                        <Search className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Lost/Found</span>
                    </button>
                    <button onClick={() => router.push('/community')} className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer">
                        <MessageSquare className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Community</span>
                    </button>
                    <button onClick={() => router.push('/profile')} className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer">
                        <User className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Profile</span>
                    </button>
                </div>
            </nav>

            {/* ========================================================================= */}
            {/* CUSTOM GLASSMORPHIC DELETE SLIP CONFIRMATION MODAL                        */}
            {/* ========================================================================= */}
            {slipToDelete && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-red-500/35 space-y-4 shadow-[0_15px_40px_rgba(239,68,68,0.2)] text-center animate-in zoom-in-95 duration-200">
                        <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center mx-auto text-red-400">
                            <Trash2 className="w-6 h-6" />
                        </div>

                        <div className="space-y-1">
                            <h3 className="text-base font-extrabold text-white">Delete Laundry Slip?</h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                This will permanently delete this voucher photo from storage and remove it from your 14-day history.
                            </p>
                        </div>

                        <div className="space-y-2 pt-2">
                            <button
                                onClick={confirmDeleteSlip}
                                disabled={deletingSlip}
                                className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition shadow-lg cursor-pointer"
                            >
                                {deletingSlip ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>Deleting from cloud...</span>
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Yes, Permanently Delete</span>
                                    </>
                                )}
                            </button>

                            <button
                                onClick={() => setSlipToDelete(null)}
                                disabled={deletingSlip}
                                className="w-full py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white font-medium text-xs hover:bg-white/10 transition cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* SAME-DAY OPTION B MODAL */}
            {showSameDayModal && pendingUploadFile && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-4 shadow-2xl text-center">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mx-auto text-amber-400">
                            <Camera className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">Slip Already Exists Today</h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">You already have a voucher logged for today. Overwrite it or attach an additional voucher?</p>
                        </div>
                        <div className="space-y-2 pt-2">
                            <button onClick={() => processUpload(pendingUploadFile, 'replace')} className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs active:scale-98 transition shadow-md cursor-pointer">
                                Replace Existing Slip
                            </button>
                            <button onClick={() => processUpload(pendingUploadFile, 'additional')} className="w-full py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white font-semibold text-xs active:scale-98 transition cursor-pointer">
                                Add as Additional Slip
                            </button>
                            <button onClick={() => { setShowSameDayModal(false); setPendingUploadFile(null); }} className="w-full py-2 text-xs text-[#94A3B8] hover:text-white cursor-pointer">
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* FULL-SCREEN ZOOM MODAL */}
            {zoomImage && (
                <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4">
                    <div className="flex items-center justify-between text-white z-10">
                        <span className="text-xs font-mono text-[#94A3B8]">Zoom: {Math.round(zoomScale * 100)}%</span>
                        <div className="flex items-center gap-3">
                            <button onClick={() => setZoomScale((prev) => Math.min(prev + 0.3, 3))} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer">+</button>
                            <button onClick={() => setZoomScale((prev) => Math.max(prev - 0.3, 1))} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white cursor-pointer">-</button>
                            <button onClick={() => setZoomImage(null)} className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white cursor-pointer"><X className="w-5 h-5" /></button>
                        </div>
                    </div>
                    <div className="relative flex-1 flex items-center justify-center overflow-auto p-2">
                        <div style={{ transform: `scale(${zoomScale})` }} className="relative w-full max-w-md h-[60vh] transition-transform duration-150 flex items-center justify-center">
                            <img src={zoomImage} alt="Enlarged" className="max-h-full max-w-full object-contain rounded-xl" />
                        </div>
                    </div>
                    <div className="text-center text-[11px] text-[#94A3B8] pb-2 font-mono">Use +/- to inspect voucher stamp & details</div>
                </div>
            )}

            {/* IN-APP PDF PREVIEW MODAL */}
            {showPdfPreview && (
                <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 animate-in fade-in duration-200">
                    <div className="flex items-center justify-between pb-3 border-b border-white/10 z-10">
                        <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-[#2DD4BF]" />
                            <div>
                                <h3 className="text-xs font-bold text-white">Official Laundry Slip Voucher</h3>
                                <p className="text-[10px] text-[#94A3B8] font-mono">4-VOUCHER PRINTABLE SHEET</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <a href="/laundry-slip-format.pdf" target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-xl glass-panel text-[11px] font-semibold text-white/80 hover:text-white flex items-center gap-1">
                                <ExternalLink className="w-3 h-3 text-[#2DD4BF]" />
                                <span>New Tab</span>
                            </a>
                            <button onClick={() => setShowPdfPreview(false)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                    <div className="flex-1 my-3 rounded-2xl overflow-hidden bg-white border border-white/15 relative">
                        <iframe src="/laundry-slip-format.pdf#toolbar=0" className="w-full h-full border-none" title="Official Laundry Slip" />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                        <a href="/laundry-slip-format.pdf" download="JIIT_Official_Laundry_Slip.pdf" className="flex-1 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md active:scale-98 transition">
                            <Download className="w-3.5 h-3.5" />
                            <span>Save to Device</span>
                        </a>
                        <button onClick={() => setShowPdfPreview(false)} className="py-3 px-5 rounded-xl glass-panel border border-white/20 text-white font-semibold text-xs active:scale-98 transition cursor-pointer">
                            Close
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}