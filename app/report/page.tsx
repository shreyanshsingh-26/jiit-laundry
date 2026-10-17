/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    CreditCard,
    Zap,
    Search,
    Clock,
    Bug,
    Lightbulb,
    Camera,
    X,
    Send,
    Loader2,
    CheckCircle2,
    MessageSquare,
    ExternalLink,
    ShieldAlert,
    Calendar,
    Sparkles,
} from 'lucide-react';

type ReportCategory =
    | 'card_issue'
    | 'fake_notice'
    | 'spam_post'
    | 'counter_closed'
    | 'app_glitch'
    | 'suggestion';

interface CategoryOption {
    id: ReportCategory;
    label: string;
    sublabel: string;
    icon: typeof CreditCard;
    color: string;
    border: string;
    bg: string;
}

const CATEGORIES: CategoryOption[] = [
    {
        id: 'card_issue',
        label: 'Card/Cycle Issue',
        sublabel: 'Wrong Laundry number or cycle',
        icon: CreditCard,
        color: 'text-amber-400',
        border: 'border-amber-500/40',
        bg: 'bg-amber-500/10',
    },
    {
        id: 'fake_notice',
        label: 'Fake Notice',
        sublabel: 'Prank or wrong info',
        icon: Zap,
        color: 'text-rose-400',
        border: 'border-rose-500/40',
        bg: 'bg-rose-500/10',
    },
    {
        id: 'spam_post',
        label: 'Spam Post',
        sublabel: 'Fake lost & found item',
        icon: Search,
        color: 'text-cyan-400',
        border: 'border-cyan-500/40',
        bg: 'bg-cyan-500/10',
    },
    {
        id: 'counter_closed',
        label: 'Counter Closed',
        sublabel: 'Locked or staff absent',
        icon: Clock,
        color: 'text-fuchsia-400',
        border: 'border-fuchsia-500/40',
        bg: 'bg-fuchsia-500/10',
    },
    {
        id: 'app_glitch',
        label: 'App Glitch',
        sublabel: 'Bug or upload stuck',
        icon: Bug,
        color: 'text-emerald-400',
        border: 'border-emerald-500/40',
        bg: 'bg-emerald-500/10',
    },
    {
        id: 'suggestion',
        label: 'Suggestion',
        sublabel: 'New feature or idea',
        icon: Lightbulb,
        color: 'text-amber-300',
        border: 'border-amber-400/40',
        bg: 'bg-amber-400/10',
    },
];

interface ReportItem {
    id: string;
    ticket_id?: string;
    category: ReportCategory;
    title?: string;
    description: string;
    incident_date?: string;
    image_url?: string;
    image_urls?: string[];
    status: 'open' | 'in_progress' | 'resolved' | 'pending' | 'rejected';
    admin_response?: string | null;
    created_at: string;
}

async function compressImage(file: File, maxDim = 1200, quality = 0.8): Promise<Blob> {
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

export default function ReportPage() {
    const router = useRouter();
    const supabase = createClient();

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [studentName, setStudentName] = useState('');
    const [laundryNumber, setLaundryNumber] = useState('');
    const [cycle, setCycle] = useState('');

    const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');
    const [reports, setReports] = useState<ReportItem[]>([]);

    // Form inputs
    const [category, setCategory] = useState<ReportCategory>('card_issue');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [selectedImages, setSelectedImages] = useState<File[]>([]);
    const [imagePreviews, setImagePreviews] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [submitSuccessTicket, setSubmitSuccessTicket] = useState<string | null>(null);

    const isSuggestion = category === 'suggestion';
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        async function loadProfileAndReports() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.replace('/login');
                    return;
                }
                setUserId(user.id);

                const { data: profile } = await supabase
                    .from('profiles')
                    .select('name')
                    .eq('id', user.id)
                    .maybeSingle();
                if (profile?.name) setStudentName(profile.name);

                const { data: assign } = await supabase
                    .from('laundry_assignments')
                    .select('laundry_number, cycle_days, cycle')
                    .eq('user_id', user.id)
                    .eq('status', 'active')
                    .maybeSingle();

                if (assign) {
                    setLaundryNumber(assign.laundry_number || '');
                    setCycle(assign.cycle_days || assign.cycle || '');
                }

                const { data: reportsData } = await supabase
                    .from('reports')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false });

                if (reportsData) setReports(reportsData);
            } catch (err) {
                console.error('Error loading reports data:', err);
            } finally {
                setLoading(false);
            }
        }
        loadProfileAndReports();
    }, [router, supabase]);

    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;

        const combined = [...selectedImages, ...files].slice(0, 2);
        setSelectedImages(combined);
        setImagePreviews(combined.map((f) => URL.createObjectURL(f)));
        e.target.value = '';
    };

    const removeImage = (index: number) => {
        const nextImages = selectedImages.filter((_, i) => i !== index);
        setSelectedImages(nextImages);
        setImagePreviews(nextImages.map((f) => URL.createObjectURL(f)));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId || !title.trim() || !description.trim()) return;

        try {
            setSubmitting(true);
            const uploadedUrls: string[] = [];

            // Only upload photos if not suggestion
            if (!isSuggestion) {
                for (const file of selectedImages) {
                    const compressed = await compressImage(file, 1200, 0.85);
                    const fileName = `${userId}/${Date.now()}_report_${Math.random().toString(36).substring(7)}.jpg`;

                    const { error: uploadError } = await supabase.storage
                        .from('report-images')
                        .upload(fileName, compressed, { contentType: 'image/jpeg' });

                    if (!uploadError) {
                        const { data } = supabase.storage.from('report-images').getPublicUrl(fileName);
                        if (data?.publicUrl) uploadedUrls.push(data.publicUrl);
                    }
                }
            }

            const { data: newReport, error: insertError } = await supabase
                .from('reports')
                .insert({
                    user_id: userId,
                    student_name: studentName || 'Student',
                    laundry_number: laundryNumber || null,
                    cycle: cycle || null,
                    category,
                    title: title.trim(),
                    description: description.trim(),
                    incident_date: isSuggestion ? new Date().toISOString().split('T')[0] : incidentDate,
                    image_url: uploadedUrls[0] || null,
                    image_urls: uploadedUrls,
                    status: 'open',
                })
                .select()
                .single();

            if (insertError) throw insertError;

            if (newReport) {
                setReports((prev) => [newReport, ...prev]);
                setSubmitSuccessTicket(newReport.ticket_id || `REP-${Math.floor(1000 + Math.random() * 9000)}`);
            }

            setTitle('');
            setDescription('');
            setSelectedImages([]);
            setImagePreviews([]);
        } catch (err: unknown) {
            console.error('Submit report error:', err);
            const msg = err instanceof Error ? err.message : 'Could not submit report.';
            alert(msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleWhatsAppEscalate = (ticketId?: string, repTitle?: string) => {
        const text = ticketId
            ? `Hi Admin, I have submitted report #${ticketId} regarding "${repTitle || 'Grievance'}". (Laundry #${laundryNumber || 'N/A'}). Could you please check?`
            : `Hi Admin, I am student #${laundryNumber || 'N/A'} and I need assistance from the Laundry Desk.`;
        window.open(`https://wa.me/918586992630?text=${encodeURIComponent(text)}`, '_blank');
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading Grievance Desk...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 pb-24 relative overflow-x-hidden">
            {/* Top Glowing Ambient Aura */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[300px] bg-gradient-to-b from-amber-500/12 via-orange-500/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

            <div className="max-w-md w-full mx-auto space-y-4 relative z-10">
                {/* Header */}
                <header className="flex items-center justify-between pb-1">
                    <button
                        onClick={() => router.back()}
                        className="w-9 h-9 rounded-xl glass-panel border border-white/10 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white tracking-wide flex items-center gap-1.5 justify-center">
                            <ShieldAlert className="w-4 h-4 text-amber-400" />
                            Help & Feedback Desk
                        </h1>
                        <p className="text-[10px] text-[#94A3B8] font-mono">STUDENT GRIEVANCE REDRESSAL</p>
                    </div>
                    <div className="w-9" />
                </header>

                {/* 🚨 Emergency WhatsApp Card */}
                <div className="rounded-2xl p-3.5 bg-gradient-to-r from-emerald-950/40 via-emerald-900/20 to-transparent border border-emerald-500/30 shadow-[0_4px_20px_rgba(16,185,129,0.1)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
                            <MessageSquare className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">Need Immediate Help?</p>
                            <p className="text-[10px] text-emerald-300/80 truncate">Direct WhatsApp Escalation Desk</p>
                        </div>
                    </div>
                    <button
                        onClick={() => handleWhatsAppEscalate()}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1 transition active:scale-95 shadow-md shadow-emerald-500/20 shrink-0 cursor-pointer"
                    >
                        <span>Chat</span>
                        <ExternalLink className="w-3 h-3" />
                    </button>
                </div>

                {/* Tabs Switcher */}
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-white/[0.03] border border-white/10">
                    <button
                        onClick={() => { setActiveTab('create'); setSubmitSuccessTicket(null); }}
                        className={`py-2 text-xs font-bold rounded-xl transition ${activeTab === 'create'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md'
                            : 'text-[#94A3B8] hover:text-white'
                            }`}
                    >
                        File a Report
                    </button>
                    <button
                        onClick={() => setActiveTab('history')}
                        className={`py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${activeTab === 'history'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md'
                            : 'text-[#94A3B8] hover:text-white'
                            }`}
                    >
                        <span>My Reports</span>
                        {reports.length > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold bg-black/40 text-white">
                                {reports.length}
                            </span>
                        )}
                    </button>
                </div>

                {/* TAB 1: FILE A REPORT / SUGGESTION */}
                {activeTab === 'create' && (
                    <div className="glass-panel rounded-3xl p-5 border border-white/10 space-y-4">
                        {submitSuccessTicket ? (
                            <div className="py-8 text-center space-y-3 animate-in zoom-in-95 duration-200">
                                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                                    <CheckCircle2 className="w-8 h-8" />
                                </div>
                                <div className="space-y-1">
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[11px] font-extrabold border border-amber-500/30">
                                        #{submitSuccessTicket}
                                    </span>
                                    <h3 className="text-base font-extrabold text-white pt-1">
                                        {isSuggestion ? 'Suggestion Sent!' : 'Report Logged Successfully'}
                                    </h3>
                                    <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                        {isSuggestion
                                            ? 'Thanks for helping improve the hostel laundry experience. Our team will review your idea!'
                                            : 'Your ticket has been dispatched to the Admin Moderation Desk.'}
                                    </p>
                                </div>
                                <div className="pt-2 flex flex-col gap-2">
                                    {!isSuggestion && (
                                        <button
                                            onClick={() => handleWhatsAppEscalate(submitSuccessTicket, 'Report')}
                                            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition cursor-pointer"
                                        >
                                            <MessageSquare className="w-4 h-4 fill-current" />
                                            <span>Message Admin on WhatsApp</span>
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setActiveTab('history')}
                                        className="w-full py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white font-semibold text-xs hover:bg-white/10 transition cursor-pointer"
                                    >
                                        Track in My Reports
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* 2x3 Balanced Grid: Single-Line Logo + Title */}
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-white flex items-center gap-1.5">
                                        <span>Select Category</span>
                                        <span className="text-amber-400">*</span>
                                    </label>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        {CATEGORIES.map((cat) => {
                                            const Icon = cat.icon;
                                            const isSelected = category === cat.id;

                                            return (
                                                <button
                                                    key={cat.id}
                                                    type="button"
                                                    onClick={() => setCategory(cat.id)}
                                                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between cursor-pointer ${isSelected
                                                        ? `${cat.bg} ${cat.border} ring-1 ring-amber-400/50 shadow-md`
                                                        : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                                                        }`}
                                                >
                                                    {/* Single Line: Icon + Title + Active Dot */}
                                                    <div className="flex items-center gap-2 w-full min-w-0">
                                                        <Icon className={`w-4 h-4 shrink-0 ${cat.color}`} />
                                                        <span className="text-xs font-bold text-white truncate">
                                                            {cat.label}
                                                        </span>
                                                        {isSelected && (
                                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-auto shrink-0 animate-pulse" />
                                                        )}
                                                    </div>

                                                    {/* Subtitle */}
                                                    <p className="text-[10px] text-[#94A3B8] truncate mt-1">
                                                        {cat.sublabel}
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Title */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <label className="font-bold text-white">
                                            {isSuggestion ? 'Suggestion Summary' : 'Title / Brief Summary'}
                                        </label>
                                        <span className="text-[10px] font-mono text-[#94A3B8]">{title.length}/60</span>
                                    </div>
                                    <input
                                        type="text"
                                        maxLength={60}
                                        required
                                        placeholder={
                                            isSuggestion
                                                ? 'e.g. Add notification sound or auto-reminders'
                                                : 'e.g. Someone took my card number #1042'
                                        }
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-amber-400 transition"
                                    />
                                </div>

                                {/* Incident Date (Only for issue reports, hidden for suggestions) */}
                                {!isSuggestion && (
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-white flex items-center gap-1.5">
                                            <Calendar className="w-3.5 h-3.5 text-amber-400" />
                                            Date of Incident
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={incidentDate}
                                            onChange={(e) => setIncidentDate(e.target.value)}
                                            className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:outline-none focus:border-amber-400 transition"
                                        />
                                    </div>
                                )}

                                {/* Description */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <label className="font-bold text-white">
                                            {isSuggestion ? 'Details / Idea Explanation' : 'Detailed Explanation'}
                                        </label>
                                        <span className="text-[10px] font-mono text-[#94A3B8]">{description.length}/350</span>
                                    </div>
                                    <textarea
                                        rows={3}
                                        maxLength={350}
                                        required
                                        placeholder={
                                            isSuggestion
                                                ? 'Share your idea, improvement, or what would make laundry easier...'
                                                : 'Describe what happened, card numbers, or what went wrong...'
                                        }
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-amber-400 transition resize-none leading-relaxed"
                                    />
                                </div>

                                {/* Evidence Photo Upload (HIDDEN FOR SUGGESTIONS) */}
                                {!isSuggestion && (
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-xs">
                                            <label className="font-bold text-white flex items-center gap-1.5">
                                                <Camera className="w-3.5 h-3.5 text-amber-400" />
                                                Evidence Photos (Optional)
                                            </label>
                                            <span className="text-[10px] font-mono text-[#94A3B8]">
                                                {selectedImages.length}/2 photos
                                            </span>
                                        </div>

                                        <input
                                            type="file"
                                            ref={fileInputRef}
                                            accept="image/*"
                                            multiple
                                            onChange={handleImageSelect}
                                            className="hidden"
                                        />

                                        <div className="grid grid-cols-2 gap-2">
                                            {imagePreviews.map((url, idx) => (
                                                <div key={idx} className="relative h-28 rounded-xl overflow-hidden border border-white/20 bg-black/40 group">
                                                    <img src={url} alt="Evidence preview" className="w-full h-full object-cover" />
                                                    <button
                                                        type="button"
                                                        onClick={() => removeImage(idx)}
                                                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-500 transition cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}

                                            {selectedImages.length < 2 && (
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="h-28 rounded-xl border border-dashed border-white/20 hover:border-amber-400/50 bg-white/[0.02] flex flex-col items-center justify-center gap-1.5 text-white/50 hover:text-white transition cursor-pointer"
                                                >
                                                    <Camera className="w-5 h-5 text-amber-400" />
                                                    <span className="text-[10px] font-semibold">+ Attach Photo</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Adaptive Submit Button */}
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-slate-950 font-black text-xs tracking-wide flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(245,158,11,0.3)] hover:shadow-[0_0_25px_rgba(245,158,11,0.5)] active:scale-98 transition disabled:opacity-50 cursor-pointer"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>{isSuggestion ? 'Sending Suggestion...' : 'Submitting Report...'}</span>
                                        </>
                                    ) : isSuggestion ? (
                                        <>
                                            <Sparkles className="w-4 h-4" />
                                            <span>Send Suggestion</span>
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-4 h-4" />
                                            <span>Submit Report</span>
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {/* TAB 2: MY REPORTS HISTORY */}
                {activeTab === 'history' && (
                    <div className="space-y-3">
                        {reports.length === 0 ? (
                            <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-2">
                                <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <h3 className="text-sm font-bold text-white">No Reports Filed</h3>
                                <p className="text-xs text-[#94A3B8]">
                                    You don&apos;t have any active or previous grievances registered with the desk.
                                </p>
                            </div>
                        ) : (
                            reports.map((rep) => {
                                const matchedCat = CATEGORIES.find((c) => c.id === rep.category) || CATEGORIES[0];
                                const CatIcon = matchedCat.icon;

                                const isResolved = rep.status === 'resolved';
                                const isInProgress = rep.status === 'in_progress';

                                return (
                                    <div
                                        key={rep.id}
                                        className="glass-panel rounded-2xl p-4 border border-white/10 space-y-3 shadow-lg"
                                    >
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-1.5">
                                                <div className={`p-1 rounded-lg ${matchedCat.bg} ${matchedCat.color}`}>
                                                    <CatIcon className="w-3.5 h-3.5" />
                                                </div>
                                                <span className="text-xs font-bold text-white">{matchedCat.label}</span>
                                                {rep.ticket_id && (
                                                    <span className="text-[10px] font-mono text-[#94A3B8]">
                                                        #{rep.ticket_id}
                                                    </span>
                                                )}
                                            </div>

                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border flex items-center gap-1 ${isResolved
                                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                                    : isInProgress
                                                        ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                                                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                                    }`}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full ${isResolved ? 'bg-emerald-400' : isInProgress ? 'bg-sky-400 animate-pulse' : 'bg-amber-400'}`} />
                                                {isResolved ? 'Resolved' : isInProgress ? 'In Review' : 'Open Ticket'}
                                            </span>
                                        </div>

                                        <div className="space-y-1">
                                            {rep.title && <h4 className="text-sm font-extrabold text-white">{rep.title}</h4>}
                                            <p className="text-xs text-[#94A3B8] leading-relaxed">{rep.description}</p>
                                        </div>

                                        {/* Evidence Photos */}
                                        {(rep.image_url || (rep.image_urls && rep.image_urls.length > 0)) && (
                                            <div className="flex gap-2 pt-1">
                                                {(rep.image_urls || [rep.image_url!]).map((url, i) => (
                                                    <a
                                                        key={i}
                                                        href={url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-16 h-16 rounded-xl overflow-hidden border border-white/20 bg-black/40 hover:opacity-80 transition"
                                                    >
                                                        <img src={url} alt="Evidence" className="w-full h-full object-cover" />
                                                    </a>
                                                ))}
                                            </div>
                                        )}

                                        {/* Admin Response Note */}
                                        {rep.admin_response && (
                                            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                                                <p className="text-[10px] font-mono text-[#2DD4BF] font-bold uppercase flex items-center gap-1">
                                                    <span>🛡️ Desk Resolution Note:</span>
                                                </p>
                                                <p className="text-xs text-white/90 italic">&quot;{rep.admin_response}&quot;</p>
                                            </div>
                                        )}

                                        {/* Footer */}
                                        <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[10px] text-[#94A3B8] font-mono">
                                            <span>Filed: {new Date(rep.created_at).toLocaleDateString()}</span>
                                            {rep.category !== 'suggestion' && (
                                                <button
                                                    onClick={() => handleWhatsAppEscalate(rep.ticket_id, rep.title)}
                                                    className="text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 cursor-pointer"
                                                >
                                                    <MessageSquare className="w-3 h-3" />
                                                    <span>WhatsApp Desk</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}