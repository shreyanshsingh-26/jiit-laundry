/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
    ShieldAlert,
    RefreshCw,
    MessageSquare,
    CheckCircle2,
    Trash2,
    ZoomIn,
    X,
    Megaphone,
    Loader2,
    Phone,
    Clock,
    CreditCard,
    Bug,
    UserCheck,
    HelpCircle,
    ArrowUpRight,
    Sparkles,
    ThumbsUp,
    User,
    Tag,
    FileText,
    AlertCircle,
    Repeat,
    Lightbulb,
    Users,
    Layers,
} from 'lucide-react';

interface ReportItem {
    id: string;
    user_id: string;
    category: string;
    subject?: string;
    title?: string;
    description: string;
    incident_date?: string;
    image_url: string | null;
    image_urls?: string[];
    status: 'open' | 'in_review' | 'resolved';
    admin_response: string | null;
    created_at: string;
    studentName?: string;
    studentEmail?: string;
    studentPhone?: string;
}

interface AnnouncementItem {
    id: string;
    title: string;
    message: string | null;
    is_urgent: boolean;
    author_name: string;
    created_by: string;
    upvotes_count: number;
    upvoters?: string[];
    created_at: string;
    expires_at: string;
}

interface UpvoterInfo {
    name: string;
    laundry_number: string;
    cycle: string;
}

// App-focused categories
const APP_CATEGORY_STYLES: Record<string, { label: string; bg: string; text: string; border: string; icon: typeof Bug }> = {
    wrong_cycle: {
        label: 'Wrong Cycle / Card',
        bg: 'bg-amber-500/15',
        text: 'text-amber-400',
        border: 'border-amber-500/30',
        icon: Repeat,
    },
    fake_notice: {
        label: 'Fake Notice',
        bg: 'bg-rose-500/15',
        text: 'text-rose-400',
        border: 'border-rose-500/30',
        icon: ShieldAlert,
    },
    spam_post: {
        label: 'Spam / Abuse',
        bg: 'bg-red-500/15',
        text: 'text-red-400',
        border: 'border-red-500/30',
        icon: ShieldAlert,
    },
    counter_closed: {
        label: 'Counter Closed Early',
        bg: 'bg-orange-500/15',
        text: 'text-orange-400',
        border: 'border-orange-500/30',
        icon: Clock,
    },
    app_glitch: {
        label: 'App Bug / Glitch',
        bg: 'bg-violet-500/15',
        text: 'text-violet-400',
        border: 'border-violet-500/30',
        icon: Bug,
    },
    suggestion: {
        label: 'Suggestion / Feedback',
        bg: 'bg-emerald-500/15',
        text: 'text-emerald-400',
        border: 'border-emerald-500/30',
        icon: Lightbulb,
    },
    card_clash: {
        label: 'Card Clash / Dispute',
        bg: 'bg-rose-500/15',
        text: 'text-rose-400',
        border: 'border-rose-500/30',
        icon: CreditCard,
    },
    bug_report: {
        label: 'App Bug / Glitch',
        bg: 'bg-amber-500/15',
        text: 'text-amber-400',
        border: 'border-amber-500/30',
        icon: Bug,
    },
    account_issue: {
        label: 'Account / Auth Issue',
        bg: 'bg-violet-500/15',
        text: 'text-violet-400',
        border: 'border-violet-500/30',
        icon: UserCheck,
    },
    general: {
        label: 'Feature / App Query',
        bg: 'bg-sky-500/15',
        text: 'text-sky-400',
        border: 'border-sky-500/30',
        icon: HelpCircle,
    },
};

// Real app-specific quick responses
interface CannedReplyGroup {
    group: string;
    items: { title: string; text: string }[];
}

const CANNED_REPLY_GROUPS: CannedReplyGroup[] = [
    {
        group: '🪪 Card & Cycle',
        items: [
            {
                title: 'Send Card Photo',
                text: 'Please upload a clear photo of your physical card or WhatsApp/email it to me so we can verify ownership.',
            },
            {
                title: 'Proof Verified',
                text: 'Your physical card proof has been verified! Your laundry card has been assigned to your profile.',
            },
            {
                title: 'Card Unlinked',
                text: 'Your card number has been unlinked and freed up. Please refresh and retry onboarding now.',
            },
            {
                title: 'Duplicate Warning',
                text: 'This number is already verified with physical card proof by another student. Please double check your card number or send photo of your laundry card.',
            },
            {
                title: 'Cycle Updated',
                text: 'Your laundry cycle has been updated to your requested schedule. It is now active on your dashboard.',
            },
            {
                title: 'Specify Target Cycle',
                text: 'Please mention which cycle you want to switch to: Cycle A (Mon & Thu), Cycle B (Tue & Fri), or Cycle C (Wed & Sat).',
            },
        ],
    },
    {
        group: '🐞 App Glitch & Auth',
        items: [
            {
                title: 'Clear Cache / PWA',
                text: 'Please clear your browser cache/cookies or reinstall the PWA to apply the latest updates.',
            },
            {
                title: 'Bug Patched',
                text: 'This app issue has been patched in the latest deployment. Please hard-refresh your browser.',
            },
            {
                title: 'Account Fixed',
                text: 'Your account session and permissions have been refreshed. Please sign in again.',
            },
        ],
    },
    {
        group: '🛡️ Community & Notice',
        items: [
            {
                title: 'Post Removed',
                text: 'The reported post/notice has been reviewed and removed for violating hostel community guidelines.',
            },
            {
                title: 'Feedback Noted',
                text: 'Thank you for your feedback! We have noted this suggestion for the upcoming app update.',
            },
            {
                title: 'Counter Status Updated',
                text: 'The live counter status has been updated on the admin desk.',
            },
        ],
    },
];

const CYCLE_LABELS: Record<string, string> = {
    mon_thu: 'Mon / Thu',
    tue_fri: 'Tue / Fri',
    wed_sat: 'Wed / Sat',
};

function getTodayCycleLabel(): string {
    const day = new Date().getDay();
    if (day === 1 || day === 4) return 'Mon & Thu Cycle';
    if (day === 2 || day === 5) return 'Tue & Fri Cycle';
    if (day === 3 || day === 6) return 'Wed & Sat Cycle';
    return 'Sunday (No regular cycle)';
}

export default function ModHelpdeskPage() {
    const supabase = useMemo(() => createClient(), []);
    const [activeTab, setActiveTab] = useState<'reports' | 'notices'>('reports');
    const [reports, setReports] = useState<ReportItem[]>([]);
    const [notices, setNotices] = useState<AnnouncementItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    // Filters
    const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_review' | 'resolved'>('all');
    const [noticeFilter, setNoticeFilter] = useState<'active' | 'expired' | 'all'>('active');

    // Selected Report for Details & Resolution Note
    const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
    const [replyNote, setReplyNote] = useState('');
    const [activeReplyGroup, setActiveReplyGroup] = useState<string>('🪪 Card & Cycle');
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [actionMsg, setActionMsg] = useState('');

    // Confirmation Modal for Admin status updates and resolution
    const [statusToConfirm, setStatusToConfirm] = useState<'open' | 'in_review' | 'resolved' | null>(null);

    // Zoom Image
    const [zoomedImage, setZoomedImage] = useState<string | null>(null);

    // Deleting Notice state
    const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);

    // Broadcast Notice Modal
    const [showCreateNoticeModal, setShowCreateNoticeModal] = useState(false);
    const [newNoticeTitle, setNewNoticeTitle] = useState('');
    const [newNoticeMessage, setNewNoticeMessage] = useState('');
    const [newNoticeUrgent, setNewNoticeUrgent] = useState(false);
    const [noticeAudience, setNoticeAudience] = useState<'all' | 'today_cycle'>('all');
    const [creatingNotice, setCreatingNotice] = useState(false);
    const [createNoticeError, setCreateNoticeError] = useState('');

    // Notice Detail Modal
    const [selectedNotice, setSelectedNotice] = useState<AnnouncementItem | null>(null);
    const [noticeUpvoters, setNoticeUpvoters] = useState<UpvoterInfo[]>([]);
    const [loadingUpvoters, setLoadingUpvoters] = useState(false);

    // Delete Confirmation
    const [confirmDeleteNotice, setConfirmDeleteNotice] = useState<AnnouncementItem | null>(null);

    const todayCycleText = getTodayCycleLabel();

    // Helper for audit trail logging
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
            console.error('Failed to log activity:', err);
        }
    };

    useEffect(() => {
        let isMounted = true;

        async function fetchHelpdeskData() {
            try {
                if (isMounted) setRefreshing(true);

                // 1. Fetch Reports
                const { data: reportsData, error: repErr } = await supabase
                    .from('reports')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (repErr) throw repErr;

                // 2. Fetch Profiles to attach student names and contacts
                const { data: profs } = await supabase
                    .from('profiles')
                    .select('id, full_name, email, whatsapp_number');

                const profMap = new Map<string, { name: string; email: string; phone: string }>();
                for (const p of (profs || []) as { id: string; full_name: string | null; email: string | null; whatsapp_number: string | null }[]) {
                    profMap.set(p.id, {
                        name: p.full_name || 'Student',
                        email: p.email || '',
                        phone: p.whatsapp_number || '',
                    });
                }

                const compiledReports: ReportItem[] = [];
                for (const r of (reportsData || []) as ReportItem[]) {
                    const prof = profMap.get(r.user_id);
                    compiledReports.push({
                        ...r,
                        studentName: prof?.name || 'Student',
                        studentEmail: prof?.email || '',
                        studentPhone: prof?.phone || '',
                    });
                }

                // 3. Fetch All Announcements
                const { data: noticesData } = await supabase
                    .from('announcements')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (isMounted) {
                    setReports(compiledReports);
                    setNotices((noticesData || []) as AnnouncementItem[]);
                }
            } catch (err) {
                console.error('Failed to load helpdesk data:', err);
            } finally {
                if (isMounted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        }

        void fetchHelpdeskData();

        return () => {
            isMounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refreshKey]);

    // Auto-open broadcast modal if navigated from Counter Desk with ?create=lot_delayed
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const create = params.get('create');
        if (create === 'lot_delayed') {
            window.history.replaceState({}, '', '/admin/helpdesk');
            setTimeout(() => {
                setActiveTab('notices');
                setNewNoticeTitle('Previous Lot Delayed');
                setNewNoticeMessage(
                    "All operations for all students resume tomorrow with the normal cycle working day-wise. Today's cycle students can collect their washed clothes lot tomorrow."
                );
                setNewNoticeUrgent(true);
                setNoticeAudience('today_cycle');
                setShowCreateNoticeModal(true);
            }, 0);
        }
    }, []);

    // Realtime Channel
    useEffect(() => {
        const channel = supabase
            .channel('admin_helpdesk_realtime')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'reports',
                },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        setRefreshKey((k) => k + 1);
                    } else if (payload.eventType === 'UPDATE') {
                        const updated = payload.new as ReportItem;
                        setReports((prev) =>
                            prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r))
                        );
                        setSelectedReport((prev) =>
                            prev && prev.id === updated.id ? { ...prev, ...updated } : prev
                        );
                    } else if (payload.eventType === 'DELETE') {
                        const deleted = payload.old as { id: string };
                        setReports((prev) => prev.filter((r) => r.id !== deleted.id));
                        setSelectedReport((prev) => (prev && prev.id === deleted.id ? null : prev));
                    }
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'announcements',
                },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        const newNotice = payload.new as AnnouncementItem;
                        setNotices((prev) => [newNotice, ...prev.filter((n) => n.id !== newNotice.id)]);
                    } else if (payload.eventType === 'DELETE') {
                        const deleted = payload.old as { id: string };
                        setNotices((prev) => prev.filter((n) => n.id !== deleted.id));
                    }
                }
            )
            .subscribe();

        return () => {
            void supabase.removeChannel(channel);
        };
    }, [supabase]);

    // Update Report Status & Admin Reply (Trigger 2: Admin Ticket Reply)
    async function handleUpdateReportStatus(newStatus: 'open' | 'in_review' | 'resolved') {
        if (!selectedReport) return;
        try {
            setUpdatingStatus(true);
            setActionMsg('');

            const updatePayload: { status: string; admin_response?: string } = {
                status: newStatus,
            };
            if (replyNote.trim()) {
                updatePayload.admin_response = replyNote.trim();
            }

            const { error } = await supabase
                .from('reports')
                .update(updatePayload)
                .eq('id', selectedReport.id);

            if (error) throw error;

            // Notify student via in-app bell notification
            await supabase.from('user_notifications').insert({
                user_id: selectedReport.user_id,
                title: `App Support: ${newStatus.replace('_', ' ').toUpperCase()}`,
                message: replyNote.trim()
                    ? `Admin note: "${replyNote.trim()}"`
                    : `Your report regarding "${selectedReport.category.replace('_', ' ')}" is now ${newStatus.replace('_', ' ')}.`,
                type: 'report_update',
            });

            // Trigger 2: Send Web Push notification to student's registered devices
            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'ticket_reply',
                        payload: {
                            ticketId: selectedReport.id,
                            studentUserId: selectedReport.user_id,
                            replySnippet: replyNote.trim()
                                ? `Admin: "${replyNote.trim()}"`
                                : `Your report has been marked as ${newStatus.replace('_', ' ')}.`,
                        },
                    }),
                });
            } catch (pushErr) {
                console.warn('Could not dispatch push notification for ticket reply:', pushErr);
            }

            // Audit trail log for Overview and Pulse
            await logActivity(
                'report_updated',
                `Ticket #${selectedReport.id.slice(0, 8)} (${selectedReport.category.replace('_', ' ')}) updated to ${newStatus.replace('_', ' ').toUpperCase()}`,
                {
                    report_id: selectedReport.id,
                    student_id: selectedReport.user_id,
                    student_name: selectedReport.studentName,
                    status: newStatus,
                    reply_note: replyNote.trim() || null,
                }
            );

            setActionMsg(`Ticket updated to ${newStatus.replace('_', ' ')}!`);

            setReports((prev) =>
                prev.map((r) =>
                    r.id === selectedReport.id
                        ? { ...r, status: newStatus, admin_response: replyNote.trim() || r.admin_response }
                        : r
                )
            );
            setSelectedReport((prev) =>
                prev ? { ...prev, status: newStatus, admin_response: replyNote.trim() || prev.admin_response } : null
            );

            setTimeout(() => {
                setActionMsg('');
            }, 2500);
        } catch (err) {
            console.error('Failed to update report:', err);
            setActionMsg('Failed to update ticket. Try again.');
        } finally {
            setUpdatingStatus(false);
        }
    }

    // Delete Announcement
    async function handleDeleteNotice(id: string) {
        try {
            setDeletingNoticeId(id);
            const { error } = await supabase.from('announcements').delete().eq('id', id);
            if (error) throw error;

            await logActivity('notice_deleted', `Deleted announcement #${id.slice(0, 8)}`, { notice_id: id });

            setNotices((prev) => prev.filter((n) => n.id !== id));
        } catch (err) {
            console.error('Failed to delete notice:', err);
        } finally {
            setDeletingNoticeId(null);
        }
    }

    // Publish a new notice/announcement (Triggers 4 & 5)
    async function handlePublishNotice() {
        if (!newNoticeTitle.trim()) {
            setCreateNoticeError('Title is required.');
            return;
        }
        try {
            setCreatingNotice(true);
            setCreateNoticeError('');
            const { data: { user } } = await supabase.auth.getUser();

            const expiresAt = new Date();
            expiresAt.setHours(23, 59, 59, 999);

            const payload = {
                title: newNoticeTitle.trim(),
                message: newNoticeMessage.trim() || null,
                is_urgent: newNoticeUrgent,
                created_by: user?.id || '',
                author_name: 'Admin',
                expires_at: expiresAt.toISOString(),
            };

            const { data: inserted, error } = await supabase
                .from('announcements')
                .insert(payload)
                .select()
                .maybeSingle();

            if (error) {
                console.error('Failed to publish notice:', error);
                setCreateNoticeError(error.message || 'Failed to publish notice.');
                return;
            }

            try {
                await fetch('/api/push/notify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: 'announcement',
                        payload: {
                            title: newNoticeTitle.trim(),
                            isUrgent: newNoticeUrgent,
                            announcementId: inserted?.id,
                            audience: noticeAudience,
                        },
                    }),
                });
            } catch (pushErr) {
                console.warn('Could not dispatch broadcast push for announcement:', pushErr);
            }

            await logActivity(
                'notice_broadcast',
                `Broadcasted Notice: "${newNoticeTitle.trim()}" (${noticeAudience === 'today_cycle' ? "Today's Cycle Only" : 'All Students'})`,
                {
                    title: newNoticeTitle.trim(),
                    is_urgent: newNoticeUrgent,
                    audience: noticeAudience,
                }
            );

            if (inserted) {
                setNotices((prev) => [
                    inserted as AnnouncementItem,
                    ...prev.filter((n) => n.id !== inserted.id),
                ]);
            }

            setShowCreateNoticeModal(false);
            setNewNoticeTitle('');
            setNewNoticeMessage('');
            setNewNoticeUrgent(false);
            setNoticeAudience('all');
        } catch (err) {
            console.error('Publish notice error:', err);
            setCreateNoticeError('Something went wrong. Please try again.');
        } finally {
            setCreatingNotice(false);
        }
    }

    // View notice detail with upvoters
    async function handleViewNotice(notice: AnnouncementItem) {
        setSelectedNotice(notice);
        setNoticeUpvoters([]);
        setLoadingUpvoters(true);
        try {
            const { data: fresh } = await supabase
                .from('announcements')
                .select('upvoters, upvotes_count')
                .eq('id', notice.id)
                .maybeSingle();

            const upvoterIds: string[] = (fresh?.upvoters as string[]) || [];

            if (upvoterIds.length === 0) {
                setNoticeUpvoters([]);
                return;
            }

            const { data: profiles } = await supabase
                .from('profiles')
                .select('id, full_name')
                .in('id', upvoterIds);

            const { data: assignments } = await supabase
                .from('laundry_assignments')
                .select('user_id, laundry_number, cycle_days')
                .in('user_id', upvoterIds);

            const assignMap = new Map<string, { laundry_number: string; cycle: string }>();
            for (const a of (assignments || []) as { user_id: string; laundry_number: string; cycle_days: string }[]) {
                assignMap.set(a.user_id, { laundry_number: a.laundry_number, cycle: a.cycle_days });
            }

            const result: UpvoterInfo[] = (profiles || []).map((p: { id: string; full_name: string | null }) => ({
                name: p.full_name || 'Student',
                laundry_number: assignMap.get(p.id)?.laundry_number || '—',
                cycle: assignMap.get(p.id)?.cycle || '—',
            }));

            setNoticeUpvoters(result);

            if (fresh?.upvotes_count !== undefined) {
                setSelectedNotice((prev) => prev ? { ...prev, upvotes_count: fresh.upvotes_count } : null);
            }
        } catch (err) {
            console.error('Failed to fetch upvoters:', err);
        } finally {
            setLoadingUpvoters(false);
        }
    }

    // Filter reports
    const filteredReports = reports.filter((r) => {
        if (statusFilter === 'all') return true;
        return r.status === statusFilter;
    });

    const openCount = reports.filter((r) => r.status === 'open').length;
    const inReviewCount = reports.filter((r) => r.status === 'in_review').length;
    const resolvedCount = reports.filter((r) => r.status === 'resolved').length;

    // Filter notices by expiration
    const nowISO = new Date().toISOString();
    const activeNotices = notices.filter((n) => n.expires_at > nowISO);
    const expiredNotices = notices.filter((n) => n.expires_at <= nowISO);

    const filteredNotices =
        noticeFilter === 'active'
            ? activeNotices
            : noticeFilter === 'expired'
                ? expiredNotices
                : notices;

    const parsedTitle = selectedReport
        ? selectedReport.subject ||
        selectedReport.title ||
        (selectedReport.description?.startsWith('[') && selectedReport.description.includes(']')
            ? selectedReport.description.substring(1, selectedReport.description.indexOf(']')).trim()
            : '')
        : '';

    const parsedDescription = selectedReport
        ? selectedReport.description?.startsWith('[') && selectedReport.description.includes(']')
            ? selectedReport.description.substring(selectedReport.description.indexOf(']') + 1).trim()
            : selectedReport.description || ''
        : '';

    const reportImages = selectedReport
        ? (selectedReport.image_urls && selectedReport.image_urls.length > 0
            ? selectedReport.image_urls
            : selectedReport.image_url
                ? selectedReport.image_url.includes(',')
                    ? selectedReport.image_url.split(',').map((u: string) => u.trim())
                    : [selectedReport.image_url]
                : []
        ).filter(Boolean)
        : [];

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                        <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6" />
                    </div>

                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-base sm:text-xl font-black text-white tracking-tight">
                                Student App Helpdesk
                            </h1>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${openCount > 0
                                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                }`}>
                                {openCount > 0 ? `${openCount} OPEN TICKETS` : 'ALL CLEAR'}
                            </span>
                        </div>
                        <p className="text-[10px] sm:text-xs text-[#94A3B8] font-mono tracking-wide mt-0.5 uppercase">
                            APP ISSUES, GRIEVANCES &amp; ANNOUNCEMENTS
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => setRefreshKey((k) => k + 1)}
                    disabled={refreshing}
                    className="hidden lg:flex px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/10 text-white text-xs font-semibold items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
                >
                    <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Sync Helpdesk</span>
                </button>
            </div>

            {/* Top Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <button
                    type="button"
                    onClick={() => setActiveTab('reports')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${activeTab === 'reports'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                        : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                        }`}
                >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>App Reports & Tickets</span>
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-black/40 text-[10px] font-mono">
                        {reports.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab('notices')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${activeTab === 'notices'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                        : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04]'
                        }`}
                >
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>App Notice Board</span>
                    <span className="ml-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold border border-emerald-500/30">
                        {activeNotices.length} Live
                    </span>
                </button>
            </div>

            {/* TAB 1: STUDENT APP TICKETS */}
            {activeTab === 'reports' && (
                <div className="space-y-4">
                    {/* Status Filter Pills */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                            <button
                                type="button"
                                onClick={() => setStatusFilter('all')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${statusFilter === 'all'
                                    ? 'bg-white/15 text-white border border-white/30'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                                    }`}
                            >
                                All ({reports.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('open')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${statusFilter === 'open'
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-rose-300'
                                    }`}
                            >
                                Open ({openCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('in_review')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${statusFilter === 'in_review'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-amber-300'
                                    }`}
                            >
                                In Review ({inReviewCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('resolved')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${statusFilter === 'resolved'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-emerald-300'
                                    }`}
                            >
                                Resolved ({resolvedCount})
                            </button>
                        </div>
                    </div>

                    {/* Reports List */}
                    {loading ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 flex flex-col items-center justify-center gap-3">
                            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
                            <p className="text-xs font-mono text-[#94A3B8]">LOADING APP SUPPORT TICKETS...</p>
                        </div>
                    ) : filteredReports.length === 0 ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 text-center space-y-2">
                            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                            <p className="text-sm font-bold text-white">No tickets in this category</p>
                            <p className="text-xs text-[#94A3B8]">
                                Clean inbox! No students have reported app bugs or disputes.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredReports.map((rep) => {
                                const catStyle =
                                    APP_CATEGORY_STYLES[rep.category] || APP_CATEGORY_STYLES.general;
                                const CatIcon = catStyle.icon;
                                const cleanPhone = (rep.studentPhone || '').replace(/[^0-9]/g, '').slice(-10);

                                const cardTitle =
                                    rep.subject ||
                                    rep.title ||
                                    (rep.description?.startsWith('[') && rep.description.includes(']')
                                        ? rep.description.substring(1, rep.description.indexOf(']')).trim()
                                        : '');

                                const cardDesc =
                                    rep.description?.startsWith('[') && rep.description.includes(']')
                                        ? rep.description.substring(rep.description.indexOf(']') + 1).trim()
                                        : rep.description;

                                return (
                                    <div
                                        key={rep.id}
                                        onClick={() => {
                                            setSelectedReport(rep);
                                            setReplyNote(rep.admin_response || '');
                                            // Automatically set relevant quick replies tab
                                            if (rep.category === 'card_clash' || rep.category === 'wrong_cycle') {
                                                setActiveReplyGroup('🪪 Card & Cycle');
                                            } else if (rep.category === 'app_glitch' || rep.category === 'bug_report' || rep.category === 'account_issue') {
                                                setActiveReplyGroup('🐞 App Glitch & Auth');
                                            } else {
                                                setActiveReplyGroup('🛡️ Community & Notice');
                                            }
                                            setActionMsg('');
                                            setStatusToConfirm(null);
                                        }}
                                        className="rounded-3xl p-5 bg-[#090E13] border border-white/10 hover:border-amber-500/40 transition cursor-pointer space-y-3 group"
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5">
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-bold uppercase border flex items-center gap-1.5 ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                                                >
                                                    <CatIcon className="w-3 h-3" />
                                                    {catStyle.label}
                                                </span>

                                                <span
                                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold flex items-center gap-1.5 ${rep.status === 'open'
                                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                                        : rep.status === 'in_review'
                                                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                        }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${rep.status === 'open'
                                                            ? 'bg-rose-400 animate-pulse'
                                                            : rep.status === 'in_review'
                                                                ? 'bg-amber-400'
                                                                : 'bg-emerald-400'
                                                            }`}
                                                    />
                                                    {rep.status.replace('_', ' ').toUpperCase()}
                                                </span>
                                            </div>

                                            <span className="text-[11px] font-mono text-[#94A3B8]">
                                                {new Date(rep.created_at).toLocaleString()}
                                            </span>
                                        </div>

                                        {cardTitle && (
                                            <h4 className="text-sm font-extrabold text-white flex items-center gap-2">
                                                <Tag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                                <span>{cardTitle}</span>
                                            </h4>
                                        )}

                                        <p className="text-xs text-white/80 leading-relaxed line-clamp-2">
                                            {cardDesc}
                                        </p>

                                        <div className="flex items-center justify-between text-xs pt-2 border-t border-white/5 text-[#94A3B8]">
                                            <span className="font-medium text-white/90">
                                                Student: <strong className="text-white">{rep.studentName}</strong>
                                                {cleanPhone && ` (${cleanPhone})`}
                                            </span>

                                            <span className="text-[11px] text-amber-400 font-semibold group-hover:translate-x-0.5 transition flex items-center gap-1">
                                                <span>View & Reply</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" />
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: ACTIVE & EXPIRED NOTICES */}
            {activeTab === 'notices' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setNoticeFilter('active')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${noticeFilter === 'active'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                                }`}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            <span>Live on App ({activeNotices.length})</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setNoticeFilter('expired')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${noticeFilter === 'expired'
                                ? 'bg-white/20 text-white border border-white/40'
                                : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                                }`}
                        >
                            <Clock className="w-3 h-3 text-[#94A3B8]" />
                            <span>Expired History ({expiredNotices.length})</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setNoticeFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${noticeFilter === 'all'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-[#090E13] text-[#94A3B8] border border-white/5 hover:text-white'
                                }`}
                        >
                            All ({notices.length})
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setNewNoticeTitle('');
                                setNewNoticeMessage('');
                                setNewNoticeUrgent(false);
                                setNoticeAudience('all');
                                setCreateNoticeError('');
                                setShowCreateNoticeModal(true);
                            }}
                            className="ml-auto px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 transition cursor-pointer flex items-center gap-1.5"
                        >
                            <Megaphone className="w-3.5 h-3.5" />
                            + Broadcast Notice
                        </button>
                    </div>

                    {filteredNotices.length === 0 ? (
                        <div className="p-12 rounded-3xl bg-[#090E13] border border-white/10 text-center space-y-2">
                            <Megaphone className="w-8 h-8 text-white/30 mx-auto" />
                            <p className="text-sm font-bold text-white">
                                {noticeFilter === 'active'
                                    ? 'No active announcements right now'
                                    : 'No notices found'}
                            </p>
                            <p className="text-xs text-[#94A3B8]">
                                {noticeFilter === 'active'
                                    ? 'Students do not currently see any active banner. Use "+ Broadcast Notice" to create one.'
                                    : 'No historical announcements recorded in database.'}
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredNotices.map((n, idx) => {
                                const isExpired = n.expires_at <= nowISO;

                                return (
                                    <div
                                        key={`${n.id}-${idx}`}
                                        onClick={() => void handleViewNotice(n)}
                                        className={`rounded-3xl p-5 border flex flex-col justify-between space-y-3 transition cursor-pointer group ${isExpired
                                            ? 'bg-[#090E13]/60 border-white/5 opacity-70 hover:opacity-100'
                                            : n.is_urgent
                                                ? 'bg-rose-950/20 border-rose-500/40 shadow-[0_0_20px_rgba(244,63,94,0.15)] hover:border-rose-500/60'
                                                : 'bg-[#090E13] border-white/10 hover:border-amber-500/40'
                                            }`}
                                    >
                                        <div className="space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h3 className="text-sm font-bold text-white leading-snug">
                                                        {n.title}
                                                    </h3>
                                                    {isExpired ? (
                                                        <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#94A3B8] text-[9px] font-mono font-bold">
                                                            EXPIRED
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[9px] font-mono font-bold flex items-center gap-1">
                                                            <span className="w-1 h-1 rounded-full bg-emerald-400 animate-ping" />
                                                            LIVE
                                                        </span>
                                                    )}
                                                </div>

                                                {n.is_urgent && (
                                                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-mono font-bold shrink-0">
                                                        URGENT
                                                    </span>
                                                )}
                                            </div>

                                            {n.message && (
                                                <p className="text-xs text-[#94A3B8] leading-relaxed line-clamp-2">
                                                    {n.message}
                                                </p>
                                            )}
                                        </div>

                                        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
                                            <div className="flex items-center gap-3">
                                                <span className={isExpired ? 'text-rose-400/80 font-medium' : 'text-[#94A3B8]'}>
                                                    {isExpired ? 'Expired: ' : 'Expires: '}
                                                    {new Date(n.expires_at).toLocaleDateString()}
                                                </span>
                                                <span className="flex items-center gap-1 text-[#94A3B8]">
                                                    <User className="w-3 h-3" />
                                                    {n.author_name || 'Unknown'}
                                                </span>
                                                {(n.upvotes_count ?? 0) > 0 && (
                                                    <span className="flex items-center gap-1 text-emerald-400">
                                                        <ThumbsUp className="w-3 h-3" />
                                                        {n.upvotes_count}
                                                    </span>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setConfirmDeleteNotice(n);
                                                }}
                                                disabled={deletingNoticeId === n.id}
                                                className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition cursor-pointer"
                                                title="Delete Notice Permanently"
                                            >
                                                {deletingNoticeId === n.id ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* TICKET DETAIL & RESOLUTION MODAL */}
            {selectedReport && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#0D1117] border border-white/20 shadow-[0_0_50px_rgba(0,0,0,0.8)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div>
                                <span
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${APP_CATEGORY_STYLES[selectedReport.category]?.bg || 'bg-white/10'
                                        } ${APP_CATEGORY_STYLES[selectedReport.category]?.text || 'text-white'} ${APP_CATEGORY_STYLES[selectedReport.category]?.border || 'border-white/20'
                                        }`}
                                >
                                    {APP_CATEGORY_STYLES[selectedReport.category]?.label || selectedReport.category}
                                </span>
                                <h2 className="text-base font-bold text-white mt-1">
                                    Ticket from {selectedReport.studentName}
                                </h2>
                                <p className="text-xs text-[#94A3B8] font-mono">
                                    {new Date(selectedReport.created_at).toLocaleString()} • {selectedReport.studentEmail}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedReport(null);
                                    setStatusToConfirm(null);
                                }}
                                className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {selectedReport.category === 'card_clash' && (
                            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-xs font-bold text-rose-300">Laundry Card Ownership Dispute</p>
                                    <p className="text-[11px] text-rose-200/80">
                                        Use Card Clash Resolver to inspect physical card proof and reassign.
                                    </p>
                                </div>
                                <Link
                                    href="/admin/clashes"
                                    className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs flex items-center gap-1 shrink-0 transition"
                                >
                                    <span>Open Resolver</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                </Link>
                            </div>
                        )}

                        {actionMsg && (
                            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{actionMsg}</span>
                            </div>
                        )}

                        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                            <div className="flex items-center gap-1.5 text-amber-400">
                                <Tag className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-mono uppercase font-bold tracking-wider">Ticket Title / Subject</span>
                            </div>
                            <p className="text-sm font-extrabold text-white">
                                {parsedTitle || 'Untitled Ticket'}
                            </p>
                        </div>

                        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[#94A3B8]">
                                <FileText className="w-3.5 h-3.5" />
                                <span className="text-[10px] font-mono uppercase font-bold tracking-wider">Detailed Description</span>
                            </div>
                            <p className="text-xs text-white/95 leading-relaxed whitespace-pre-wrap">
                                {parsedDescription || 'No description provided.'}
                            </p>
                        </div>

                        {reportImages.length > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">
                                    Evidence Photos / Proof ({reportImages.length}):
                                </p>
                                <div className={`grid gap-2 ${reportImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                    {reportImages.map((imgUrl, idx) => (
                                        <div
                                            key={idx}
                                            onClick={() => setZoomedImage(imgUrl)}
                                            className="relative h-40 rounded-2xl overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center cursor-pointer group"
                                        >
                                            <img
                                                src={imgUrl}
                                                alt={`Proof ${idx + 1}`}
                                                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                            />
                                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-1 text-white text-xs font-bold">
                                                <ZoomIn className="w-4 h-4" />
                                                <span>Click to Zoom</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {selectedReport.studentPhone && (
                            <div>
                                <a
                                    href={`https://wa.me/91${selectedReport.studentPhone.replace(/[^0-9]/g, '').slice(-10)}?text=${encodeURIComponent(
                                        `Hi ${selectedReport.studentName}! Regarding your JIIT Laundry app ticket: "${(parsedTitle || selectedReport.category).slice(0, 40)}..."`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full py-2 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                                >
                                    <Phone className="w-3.5 h-3.5" />
                                    <span>Chat with {selectedReport.studentName} on WhatsApp</span>
                                </a>
                            </div>
                        )}

                        {/* Quick Responses Selector with Category Pills */}
                        <div className="space-y-2.5 p-3 rounded-2xl bg-white/[0.02] border border-white/10">
                            <div className="flex items-center justify-between">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold flex items-center gap-1">
                                    <Sparkles className="w-3 h-3 text-amber-400" />
                                    <span>App Issue Quick Replies</span>
                                </p>
                                <span className="text-[10px] font-mono text-amber-400/80">
                                    Click pill to auto-fill
                                </span>
                            </div>

                            {/* Reply Category Pills */}
                            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                                {CANNED_REPLY_GROUPS.map((grp) => (
                                    <button
                                        key={grp.group}
                                        type="button"
                                        onClick={() => setActiveReplyGroup(grp.group)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono transition cursor-pointer shrink-0 ${
                                            activeReplyGroup === grp.group
                                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                                : 'bg-white/[0.03] text-[#94A3B8] border border-white/5 hover:text-white'
                                        }`}
                                    >
                                        {grp.group}
                                    </button>
                                ))}
                            </div>

                            {/* Reply Buttons Grid */}
                            <div className="grid grid-cols-2 gap-1.5">
                                {(CANNED_REPLY_GROUPS.find((g) => g.group === activeReplyGroup)?.items || []).map((canned, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setReplyNote(canned.text)}
                                        className="px-2.5 py-1.5 rounded-xl bg-white/[0.03] hover:bg-amber-500/10 border border-white/10 hover:border-amber-500/30 text-[11px] text-left text-white/80 hover:text-amber-200 transition truncate cursor-pointer flex items-center justify-between group"
                                        title={canned.text}
                                    >
                                        <span className="truncate">{canned.title}</span>
                                        <ArrowUpRight className="w-3 h-3 text-white/30 group-hover:text-amber-400 shrink-0 ml-1" />
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Reply Textarea */}
                        <div className="space-y-2">
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold block">
                                Admin Reply Note (Saved to student&apos;s ticket + Bell & Push notification)
                            </label>
                            <textarea
                                rows={3}
                                value={replyNote}
                                onChange={(e) => setReplyNote(e.target.value)}
                                placeholder="Click a quick reply above or type a response..."
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-amber-400 transition"
                            />
                        </div>

                        {/* Action Buttons */}
                        <div className="space-y-2 pt-2 border-t border-white/10">
                            <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">
                                Update Status & Send Student Notification
                            </p>
                            <div className="grid grid-cols-3 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setStatusToConfirm('open')}
                                    disabled={updatingStatus}
                                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedReport.status === 'open'
                                        ? 'bg-rose-500/25 border-rose-500/50 text-rose-200'
                                        : 'bg-white/[0.03] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    Open
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusToConfirm('in_review')}
                                    disabled={updatingStatus}
                                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedReport.status === 'in_review'
                                        ? 'bg-amber-500/25 border-amber-500/50 text-amber-200'
                                        : 'bg-white/[0.03] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    In Review
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusToConfirm('resolved')}
                                    disabled={updatingStatus}
                                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${selectedReport.status === 'resolved'
                                        ? 'bg-emerald-500/25 border-emerald-500/50 text-emerald-200'
                                        : 'bg-white/[0.03] border-white/10 text-[#94A3B8] hover:text-white'
                                        }`}
                                >
                                    Resolved ✓
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ADMIN STATUS & RESOLUTION CONFIRMATION MODAL */}
            {statusToConfirm && selectedReport && (
                <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-white/20 shadow-[0_0_50px_rgba(0,0,0,0.9)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center border ${statusToConfirm === 'resolved'
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                        : statusToConfirm === 'in_review'
                                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                            : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                        }`}
                                >
                                    {statusToConfirm === 'resolved' ? (
                                        <CheckCircle2 className="w-5 h-5" />
                                    ) : statusToConfirm === 'in_review' ? (
                                        <Clock className="w-5 h-5" />
                                    ) : (
                                        <AlertCircle className="w-5 h-5" />
                                    )}
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-white">
                                        {statusToConfirm === 'resolved'
                                            ? 'Resolve Ticket & Notify Student?'
                                            : statusToConfirm === 'in_review'
                                                ? 'Move Ticket to In Review?'
                                                : 'Reopen Ticket?'}
                                    </h3>
                                    <p className="text-[11px] text-[#94A3B8]">
                                        Please confirm this update before notifying the student.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setStatusToConfirm(null)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2 text-xs">
                            <div className="flex items-center justify-between text-[#94A3B8]">
                                <span>Target Status:</span>
                                <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${statusToConfirm === 'resolved'
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                        : statusToConfirm === 'in_review'
                                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                            : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                                        }`}
                                >
                                    {statusToConfirm.replace('_', ' ').toUpperCase()}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-[#94A3B8]">
                                <span>Student:</span>
                                <span className="font-semibold text-white">{selectedReport.studentName}</span>
                            </div>
                            <div className="flex items-center justify-between text-[#94A3B8]">
                                <span>Ticket Title:</span>
                                <span className="font-semibold text-white max-w-[200px] truncate">
                                    {parsedTitle || selectedReport.category}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold flex items-center gap-1">
                                <MessageSquare className="w-3 h-3 text-amber-400" />
                                Admin Reply Note to Student:
                            </p>
                            {replyNote.trim() ? (
                                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 italic leading-relaxed">
                                    &quot;{replyNote.trim()}&quot;
                                </div>
                            ) : (
                                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 text-xs text-[#94A3B8]">
                                    No custom note entered. The student will receive an automated notification stating the ticket status is now &quot;{statusToConfirm.replace('_', ' ')}&quot;.
                                </div>
                            )}
                        </div>

                        <div className="flex gap-3 pt-2 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setStatusToConfirm(null)}
                                disabled={updatingStatus}
                                className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    const target = statusToConfirm;
                                    setStatusToConfirm(null);
                                    if (target) {
                                        await handleUpdateReportStatus(target);
                                    }
                                }}
                                disabled={updatingStatus}
                                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${statusToConfirm === 'resolved'
                                    ? 'bg-emerald-500 hover:bg-emerald-400 text-black shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                                    : statusToConfirm === 'in_review'
                                        ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.3)]'
                                        : 'bg-rose-500 hover:bg-rose-400 text-white shadow-[0_0_20px_rgba(244,63,94,0.3)]'
                                    }`}
                            >
                                {updatingStatus ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Updating...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Confirm &amp; Send</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* IMAGE ZOOM MODAL */}
            {zoomedImage && (
                <div
                    onClick={() => setZoomedImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
                >
                    <div className="relative max-w-2xl max-h-[90vh]">
                        <img
                            src={zoomedImage}
                            alt="Zoomed Evidence"
                            className="max-h-[85vh] w-auto rounded-2xl object-contain border border-white/20 shadow-2xl"
                        />
                        <button
                            type="button"
                            onClick={() => setZoomedImage(null)}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 transition"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* DELETE NOTICE CONFIRMATION MODAL */}
            {confirmDeleteNotice && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-rose-500/40 p-5 space-y-4 shadow-[0_0_40px_rgba(244,63,94,0.2)] animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-2 border-b border-white/10">
                            <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
                                    <Trash2 className="w-4 h-4" />
                                </div>
                                <h3 className="text-sm font-bold text-white">Delete Announcement?</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteNotice(null)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-1.5 text-xs text-[#94A3B8]">
                            <p className="text-white font-semibold line-clamp-2">
                                &quot;{confirmDeleteNotice.title}&quot;
                            </p>
                            <p>
                                Are you sure you want to delete this notice? It will be removed immediately from all student dashboards.
                            </p>
                        </div>

                        <div className="flex gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteNotice(null)}
                                disabled={Boolean(deletingNoticeId)}
                                className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    if (!confirmDeleteNotice) return;
                                    await handleDeleteNotice(confirmDeleteNotice.id);
                                    setConfirmDeleteNotice(null);
                                }}
                                disabled={Boolean(deletingNoticeId)}
                                className="flex-1 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                {deletingNoticeId ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Deleting...</span>
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Confirm Delete</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* BROADCAST NOTICE MODAL */}
            {showCreateNoticeModal && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-[#0D1117] border border-emerald-500/40 shadow-[0_0_40px_rgba(16,185,129,0.15)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                                    <Megaphone className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-white">Broadcast Notice</h3>
                                    <p className="text-[11px] text-[#94A3B8]">Send push alert to hostel residents.</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateNoticeModal(false)}
                                className="w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {createNoticeError && (
                            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                                {createNoticeError}
                            </div>
                        )}

                        {/* Audience Selector */}
                        <div>
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                Push Notification Audience *
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setNoticeAudience('all')}
                                    className={`p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${noticeAudience === 'all'
                                        ? 'bg-emerald-500/15 border-emerald-500/60 shadow-[0_0_15px_rgba(16,185,129,0.15)]'
                                        : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                                        }`}
                                >
                                    <div className="flex items-center justify-between w-full mb-1">
                                        <div className="flex items-center gap-1.5">
                                            <Users className={`w-3.5 h-3.5 ${noticeAudience === 'all' ? 'text-emerald-400' : 'text-[#94A3B8]'}`} />
                                            <span className="text-xs font-bold text-white">All Students</span>
                                        </div>
                                        <span className={`w-2 h-2 rounded-full ${noticeAudience === 'all' ? 'bg-emerald-400' : 'bg-white/20'}`} />
                                    </div>
                                    <p className="text-[10px] text-[#94A3B8] leading-tight mt-0.5">
                                        Whole hostel receives alert
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setNoticeAudience('today_cycle')}
                                    className={`p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${noticeAudience === 'today_cycle'
                                        ? 'bg-sky-500/15 border-sky-500/60 shadow-[0_0_15px_rgba(56,189,248,0.15)]'
                                        : 'bg-white/[0.02] border-white/10 hover:border-white/20'
                                        }`}
                                >
                                    <div className="flex items-center justify-between w-full mb-1">
                                        <div className="flex items-center gap-1.5">
                                            <Layers className={`w-3.5 h-3.5 ${noticeAudience === 'today_cycle' ? 'text-sky-400' : 'text-[#94A3B8]'}`} />
                                            <span className="text-xs font-bold text-white">Today&apos;s Cycle</span>
                                        </div>
                                        <span className={`w-2 h-2 rounded-full ${noticeAudience === 'today_cycle' ? 'bg-sky-400' : 'bg-white/20'}`} />
                                    </div>
                                    <p className="text-[10px] text-sky-300 font-semibold leading-tight mt-0.5 truncate">
                                        {todayCycleText}
                                    </p>
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                Notice Title *
                            </label>
                            <input
                                type="text"
                                value={newNoticeTitle}
                                onChange={(e) => setNewNoticeTitle(e.target.value)}
                                placeholder="e.g. Previous Lot Delayed"
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 focus:outline-none focus:border-emerald-500/50 transition"
                            />
                        </div>

                        <div>
                            <label className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold mb-1.5 block">
                                Message (optional)
                            </label>
                            <textarea
                                rows={3}
                                value={newNoticeMessage}
                                onChange={(e) => setNewNoticeMessage(e.target.value)}
                                placeholder="Extra details for students..."
                                className="w-full px-3 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs placeholder-white/30 resize-none focus:outline-none focus:border-emerald-500/50 transition"
                            />
                        </div>

                        <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={newNoticeUrgent}
                                onChange={(e) => setNewNoticeUrgent(e.target.checked)}
                                className="w-4 h-4 rounded accent-rose-500 cursor-pointer"
                            />
                            <span className="text-xs text-white font-semibold">Mark as Urgent</span>
                            <span className="text-[10px] text-[#94A3B8]">(shows red flash badge to students)</span>
                        </label>

                        {newNoticeTitle.trim() && (
                            <div className={`p-3 rounded-xl border space-y-1 ${newNoticeUrgent ? 'bg-rose-950/20 border-rose-500/30' : 'bg-white/[0.02] border-white/10'}`}>
                                <div className="flex items-center justify-between">
                                    <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Students Will See:</p>
                                    <span className="text-[9px] font-mono font-bold text-sky-300">
                                        Audience: {noticeAudience === 'today_cycle' ? `Only ${todayCycleText}` : 'All Students'}
                                    </span>
                                </div>
                                <p className="text-xs text-white font-semibold">{newNoticeTitle.trim()}</p>
                                {newNoticeMessage.trim() && (
                                    <p className="text-[11px] text-[#94A3B8]">{newNoticeMessage.trim()}</p>
                                )}
                                <p className="text-[10px] text-[#94A3B8]">Posted by: Admin · Expires: End of today</p>
                            </div>
                        )}

                        <div className="flex gap-3 pt-2 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setShowCreateNoticeModal(false)}
                                className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => void handlePublishNotice()}
                                disabled={creatingNotice}
                                className="flex-1 py-2.5 rounded-xl bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-bold hover:bg-emerald-500/35 transition active:scale-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                            >
                                <Megaphone className="w-3.5 h-3.5" />
                                {creatingNotice ? 'Publishing...' : 'Publish Notice'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* NOTICE DETAIL MODAL */}
            {selectedNotice && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl bg-[#0D1117] border border-white/20 shadow-[0_0_50px_rgba(0,0,0,0.8)] p-6 space-y-5 animate-in zoom-in-95 duration-200">
                        <div className="flex items-start justify-between pb-3 border-b border-white/10">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h2 className="text-base font-bold text-white">{selectedNotice.title}</h2>
                                    {selectedNotice.is_urgent && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-mono font-bold">URGENT</span>
                                    )}
                                    {selectedNotice.expires_at > nowISO ? (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[9px] font-mono font-bold flex items-center gap-1">
                                            <span className="w-1 h-1 rounded-full bg-emerald-400 animate-ping" />
                                            LIVE
                                        </span>
                                    ) : (
                                        <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[#94A3B8] text-[9px] font-mono font-bold">
                                            EXPIRED
                                        </span>
                                    )}
                                </div>
                                <p className="text-[11px] text-[#94A3B8] font-mono">
                                    {new Date(selectedNotice.created_at).toLocaleString()}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedNotice(null)}
                                className="w-8 h-8 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
                                <User className="w-4 h-4" />
                            </div>
                            <div>
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Posted By</p>
                                <p className="text-xs text-white font-semibold">{selectedNotice.author_name || 'Unknown'}</p>
                            </div>
                        </div>

                        {selectedNotice.message && (
                            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-1.5">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold">Notice Message</p>
                                <p className="text-xs text-white leading-relaxed whitespace-pre-wrap">{selectedNotice.message}</p>
                            </div>
                        )}

                        <div className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-white/5">
                            <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                            <p className="text-[11px] font-mono text-[#94A3B8]">
                                {selectedNotice.expires_at > nowISO ? 'Expires: ' : 'Expired: '}
                                {new Date(selectedNotice.expires_at).toLocaleString()}
                            </p>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-[10px] font-mono text-[#94A3B8] uppercase font-bold flex items-center gap-1.5">
                                    <ThumbsUp className="w-3.5 h-3.5 text-emerald-400" />
                                    Verified Upvotes ({loadingUpvoters ? '...' : noticeUpvoters.length})
                                </p>
                            </div>

                            {loadingUpvoters ? (
                                <div className="flex items-center justify-center py-6">
                                    <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                                </div>
                            ) : noticeUpvoters.length === 0 ? (
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 text-center">
                                    <ThumbsUp className="w-6 h-6 text-white/20 mx-auto mb-1.5" />
                                    <p className="text-xs text-[#94A3B8]">No students have verified this notice yet.</p>
                                </div>
                            ) : (
                                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                                    {noticeUpvoters.map((u, idx) => (
                                        <div key={idx} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/[0.03] border border-white/5 hover:bg-white/[0.05] transition">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                </div>
                                                <span className="text-xs text-white font-medium">{u.name}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-mono text-amber-300 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                                    #{u.laundry_number}
                                                </span>
                                                <span className="text-[10px] font-mono text-[#94A3B8] bg-white/[0.03] px-1.5 py-0.5 rounded border border-white/5">
                                                    {CYCLE_LABELS[u.cycle] || u.cycle}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex gap-2 pt-2 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedNotice(null);
                                    setConfirmDeleteNotice(selectedNotice);
                                }}
                                className="flex-1 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-bold hover:bg-rose-500/20 transition cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete Notice
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedNotice(null)}
                                className="flex-1 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}