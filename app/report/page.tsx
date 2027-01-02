/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Repeat,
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
    Smartphone,
    CreditCard,
    Flag,
    RefreshCw,
    ZoomIn,
    Tag,
    FileText,
    ShieldCheck,
} from 'lucide-react';

type ReportCategory =
    | 'wrong_cycle'
    | 'fake_notice'
    | 'spam_post'
    | 'counter_closed'
    | 'app_glitch'
    | 'suggestion';

interface CategoryOption {
    id: ReportCategory;
    label: string;
    sublabel: string;
    icon: typeof Bug;
    color: string;
    border: string;
    bg: string;
}

const CATEGORIES: CategoryOption[] = [
    {
        id: 'wrong_cycle',
        label: 'Wrong Cycle / Card',
        sublabel: 'Fix assigned cycle or tag #',
        icon: Repeat,
        color: 'text-amber-400',
        border: 'border-amber-500/40',
        bg: 'bg-amber-500/10',
    },
    {
        id: 'fake_notice',
        label: 'Fake Notice',
        sublabel: 'Prank or wrong notice in app',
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
        sublabel: 'Locked during open hours',
        icon: Clock,
        color: 'text-fuchsia-400',
        border: 'border-fuchsia-500/40',
        bg: 'bg-fuchsia-500/10',
    },
    {
        id: 'app_glitch',
        label: 'App Bug / Glitch',
        sublabel: 'Crash, upload stuck, broken',
        icon: Bug,
        color: 'text-emerald-400',
        border: 'border-emerald-500/40',
        bg: 'bg-emerald-500/10',
    },
    {
        id: 'suggestion',
        label: 'Suggestion',
        sublabel: 'New feature or app idea',
        icon: Lightbulb,
        color: 'text-amber-300',
        border: 'border-amber-400/40',
        bg: 'bg-amber-400/10',
    },
];

const STATUS_CONFIG: Record<string, { label: string; dot: string; pill: string; step: number }> = {
    open: {
        label: 'Open Ticket',
        dot: 'bg-amber-400',
        pill: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
        step: 1,
    },
    in_review: {
        label: 'In Review',
        dot: 'bg-sky-400 animate-pulse',
        pill: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
        step: 2,
    },
    in_progress: {
        label: 'In Review',
        dot: 'bg-sky-400 animate-pulse',
        pill: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
        step: 2,
    },
    resolved: {
        label: 'Resolved',
        dot: 'bg-emerald-400',
        pill: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
        step: 3,
    },
    pending: {
        label: 'Pending',
        dot: 'bg-amber-400',
        pill: 'bg-amber-500/15 border-amber-500/30 text-amber-300',
        step: 1,
    },
    rejected: {
        label: 'Closed',
        dot: 'bg-rose-400',
        pill: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
        step: 3,
    },
};

interface ReportItem {
    id: string;
    ticket_id?: string;
    category: ReportCategory;
    title?: string;
    subject?: string;
    description: string;
    incident_date?: string;
    image_url?: string;
    image_urls?: string[];
    status: 'open' | 'in_review' | 'in_progress' | 'resolved' | 'pending' | 'rejected';
    admin_response?: string | null;
    created_at: string;
}

function getDeviceInfo(): string {
    try {
        const ua = navigator.userAgent;
        const isIOS = /iPhone|iPad|iPod/i.test(ua);
        const isAndroid = /Android/i.test(ua);
        const isSafari = /Safari/i.test(ua) && !/Chrome/i.test(ua);
        const isChrome = /Chrome/i.test(ua);
        const isFirefox = /Firefox/i.test(ua);
        const isPWA = window.matchMedia('(display-mode: standalone)').matches;
        const os = isIOS ? 'iOS' : isAndroid ? 'Android' : 'Desktop';
        const browser = isSafari ? 'Safari' : isChrome ? 'Chrome' : isFirefox ? 'Firefox' : 'Browser';
        const mode = isPWA ? 'PWA' : 'Web';
        return os + ' ' + browser + ' • ' + mode;
    } catch {
        return 'Unknown Device';
    }
}

async function compressImage(file: File, maxDim = 1200, quality = 0.8): Promise<Blob | File> {
    if (file.size < 500 * 1024) {
        return file;
    }

    return new Promise((resolve) => {
        let objectUrl = '';
        try {
            objectUrl = URL.createObjectURL(file);
        } catch {
            return resolve(file);
        }

        const img = new Image();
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
                canvas.toBlob(
                    (blob) => (blob ? resolve(blob) : resolve(file)),
                    'image/jpeg',
                    quality
                );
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

export default function ReportPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [studentName, setStudentName] = useState('');
    const [laundryNumber, setLaundryNumber] = useState('');
    const [cycle, setCycle] = useState('');
    const [cardImageUrl, setCardImageUrl] = useState<string | null>(null);

    const [activeTab, setActiveTab] = useState<'create' | 'history'>('create');
    const [reports, setReports] = useState<ReportItem[]>([]);

    const [lastSeenReportsAt, setLastSeenReportsAt] = useState<number>(() => {
        if (typeof window !== 'undefined') {
            return Number(localStorage.getItem('last_seen_reports_at') || '0');
        }
        return 0;
    });

    const hasUnreadResponse =
        activeTab !== 'history' &&
        reports.some(
            (r) => r.admin_response && new Date(r.created_at).getTime() > lastSeenReportsAt
        );

    const [zoomedImage, setZoomedImage] = useState<string | null>(null);

    const [category, setCategory] = useState<ReportCategory>(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const typeParam = params.get('type');
            if (typeParam === 'notice' || params.get('notice_id')) return 'fake_notice';
            const catParam = params.get('category') as ReportCategory | null;
            if (catParam && CATEGORIES.some((c) => c.id === catParam)) {
                return catParam;
            }
        }
        return 'wrong_cycle';
    });

    const [title, setTitle] = useState<string>(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const noticeTitle = params.get('notice_title');
            if (noticeTitle) {
                return `Fake Notice: ${decodeURIComponent(noticeTitle)}`.slice(0, 60);
            }
        }
        return '';
    });

    const [description, setDescription] = useState<string>(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const noticeTitle = params.get('notice_title');
            const noticeId = params.get('notice_id');
            if (noticeTitle) {
                return `Reporting incorrect or fake flash notice: "${decodeURIComponent(noticeTitle)}"\nNotice ID: ${noticeId || 'N/A'}\n\nDetails / Reason: `;
            }
        }
        return '';
    });

    const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [selectedImages, setSelectedImages] = useState<File[]>([]);
    const [imagePreviews, setImagePreviews] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [submitSuccessTicket, setSubmitSuccessTicket] = useState<string | null>(null);

    const [reportedNoticeContext, setReportedNoticeContext] = useState<{ id: string; title: string } | null>(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const noticeId = params.get('notice_id');
            const noticeTitle = params.get('notice_title');
            if (noticeId || noticeTitle) {
                return { id: noticeId || '', title: noticeTitle ? decodeURIComponent(noticeTitle) : '' };
            }
        }
        return null;
    });

    const isSuggestion = category === 'suggestion';
    const isWrongCycle = category === 'wrong_cycle';

    const hasPhotoUpload = !isSuggestion;
    const hasDate = !isSuggestion;
    const hasDeviceInfo = category === 'app_glitch';

    const isTitleValid = title.trim().length >= 5;
    const isFormValid = isTitleValid;

    const fileInputRef = useRef<HTMLInputElement>(null);

    // 📝 Helper to log student activity to audit trail for live pulse on /admin
    const logActivity = async (
        eventType: string,
        activityDescription: string,
        meta: Record<string, unknown> = {}
    ) => {
        if (!userId) return;
        try {
            await supabase.from('activity_logs').insert({
                user_id: userId,
                actor_name: studentName || 'Student',
                event_type: eventType,
                description: activityDescription,
                meta,
            });
        } catch (err) {
            console.warn('Could not write activity log:', err);
        }
    };

    // Initial Data Fetch on mount
    useEffect(() => {
        let isMounted = true;

        async function initPage() {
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

                if (!isMounted) return;
                if (profile?.full_name) setStudentName(profile.full_name);

                const { data: assign } = await supabase
                    .from('laundry_assignments')
                    .select('laundry_number, cycle_days, card_image_url')
                    .eq('user_id', user.id)
                    .eq('status', 'active')
                    .maybeSingle();

                if (!isMounted) return;
                if (assign) {
                    setLaundryNumber(assign.laundry_number || '');
                    setCycle(assign.cycle_days || '');
                    if (assign.card_image_url) setCardImageUrl(assign.card_image_url);
                }

                const { data: reportsData } = await supabase
                    .from('reports')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false });

                if (!isMounted) return;
                if (reportsData) setReports(reportsData as ReportItem[]);
            } catch (err) {
                console.error('Error loading report page:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void initPage();

        return () => {
            isMounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router]);

    // Manual Refresh Trigger
    const handleManualRefresh = async () => {
        if (!userId) return;
        try {
            setRefreshing(true);
            const { data: reportsData } = await supabase
                .from('reports')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false });

            if (reportsData) setReports(reportsData as ReportItem[]);
        } catch (err) {
            console.error('Manual refresh error:', err);
        } finally {
            setRefreshing(false);
        }
    };

    // ⚡ Realtime Channel: Listen for Admin Status Changes & Replies live
    useEffect(() => {
        if (!userId) return;

        const channel = supabase
            .channel(`student_tickets_${userId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'reports',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    if (payload.eventType === 'UPDATE') {
                        const updated = payload.new as ReportItem;
                        setReports((prev) =>
                            prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                        );
                    } else if (payload.eventType === 'INSERT') {
                        const inserted = payload.new as ReportItem;
                        setReports((prev) => {
                            if (prev.some((r) => r.id === inserted.id)) return prev;
                            return [inserted, ...prev];
                        });
                    } else if (payload.eventType === 'DELETE') {
                        const deleted = payload.old as { id: string };
                        setReports((prev) => prev.filter((r) => r.id !== deleted.id));
                    }
                }
            )
            .subscribe();

        return () => {
            void supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    const handleOpenHistoryTab = () => {
        setActiveTab('history');
        const now = Date.now();
        setLastSeenReportsAt(now);
        try {
            localStorage.setItem('last_seen_reports_at', now.toString());
        } catch {
            // localStorage unavailable
        }
    };

    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const combined = [...selectedImages, ...files].slice(0, 2);
        setSelectedImages(combined);
        setImagePreviews(combined.map((f) => URL.createObjectURL(f)));
        e.target.value = '';
    };

    const removeImage = (index: number) => {
        const next = selectedImages.filter((_, i) => i !== index);
        setSelectedImages(next);
        setImagePreviews(next.map((f) => URL.createObjectURL(f)));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId || !isFormValid) return;

        try {
            setSubmitting(true);

            const deviceTag = hasDeviceInfo ? getDeviceInfo() : null;
            let finalDescription = description.trim();
            if (deviceTag) {
                finalDescription = finalDescription
                    ? finalDescription + '\n\n[Device: ' + deviceTag + ']'
                    : '[Device: ' + deviceTag + ']';
            }

            const uploadedUrls: string[] = [];
            if (hasPhotoUpload && selectedImages.length > 0) {
                for (const file of selectedImages) {
                    try {
                        const compressed = await compressImage(file, 1200, 0.85);
                        const fileName = `${userId}/${Date.now()}_report_${Math.random().toString(36).substring(7)}.jpg`;
                        const { error: uploadError } = await supabase.storage
                            .from('report-images')
                            .upload(fileName, compressed, { contentType: 'image/jpeg' });
                        if (!uploadError) {
                            const { data } = supabase.storage.from('report-images').getPublicUrl(fileName);
                            if (data?.publicUrl) uploadedUrls.push(data.publicUrl);
                        } else {
                            console.warn('Image upload error:', uploadError);
                        }
                    } catch (imgErr) {
                        console.warn('Skipping problematic image:', imgErr);
                    }
                }
            }

            // Rich description with title included at top for legacy systems
            const richDescription = title.trim()
                ? `[${title.trim()}]\n\n${finalDescription || 'No additional details provided.'}`
                : finalDescription;

            const reportPayload: Record<string, string | null> = {
                user_id: userId,
                category,
                subject: title.trim(),
                title: title.trim(),
                description: richDescription,
                status: 'open',
            };

            if (studentName) reportPayload.student_name = studentName;
            if (laundryNumber) reportPayload.laundry_number = laundryNumber;
            if (cycle) reportPayload.cycle = cycle;
            if (hasDate) reportPayload.incident_date = incidentDate;
            if (uploadedUrls.length > 0) {
                reportPayload.image_url = uploadedUrls[0];
                (reportPayload as Record<string, unknown>).image_urls = uploadedUrls;
            }

            let { data: newReport, error: insertError } = await supabase
                .from('reports')
                .insert(reportPayload)
                .select()
                .maybeSingle();

            // Resilient fallback: If database schema lacks new columns
            if (insertError && insertError.message?.includes('column')) {
                console.warn('Retrying with standard base columns:', insertError.message);
                const basePayload = {
                    user_id: userId,
                    category,
                    subject: title.trim(),
                    description: richDescription,
                    image_url: uploadedUrls.join(','),
                    status: 'open',
                };
                const retry = await supabase.from('reports').insert(basePayload).select().maybeSingle();
                newReport = retry.data;
                insertError = retry.error;
            }

            if (insertError) {
                console.error('Supabase reports insert error:', insertError);
                throw insertError;
            }

            const assignedTicketId = newReport?.ticket_id || 'REP-' + Math.floor(1000 + Math.random() * 9000);

            if (newReport) {
                setReports((prev) => [newReport as ReportItem, ...prev]);
                setSubmitSuccessTicket(assignedTicketId);
            } else {
                setSubmitSuccessTicket(assignedTicketId);
            }

            // 📝 Log student activity to audit trail for live pulse on /admin
            const isIdea = category === 'suggestion';
            const logEventType = isIdea ? 'suggestion_submitted' : 'report_submitted';
            const logDescription = isIdea
                ? `Submitted Suggestion: "${title.trim()}"`
                : `Filed Support Ticket #${assignedTicketId}: "${title.trim()}" (${category})`;

            await logActivity(logEventType, logDescription, {
                category,
                title: title.trim(),
                ticket_id: assignedTicketId,
                incident_date: hasDate ? incidentDate : null,
                has_images: uploadedUrls.length > 0,
                images_count: uploadedUrls.length,
            });

            setTitle('');
            setDescription('');
            setIncidentDate(new Date().toISOString().split('T')[0]);
            setSelectedImages([]);
            setImagePreviews([]);
            setReportedNoticeContext(null);
        } catch (err: unknown) {
            console.error('Submit report full error:', err);
            let errorMsg = 'Could not submit report.';
            if (typeof err === 'object' && err !== null) {
                const errorObj = err as Record<string, unknown>;
                if (typeof errorObj.message === 'string') {
                    errorMsg = errorObj.message;
                } else if (typeof errorObj.error_description === 'string') {
                    errorMsg = errorObj.error_description;
                } else if (typeof errorObj.details === 'string') {
                    errorMsg = errorObj.details;
                } else {
                    errorMsg = JSON.stringify(err);
                }
            } else if (typeof err === 'string') {
                errorMsg = err;
            }
            alert(`Submit Failed: ${errorMsg}`);
        } finally {
            setSubmitting(false);
        }
    };

    const handleWhatsAppEscalate = (ticketId?: string, repTitle?: string) => {
        const text = ticketId
            ? `*JIIT Hostel Laundry — Ticket Escalation*\n\n` +
            `• *Ticket ID:* #${ticketId}\n` +
            `• *Issue:* ${repTitle || 'App Issue'}\n` +
            `• *Laundry Tag:* #${laundryNumber || 'N/A'}\n\n` +
            `Please check this when possible.`
            : `*JIIT Hostel Laundry — Support Request*\n\n` +
            `• *Laundry Tag:* #${laundryNumber || 'N/A'}\n` +
            `• *Issue:* `;
        window.open('https://wa.me/918586992630?text=' + encodeURIComponent(text), '_blank');
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading Support Desk...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 pb-24 relative overflow-x-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[300px] bg-gradient-to-b from-amber-500/12 via-orange-500/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

            <div className="max-w-md w-full mx-auto space-y-4 relative z-10">

                {/* Header with Back Button, Center Title, and Top-Right Refresh Button */}
                <header className="flex items-center justify-between pb-1">
                    <button
                        onClick={() => router.back()}
                        className="w-9 h-9 rounded-xl glass-panel border border-white/10 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                        title="Back"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white tracking-wide flex items-center gap-1.5 justify-center">
                            <ShieldAlert className="w-4 h-4 text-amber-400" />
                            Help & Feedback Desk
                        </h1>
                        <p className="text-[10px] text-[#94A3B8] font-mono">STUDENT APP SUPPORT</p>
                    </div>
                    {/* Top Right Refresh Button */}
                    <button
                        type="button"
                        onClick={() => void handleManualRefresh()}
                        disabled={refreshing}
                        className="w-9 h-9 rounded-xl glass-panel border border-white/10 flex items-center justify-center text-white/80 hover:text-white hover:border-amber-400/40 active:scale-95 transition cursor-pointer disabled:opacity-50"
                        title="Refresh ticket status"
                    >
                        <RefreshCw className={`w-4 h-4 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                    </button>
                </header>

                {/* WhatsApp Banner */}
                <div className="rounded-2xl p-3.5 bg-gradient-to-r from-emerald-950/40 via-emerald-900/20 to-transparent border border-emerald-500/30 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
                            <MessageSquare className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">Need Immediate Help?</p>
                            <p className="text-[10px] text-emerald-300/80 truncate">Direct WhatsApp to App Admin</p>
                        </div>
                    </div>
                    <button
                        onClick={() => handleWhatsAppEscalate()}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs flex items-center gap-1 transition active:scale-95 shrink-0 cursor-pointer"
                    >
                        <span>Chat</span>
                        <ExternalLink className="w-3 h-3" />
                    </button>
                </div>

                {/* Tabs */}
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
                        onClick={handleOpenHistoryTab}
                        className={`py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 relative ${activeTab === 'history'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-md'
                            : 'text-[#94A3B8] hover:text-white'
                            }`}
                    >
                        <span>My Tickets</span>
                        {reports.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-black/40 text-white">
                                {reports.length}
                            </span>
                        )}
                        {hasUnreadResponse && (
                            <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border border-[#070B0E]"></span>
                            </span>
                        )}
                    </button>
                </div>

                {/* ====== TAB 1: FILE A REPORT ====== */}
                {activeTab === 'create' && (
                    <div className="glass-panel rounded-3xl p-5 border border-white/10 space-y-4">
                        {submitSuccessTicket ? (
                            /* Success State */
                            <div className="py-8 text-center space-y-3 animate-in zoom-in-95 duration-200">
                                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16,185,129,0.3)]">
                                    <CheckCircle2 className="w-8 h-8" />
                                </div>
                                <div className="space-y-1">
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[11px] font-extrabold border border-amber-500/30">
                                        #{submitSuccessTicket}
                                    </span>
                                    <h3 className="text-base font-extrabold text-white pt-1">
                                        {isSuggestion ? 'Suggestion Sent!' : 'Ticket Logged Successfully'}
                                    </h3>
                                    <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                        {isSuggestion
                                            ? 'Thanks for helping improve the app! Your idea has been sent to the developer.'
                                            : 'Your ticket has been dispatched to the Admin Desk. You will be notified when it is reviewed.'}
                                    </p>
                                </div>
                                <div className="pt-2 flex flex-col gap-2">
                                    {!isSuggestion && (
                                        <button
                                            onClick={() => handleWhatsAppEscalate(submitSuccessTicket, title)}
                                            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-98 transition cursor-pointer"
                                        >
                                            <MessageSquare className="w-4 h-4 fill-current" />
                                            <span>Message Admin on WhatsApp</span>
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                    <button
                                        onClick={handleOpenHistoryTab}
                                        className="w-full py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white font-semibold text-xs hover:bg-white/10 transition cursor-pointer"
                                    >
                                        Track in My Tickets →
                                    </button>
                                </div>
                            </div>
                        ) : (
                            /* Form */
                            <form onSubmit={handleSubmit} className="space-y-4">

                                {/* Notice Reporting Context Banner */}
                                {reportedNoticeContext && (
                                    <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start justify-between gap-2.5 animate-in fade-in">
                                        <div className="flex items-start gap-2 min-w-0">
                                            <Flag className="w-4 h-4 text-rose-400 shrink-0 mt-0.5 fill-rose-500/30" />
                                            <div className="min-w-0">
                                                <p className="text-[10px] font-mono text-rose-400 font-bold uppercase">
                                                    Reporting Notice
                                                </p>
                                                <p className="text-xs font-bold text-white truncate">
                                                    &quot;{reportedNoticeContext.title}&quot;
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setReportedNoticeContext(null);
                                                setTitle('');
                                                setDescription('');
                                            }}
                                            className="text-white/40 hover:text-white p-1 rounded-lg transition shrink-0"
                                            title="Clear notice context"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                )}

                                {/* Category Grid */}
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
                                                    className={`p-3 rounded-2xl border text-left transition flex flex-col justify-start gap-1.5 cursor-pointer ${isSelected
                                                        ? cat.bg + ' ' + cat.border + ' ring-1 ring-amber-400/50 shadow-md'
                                                        : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-2 w-full min-w-0">
                                                        <Icon className={'w-4 h-4 shrink-0 ' + cat.color} />
                                                        <span className="text-xs font-bold text-white leading-tight">
                                                            {cat.label}
                                                        </span>
                                                        {isSelected && (
                                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-auto shrink-0 animate-pulse" />
                                                        )}
                                                    </div>
                                                    <p className="text-[10px] text-[#94A3B8] leading-snug">
                                                        {cat.sublabel}
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Wrong Cycle: show current assignment card */}
                                {isWrongCycle && (
                                    <div className="p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2">
                                        <p className="text-[10px] font-mono text-amber-400 font-bold uppercase">
                                            Your Current Laundry Assignment
                                        </p>
                                        <div className="flex items-center gap-3">
                                            <div className="space-y-0.5">
                                                <p className="text-xs text-[#94A3B8]">
                                                    Laundry Tag:{' '}
                                                    <span className="font-bold text-amber-400 font-mono">
                                                        {laundryNumber ? '#' + laundryNumber : 'Not assigned'}
                                                    </span>
                                                </p>
                                                <p className="text-xs text-[#94A3B8]">
                                                    Cycle:{' '}
                                                    <span className="font-bold text-white">
                                                        {cycle === 'mon_thu'
                                                            ? 'Monday & Thursday'
                                                            : cycle === 'tue_fri'
                                                                ? 'Tuesday & Friday'
                                                                : cycle === 'wed_sat'
                                                                    ? 'Wednesday & Saturday'
                                                                    : cycle || 'Not assigned'}
                                                    </span>
                                                </p>
                                            </div>
                                            {cardImageUrl && (
                                                <a
                                                    href={cardImageUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="ml-auto w-16 h-16 rounded-xl overflow-hidden border border-amber-500/30 bg-black/40 hover:opacity-80 transition shrink-0"
                                                >
                                                    <img
                                                        src={cardImageUrl}
                                                        alt="Your Laundry Card"
                                                        className="w-full h-full object-cover"
                                                    />
                                                </a>
                                            )}
                                            {!cardImageUrl && (
                                                <div className="ml-auto w-16 h-16 rounded-xl border border-amber-500/20 bg-white/[0.03] flex items-center justify-center shrink-0">
                                                    <CreditCard className="w-6 h-6 text-amber-500/40" />
                                                </div>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-[#94A3B8]">
                                            State the correct number or cycle you want to be assigned.
                                            Admin will verify and update it.
                                        </p>
                                    </div>
                                )}

                                {/* Title with mandatory star */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <label className="font-bold text-white flex items-center gap-1.5">
                                            <span>{isSuggestion ? 'Suggestion Summary' : 'Title / Summary'}</span>
                                            <span className="text-amber-400 font-bold">*</span>
                                            <span className="text-[10px] font-mono text-[#94A3B8]">
                                                (Min 5 characters)
                                            </span>
                                        </label>
                                        <span className={`text-[10px] font-mono font-bold ${isTitleValid ? 'text-emerald-400' : 'text-amber-400'}`}>
                                            {title.length}/60
                                        </span>
                                    </div>
                                    <input
                                        type="text"
                                        maxLength={60}
                                        required
                                        placeholder={
                                            isWrongCycle
                                                ? 'e.g. I selected wrong cycle, correct is Tue/Fri'
                                                : isSuggestion
                                                    ? 'e.g. Add notification sound for cycle reminders'
                                                    : category === 'fake_notice'
                                                        ? 'e.g. Notice about holiday counter is a prank'
                                                        : category === 'spam_post'
                                                            ? 'e.g. Fake lost item posted with random image'
                                                            : category === 'counter_closed'
                                                                ? 'e.g. App shows counter open but it was locked'
                                                                : 'e.g. Slip upload stuck at 99% on Safari'
                                        }
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-amber-400 transition"
                                    />
                                </div>

                                {/* Date of Incident */}
                                {hasDate && (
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

                                {/* Description - OPTIONAL */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <label className="font-bold text-white">
                                            {isSuggestion ? 'Explain Your Idea' : 'Detailed Description'}
                                            <span className="text-[10px] font-normal text-[#94A3B8] ml-1.5">(Optional)</span>
                                        </label>
                                        <span className="text-[10px] font-mono text-[#94A3B8]">{description.length}/350</span>
                                    </div>
                                    <textarea
                                        rows={3}
                                        maxLength={350}
                                        placeholder={
                                            isWrongCycle
                                                ? 'e.g. My physical laundry card says Tue/Fri but the app assigned Mon/Thu. Please correct to Tue/Fri.'
                                                : isSuggestion
                                                    ? 'Share your idea or what would make the app better...'
                                                    : category === 'fake_notice'
                                                        ? 'Describe which notice is fake, who posted it, and what the correct info is...'
                                                        : category === 'spam_post'
                                                            ? 'Describe the spam post, what item it claims, and why it looks fake...'
                                                            : category === 'counter_closed'
                                                                ? 'What time did you go? Was the counter door locked? Was staff absent?'
                                                                : 'Describe what happened, what you tapped, and what the app showed...'
                                        }
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white placeholder-white/30 text-xs focus:outline-none focus:border-amber-400 transition resize-none leading-relaxed"
                                    />
                                </div>

                                {/* Device info notice */}
                                {hasDeviceInfo && (
                                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.02] border border-white/5">
                                        <Smartphone className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                                        <p className="text-[10px] text-[#94A3B8]">
                                            Your device & browser info will be auto-attached to help diagnose the issue.
                                        </p>
                                    </div>
                                )}

                                {/* Photo Evidence Upload */}
                                {hasPhotoUpload && (
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-xs">
                                            <label className="font-bold text-white flex items-center gap-1.5">
                                                <Camera className="w-3.5 h-3.5 text-amber-400" />
                                                Screenshot / Evidence (Optional)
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
                                                <div
                                                    key={idx}
                                                    className="relative h-28 rounded-xl overflow-hidden border border-white/20 bg-black/40 group"
                                                >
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

                                {/* Submit Button */}
                                <button
                                    type="submit"
                                    disabled={!isFormValid || submitting}
                                    className={`w-full py-3.5 rounded-2xl font-black text-xs tracking-wide flex items-center justify-center gap-2 transition ${!isFormValid || submitting
                                        ? 'bg-white/[0.04] border border-white/10 text-white/30 cursor-not-allowed shadow-none'
                                        : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:shadow-[0_0_25px_rgba(245,158,11,0.5)] active:scale-98 cursor-pointer'
                                        }`}
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>{isSuggestion ? 'Submitting Suggestion...' : 'Submitting Ticket...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-4 h-4" />
                                            <span>{isSuggestion ? 'Submit Suggestion' : 'Submit Ticket'}</span>
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </div>
                )}

                {/* ====== TAB 2: MY TICKETS ====== */}
                {activeTab === 'history' && (
                    <div className="space-y-3">
                        {/* Sub-header */}
                        <div className="flex items-center justify-between px-1 text-xs">
                            <span className="text-[#94A3B8] font-mono text-[11px]">
                                Tracking {reports.length} {reports.length === 1 ? 'ticket' : 'tickets'}
                            </span>
                            <button
                                onClick={() => void handleManualRefresh()}
                                disabled={refreshing}
                                className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 font-mono text-[11px] font-semibold transition active:scale-95 disabled:opacity-50 cursor-pointer"
                            >
                                <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                                <span>{refreshing ? 'Syncing...' : 'Sync Status'}</span>
                            </button>
                        </div>

                        {reports.length === 0 ? (
                            <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-2">
                                <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <h3 className="text-sm font-bold text-white">No Tickets Yet</h3>
                                <p className="text-xs text-[#94A3B8]">
                                    You have not filed any support tickets yet. Use &quot;File a Report&quot; if you face an app issue.
                                </p>
                            </div>
                        ) : (
                            reports.map((rep) => {
                                const matchedCat = CATEGORIES.find((c) => c.id === rep.category) || CATEGORIES[0];
                                const CatIcon = matchedCat.icon;
                                const statusInfo = STATUS_CONFIG[rep.status] || STATUS_CONFIG.open;

                                const rawDesc = rep.description || '';
                                const cleanDescription = rawDesc.startsWith('[') && rawDesc.includes(']')
                                    ? rawDesc.substring(rawDesc.indexOf(']') + 1).replace(/^(\r\n|\n)+/, '').trim()
                                    : rawDesc;

                                const finalDesc = cleanDescription.includes('\n\n[Device:')
                                    ? cleanDescription.split('\n\n[Device:')[0].trim()
                                    : cleanDescription.replace(/\[Device:[^\]]*\]/g, '').trim();

                                const displayTitle = rep.subject || rep.title || (
                                    rawDesc.startsWith('[') && rawDesc.includes(']')
                                        ? rawDesc.substring(1, rawDesc.indexOf(']')).trim()
                                        : ''
                                );

                                const images = (
                                    rep.image_urls && rep.image_urls.length > 0
                                        ? rep.image_urls
                                        : rep.image_url
                                            ? [rep.image_url]
                                            : []
                                ).filter(Boolean);

                                return (
                                    <div
                                        key={rep.id}
                                        className="glass-panel rounded-3xl p-4 sm:p-5 border border-white/10 space-y-3.5 shadow-xl transition hover:border-white/20"
                                    >
                                        {/* Card Top: Category Icon + Title + Status Badge */}
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className={'p-1.5 rounded-xl shrink-0 ' + matchedCat.bg + ' border ' + matchedCat.border}>
                                                    <CatIcon className={'w-4 h-4 ' + matchedCat.color} />
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="text-[10px] font-mono uppercase font-bold text-[#94A3B8] block">
                                                        {matchedCat.label}
                                                    </span>
                                                    {rep.ticket_id && (
                                                        <span className="text-[11px] font-mono text-amber-300 font-bold">
                                                            #{rep.ticket_id}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Status Badge */}
                                            <span className={'px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border flex items-center gap-1.5 shrink-0 ' + statusInfo.pill}>
                                                <span className={'w-1.5 h-1.5 rounded-full ' + statusInfo.dot} />
                                                <span>{statusInfo.label}</span>
                                            </span>
                                        </div>

                                        {/* 3-Step Lifecycle Visual Indicator */}
                                        <div className="p-2.5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1.5">
                                            <div className="flex items-center justify-between text-[10px] font-mono">
                                                <span className={statusInfo.step >= 1 ? 'text-amber-400 font-bold' : 'text-white/30'}>
                                                    1. Submitted
                                                </span>
                                                <span className={statusInfo.step >= 2 ? 'text-sky-400 font-bold' : 'text-white/30'}>
                                                    2. In Review
                                                </span>
                                                <span className={statusInfo.step >= 3 ? 'text-emerald-400 font-bold' : 'text-white/30'}>
                                                    3. Resolved ✓
                                                </span>
                                            </div>
                                            <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden flex">
                                                <div className={`h-full transition-all duration-500 ${statusInfo.step === 1
                                                    ? 'w-1/3 bg-amber-400'
                                                    : statusInfo.step === 2
                                                        ? 'w-2/3 bg-sky-400'
                                                        : 'w-full bg-emerald-400'
                                                    }`} />
                                            </div>
                                        </div>

                                        {/* Distinct Ticket Title Box */}
                                        {displayTitle && (
                                            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                                                <div className="flex items-center gap-1.5 text-amber-400">
                                                    <Tag className="w-3 h-3" />
                                                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider">
                                                        Ticket Title / Subject
                                                    </span>
                                                </div>
                                                <h4 className="text-sm font-extrabold text-white leading-snug">
                                                    {displayTitle}
                                                </h4>
                                            </div>
                                        )}

                                        {/* Distinct Detailed Description Box */}
                                        {finalDesc && (
                                            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1">
                                                <div className="flex items-center gap-1.5 text-[#94A3B8]">
                                                    <FileText className="w-3 h-3" />
                                                    <span className="text-[10px] font-mono uppercase font-bold tracking-wider">
                                                        Issue Description
                                                    </span>
                                                </div>
                                                <p className="text-xs text-white/90 leading-relaxed whitespace-pre-wrap">
                                                    {finalDesc}
                                                </p>
                                            </div>
                                        )}

                                        {/* Attached Evidence Thumbnails with Zoom */}
                                        {images.length > 0 && (
                                            <div className="space-y-1.5">
                                                <span className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold block">
                                                    Attached Evidence ({images.length} {images.length === 1 ? 'photo' : 'photos'}):
                                                </span>
                                                <div className="flex gap-2">
                                                    {images.map((url, i) => (
                                                        <div
                                                            key={i}
                                                            onClick={() => setZoomedImage(url)}
                                                            className="relative w-20 h-20 rounded-2xl overflow-hidden border border-white/20 bg-black/40 hover:opacity-90 transition cursor-pointer group"
                                                        >
                                                            <img
                                                                src={url}
                                                                alt={`Proof ${i + 1}`}
                                                                className="w-full h-full object-cover group-hover:scale-105 transition"
                                                            />
                                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition">
                                                                <ZoomIn className="w-4 h-4" />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Official Admin Response Box */}
                                        {rep.admin_response ? (
                                            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-teal-950/40 via-emerald-950/20 to-transparent border border-teal-500/30 space-y-1.5 shadow-[0_0_15px_rgba(45,212,191,0.08)]">
                                                <div className="flex items-center justify-between">
                                                    <p className="text-[10px] font-mono text-teal-300 font-bold uppercase flex items-center gap-1.5">
                                                        <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                                                        <span>Official Admin Response</span>
                                                    </p>
                                                    {rep.status === 'resolved' && (
                                                        <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                                            ✓ Resolved
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-white/95 italic leading-relaxed pl-1 border-l-2 border-teal-500/50">
                                                    &quot;{rep.admin_response}&quot;
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-[11px] text-[#94A3B8] flex items-center gap-2">
                                                <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                                <span>Awaiting admin review. You will receive an in-app alert when resolved.</span>
                                            </div>
                                        )}

                                        {/* Footer: Date & WhatsApp Button */}
                                        <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-[10px] text-[#94A3B8] font-mono">
                                            <div className="flex items-center gap-1.5">
                                                <Calendar className="w-3 h-3 text-[#94A3B8]" />
                                                <span>Filed: {new Date(rep.created_at).toLocaleDateString()}</span>
                                            </div>
                                            {rep.category !== 'suggestion' && (
                                                <button
                                                    onClick={() => handleWhatsAppEscalate(rep.ticket_id, displayTitle || rep.title)}
                                                    className="px-2.5 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-semibold flex items-center gap-1 transition cursor-pointer"
                                                >
                                                    <MessageSquare className="w-3 h-3" />
                                                    <span>WhatsApp Admin</span>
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

            {/* ====== IMAGE ZOOM MODAL ====== */}
            {zoomedImage && (
                <div
                    onClick={() => setZoomedImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer animate-in fade-in"
                >
                    <div className="relative max-w-sm max-h-[85vh]">
                        <img
                            src={zoomedImage}
                            alt="Zoomed Evidence"
                            className="max-h-[80vh] w-auto rounded-2xl object-contain border border-white/20 shadow-2xl"
                        />
                        <button
                            type="button"
                            onClick={() => setZoomedImage(null)}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black transition"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}