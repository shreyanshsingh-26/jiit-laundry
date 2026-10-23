'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import StudentNavbar from '@/app/components/StudentNavbar';
import {
    ArrowLeft,
    Zap,
    Trash2,
    Edit3,
    Clock,
    PlusCircle,
    Loader2,
    X,
    ShieldAlert,
    CheckCircle2,
    ThumbsUp,
    Radio,
    Calendar,
} from 'lucide-react';

interface Announcement {
    id: string;
    created_by: string;
    author_name: string;
    title: string;
    message: string | null;
    is_urgent: boolean;
    upvotes_count: number;
    created_at: string;
    expires_at: string;
}

type TabMode = 'active' | 'past';

export default function MyAnnouncementsPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [authorName, setAuthorName] = useState<string>('Hostel Resident');
    const [notices, setNotices] = useState<Announcement[]>([]);
    const [tab, setTab] = useState<TabMode>('active');
    const [now] = useState(() => Date.now());

    // 🗑️ Delete Confirmation Modal State
    const [noticeToDelete, setNoticeToDelete] = useState<Announcement | null>(null);
    const [deleting, setDeleting] = useState(false);

    // ✏️ Edit Modal State
    const [noticeToEdit, setNoticeToEdit] = useState<Announcement | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editMessage, setEditMessage] = useState('');
    const [editIsUrgent, setEditIsUrgent] = useState(false);
    const [savingEdit, setSavingEdit] = useState(false);

    // 📝 Audit Logger helper for admin pulse
    const logActivity = async (
        eventType: string,
        description: string,
        meta: Record<string, unknown> = {}
    ) => {
        if (!userId) return;
        try {
            await supabase.from('activity_logs').insert({
                user_id: userId,
                actor_name: authorName,
                event_type: eventType,
                description,
                meta,
            });
        } catch (err) {
            console.warn('Could not write activity log:', err);
        }
    };

    useEffect(() => {
        let isMounted = true;

        async function loadMyNotices() {
            try {
                const {
                    data: { user },
                } = await supabase.auth.getUser();
                if (!isMounted) return;
                if (!user) {
                    router.replace('/login');
                    return;
                }
                setUserId(user.id);

                const { data: prof } = await supabase
                    .from('profiles')
                    .select('full_name')
                    .eq('id', user.id)
                    .maybeSingle();

                if (isMounted && prof?.full_name) {
                    setAuthorName(prof.full_name);
                }

                const { data, error } = await supabase
                    .from('announcements')
                    .select('*')
                    .eq('created_by', user.id)
                    .order('created_at', { ascending: false });

                if (error) {
                    console.error('Error fetching notices:', error.message);
                    return;
                }

                if (data && isMounted) setNotices(data as Announcement[]);
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Unknown error';
                console.error('Error fetching my notices:', message);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void loadMyNotices();

        return () => {
            isMounted = false;
        };
    }, [router, supabase]);

    // Split notices by active vs expired
    const activeNotices = notices.filter((n) => new Date(n.expires_at).getTime() > now);
    const pastNotices = notices.filter((n) => new Date(n.expires_at).getTime() <= now);
    const totalUpvotes = notices.reduce((acc, n) => acc + (n.upvotes_count || 0), 0);

    // Open Edit Modal
    const handleOpenEdit = (ann: Announcement) => {
        setNoticeToEdit(ann);
        setEditTitle(ann.title);
        setEditMessage(ann.message || '');
        setEditIsUrgent(ann.is_urgent);
    };

    // Save Edited Notice
    const handleSaveEdit = async () => {
        if (!noticeToEdit || !editTitle.trim()) return;

        try {
            setSavingEdit(true);
            const updatedData = {
                title: editTitle.trim(),
                message: editMessage.trim() ? editMessage.trim() : null,
                is_urgent: editIsUrgent,
            };

            const { error } = await supabase
                .from('announcements')
                .update(updatedData)
                .eq('id', noticeToEdit.id);

            if (error) throw error;

            // Log activity to audit trail
            await logActivity(
                'notice_updated',
                `Updated Flash Notice: "${editTitle.trim()}"`,
                {
                    notice_id: noticeToEdit.id,
                    title: editTitle.trim(),
                    is_urgent: editIsUrgent,
                }
            );

            // Update state locally
            setNotices((prev) =>
                prev.map((item) =>
                    item.id === noticeToEdit.id ? { ...item, ...updatedData } : item
                )
            );
            setNoticeToEdit(null);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Could not update announcement.';
            console.error('Failed to update announcement:', message);
            alert(message);
        } finally {
            setSavingEdit(false);
        }
    };

    // Confirm Delete Notice
    const confirmDelete = async () => {
        if (!noticeToDelete) return;

        try {
            setDeleting(true);
            const { error } = await supabase
                .from('announcements')
                .delete()
                .eq('id', noticeToDelete.id);

            if (error) throw error;

            // Log activity to audit trail
            await logActivity(
                'notice_deleted',
                `Deleted Flash Notice: "${noticeToDelete.title}"`,
                {
                    notice_id: noticeToDelete.id,
                    title: noticeToDelete.title,
                }
            );

            // Remove locally
            setNotices((prev) => prev.filter((item) => item.id !== noticeToDelete.id));
            setNoticeToDelete(null);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Failed to delete announcement.';
            console.error('Failed to delete announcement:', message);
            alert(message);
        } finally {
            setDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading your notices...</p>
            </div>
        );
    }

    const currentList = tab === 'active' ? activeNotices : pastNotices;

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 relative overflow-x-hidden pb-28">
            {/* Ambient Background Aura */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[300px] bg-amber-500/10 rounded-full blur-[100px] pointer-events-none z-0" />

            <div className="max-w-md w-full mx-auto space-y-4 relative z-10">
                {/* ── HEADER ── */}
                <header className="flex items-center justify-between pb-2 border-b border-white/10">
                    <button
                        onClick={() => router.push('/record')}
                        className="w-9 h-9 rounded-xl glass-panel border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white flex items-center justify-center gap-1.5">
                            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                            <span>My Flash Notices</span>
                        </h1>
                        <p className="text-[10px] text-[#94A3B8] font-mono">POSTED BY YOU</p>
                    </div>
                    <button
                        onClick={() => router.push('/record/create-announcement')}
                        className="px-2.5 py-1.5 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold flex items-center gap-1 active:scale-95 transition cursor-pointer"
                    >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>New</span>
                    </button>
                </header>

                {/* ── TOP STATS RIBBON ── */}
                <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-2xl glass-panel border border-white/10 text-center space-y-0.5">
                        <span className="text-[10px] text-[#94A3B8] font-mono uppercase">Total</span>
                        <p className="text-lg font-black text-white font-mono">{notices.length}</p>
                    </div>

                    <div className="p-3 rounded-2xl glass-panel border border-teal-500/30 text-center space-y-0.5 bg-teal-500/[0.04]">
                        <span className="text-[10px] text-[#2DD4BF] font-mono uppercase">Verified</span>
                        <p className="text-lg font-black text-[#2DD4BF] font-mono flex items-center justify-center gap-1">
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{totalUpvotes}</span>
                        </p>
                    </div>

                    <div className="p-3 rounded-2xl glass-panel border border-amber-500/30 text-center space-y-0.5 bg-amber-500/[0.04]">
                        <span className="text-[10px] text-amber-400 font-mono uppercase">Live</span>
                        <p className="text-lg font-black text-amber-400 font-mono flex items-center justify-center gap-1">
                            <Radio className="w-3.5 h-3.5 animate-pulse" />
                            <span>{activeNotices.length}</span>
                        </p>
                    </div>
                </div>

                {/* ── TAB SELECTOR (Live vs Past Archive) ── */}
                <div className="flex items-center gap-2 p-1 rounded-2xl bg-white/[0.03] border border-white/10">
                    <button
                        onClick={() => setTab('active')}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${tab === 'active'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.2)]'
                            : 'text-white/50 hover:text-white border border-transparent'
                            }`}
                    >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Live on Board ({activeNotices.length})</span>
                    </button>

                    <button
                        onClick={() => setTab('past')}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${tab === 'past'
                            ? 'bg-white/15 text-white border border-white/25 shadow-sm'
                            : 'text-white/50 hover:text-white border border-transparent'
                            }`}
                    >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Past Archive ({pastNotices.length})</span>
                    </button>
                </div>

                {/* ── NOTICES LIST ── */}
                {currentList.length === 0 ? (
                    <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-3 mt-4">
                        <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
                            <Zap className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-white">
                                {tab === 'active' ? 'No active notices right now' : 'No past notices in history'}
                            </p>
                            <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                {tab === 'active'
                                    ? 'Post queue updates or counter alerts to help your hostel batch.'
                                    : 'Notices you post will automatically archive here once they expire.'}
                            </p>
                        </div>
                        {tab === 'active' && (
                            <button
                                onClick={() => router.push('/record/create-announcement')}
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                            >
                                <PlusCircle className="w-4 h-4" />
                                <span>Post Your First Notice</span>
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="space-y-3">
                        {currentList.map((ann) => {
                            const isLive = new Date(ann.expires_at).getTime() > now;
                            const formattedTime = new Date(ann.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                            });
                            const formattedDate = new Date(ann.created_at).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                            });

                            return (
                                <div
                                    key={ann.id}
                                    className={`glass-panel rounded-2xl p-4 border space-y-3 shadow-lg relative overflow-hidden transition ${isLive ? 'border-white/15' : 'border-white/5 opacity-75'
                                        }`}
                                >
                                    {/* Left Accent Stripe */}
                                    <div
                                        className={`absolute top-0 left-0 bottom-0 w-1.5 ${isLive
                                            ? ann.is_urgent
                                                ? 'bg-red-500'
                                                : 'bg-amber-400'
                                            : 'bg-white/20'
                                            }`}
                                    />

                                    {/* Card Header */}
                                    <div className="flex items-center justify-between text-[11px] pl-1.5">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${ann.is_urgent
                                                    ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                                    }`}
                                            >
                                                {ann.is_urgent ? '🔴 URGENT' : '⚠️ NOTICE'}
                                            </span>
                                            <span
                                                className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${isLive
                                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                                    : 'bg-white/5 text-white/40'
                                                    }`}
                                            >
                                                {isLive ? 'Live on Board' : 'Expired'}
                                            </span>
                                        </div>

                                        {/* Action Buttons */}
                                        <div className="flex items-center gap-1.5">
                                            {isLive && (
                                                <button
                                                    onClick={() => handleOpenEdit(ann)}
                                                    className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition active:scale-90 cursor-pointer"
                                                    title="Edit notice"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => setNoticeToDelete(ann)}
                                                className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 flex items-center justify-center text-red-400 hover:text-red-300 transition active:scale-90 cursor-pointer"
                                                title="Delete notice"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Notice Title & Message */}
                                    <div className="pl-1.5 space-y-1">
                                        <h3 className="text-sm font-bold text-white leading-snug">
                                            {ann.title}
                                        </h3>
                                        {ann.message && (
                                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                                {ann.message}
                                            </p>
                                        )}
                                    </div>

                                    {/* Footer Info */}
                                    <div className="flex items-center justify-between pt-2 pl-1.5 border-t border-white/10 text-[11px] text-[#94A3B8]">
                                        <span className="flex items-center gap-1 font-mono text-[10px]">
                                            <Clock className="w-3 h-3 text-[#2DD4BF]" />
                                            <span>
                                                {formattedDate} · {formattedTime}
                                            </span>
                                        </span>
                                        <span className="font-mono text-[#2DD4BF] font-semibold flex items-center gap-1">
                                            <ThumbsUp className="w-3 h-3" />
                                            <span>{ann.upvotes_count} verified</span>
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* ── BOTTOM NAVBAR ── */}
                <StudentNavbar activeTab="record" />

                {/* ====================================================================== */}
                {/* 🗑️ APP-STYLE DELETE CONFIRMATION MODAL                                  */}
                {/* ====================================================================== */}
                {noticeToDelete && (
                    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                        <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-red-500/35 space-y-4 shadow-[0_15px_40px_rgba(239,68,68,0.25)] text-center animate-in zoom-in-95 duration-200">
                            <div className="w-12 h-12 rounded-2xl bg-red-500/20 border border-red-500/40 flex items-center justify-center mx-auto text-red-400">
                                <Trash2 className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-base font-extrabold text-white">Delete Flash Notice?</h3>
                                <p className="text-xs text-[#94A3B8] leading-relaxed">
                                    This notice will be removed from the hostel noticeboard immediately for all students.
                                </p>
                            </div>
                            <div className="space-y-2 pt-2">
                                <button
                                    onClick={confirmDelete}
                                    disabled={deleting}
                                    className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition shadow-lg cursor-pointer"
                                >
                                    {deleting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>Deleting...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>Yes, Delete Notice</span>
                                        </>
                                    )}
                                </button>
                                <button
                                    onClick={() => setNoticeToDelete(null)}
                                    disabled={deleting}
                                    className="w-full py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white font-medium text-xs hover:bg-white/10 transition cursor-pointer"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ====================================================================== */}
                {/* ✏️ APP-STYLE EDIT NOTICE MODAL                                          */}
                {/* ====================================================================== */}
                {noticeToEdit && (
                    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
                        <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-4 shadow-2xl text-left animate-in zoom-in-95 duration-200">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                                    <Edit3 className="w-4 h-4 text-[#2DD4BF]" />
                                    <span>Edit Flash Notice</span>
                                </h3>
                                <button
                                    onClick={() => setNoticeToEdit(null)}
                                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="space-y-3">
                                {/* Edit Title */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-white">Notice Headline</label>
                                    <input
                                        type="text"
                                        maxLength={100}
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs focus:outline-none focus:border-[#2DD4BF]"
                                    />
                                </div>

                                {/* Edit Message */}
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-white">Details (Optional)</label>
                                    <textarea
                                        rows={3}
                                        maxLength={300}
                                        value={editMessage}
                                        onChange={(e) => setEditMessage(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs focus:outline-none focus:border-[#2DD4BF] resize-none"
                                    />
                                </div>

                                {/* Edit Urgent Toggle */}
                                <div
                                    onClick={() => setEditIsUrgent(!editIsUrgent)}
                                    className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition ${editIsUrgent
                                        ? 'bg-red-500/15 border-red-500/40 text-red-200'
                                        : 'bg-white/[0.03] border-white/10 text-white/70'
                                        }`}
                                >
                                    <span className="text-xs font-bold flex items-center gap-1.5">
                                        <ShieldAlert className="w-3.5 h-3.5" />
                                        <span>Mark as Urgent Notice</span>
                                    </span>
                                    <div
                                        className={`w-4 h-4 rounded border flex items-center justify-center ${editIsUrgent
                                            ? 'bg-red-500 border-red-400 text-white'
                                            : 'border-white/30'
                                            }`}
                                    >
                                        {editIsUrgent && <CheckCircle2 className="w-3 h-3" />}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2 pt-2">
                                <button
                                    onClick={handleSaveEdit}
                                    disabled={savingEdit || !editTitle.trim()}
                                    className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-98 transition disabled:opacity-50 cursor-pointer"
                                >
                                    {savingEdit ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            <span>Saving Changes...</span>
                                        </>
                                    ) : (
                                        <span>Save & Update Notice</span>
                                    )}
                                </button>
                                <button
                                    onClick={() => setNoticeToEdit(null)}
                                    className="w-full py-2 rounded-xl text-xs text-[#94A3B8] hover:text-white"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}