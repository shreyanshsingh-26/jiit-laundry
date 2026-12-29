'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    Bell,
    X,
    CheckCheck,
    Megaphone,
    Calendar,
    Tag,
    ChevronRight,
    Loader2,
    Smartphone,
    ShieldCheck,
    Clock,
} from 'lucide-react';

export interface NotificationItem {
    id: string;
    user_id: string;
    title: string;
    message: string;
    type?: string;
    action_url?: string | null;
    link?: string | null;
    tag_laundry_number?: string | null;
    is_read: boolean;
    created_at: string;
}

interface NotificationDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onOpenPwaModal?: () => void;
}

function formatTimeAgo(dateStr: string): string {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(dateStr).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function NotificationDrawer({
    isOpen,
    onClose,
    onOpenPwaModal,
}: NotificationDrawerProps) {
    const router = useRouter();
    const supabase = createClient();

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [markingAll, setMarkingAll] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        let isMounted = true;

        async function fetchNotifications() {
            try {
                setLoading(true);
                const {
                    data: { user },
                } = await supabase.auth.getUser();
                if (!user || !isMounted) return;

                setUserId(user.id);

                // Fetch from user_notifications table
                const { data, error } = await supabase
                    .from('user_notifications')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false })
                    .limit(30);

                if (error) {
                    console.warn('Could not fetch notifications:', error.message);
                    return;
                }

                if (data && isMounted) {
                    setNotifications(data as NotificationItem[]);
                }
            } catch (err) {
                console.error('Notification error:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void fetchNotifications();

        return () => {
            isMounted = false;
        };
    }, [isOpen, supabase]);

    // ⚡ Realtime Channel: Listen for new alerts live while drawer is open
    useEffect(() => {
        if (!userId || !isOpen) return;

        const channel = supabase
            .channel(`drawer_notifications_${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'user_notifications',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    const newAlert = payload.new as NotificationItem;
                    setNotifications((prev) => [newAlert, ...prev.filter((n) => n.id !== newAlert.id)]);
                }
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'user_notifications',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    const updated = payload.new as NotificationItem;
                    setNotifications((prev) =>
                        prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n))
                    );
                }
            )
            .subscribe();

        return () => {
            void supabase.removeChannel(channel);
        };
    }, [userId, isOpen, supabase]);

    const handleMarkAsRead = async (item: NotificationItem) => {
        const targetUrl = item.action_url || item.link;

        if (item.is_read) {
            if (targetUrl) {
                onClose();
                router.push(targetUrl);
            }
            return;
        }

        // Optimistic UI update
        setNotifications((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );

        try {
            await supabase.from('user_notifications').update({ is_read: true }).eq('id', item.id);
        } catch (err) {
            console.error('Failed to mark read:', err);
        }

        if (targetUrl) {
            onClose();
            router.push(targetUrl);
        }
    };

    const handleMarkAllRead = async () => {
        const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
        if (unreadIds.length === 0) return;

        try {
            setMarkingAll(true);
            setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
            await supabase
                .from('user_notifications')
                .update({ is_read: true })
                .in('id', unreadIds);
        } catch (err) {
            console.error('Error marking all as read:', err);
        } finally {
            setMarkingAll(false);
        }
    };

    if (!isOpen) return null;

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    return (
        <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-200">
            {/* Backdrop Blur */}
            <div
                onClick={onClose}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm cursor-pointer"
            />

            {/* Slide-out Drawer Container */}
            <aside className="relative z-10 w-full max-w-sm h-full bg-[#080D11]/95 backdrop-blur-2xl border-l border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.8)] flex flex-col justify-between animate-in slide-in-from-right duration-300">

                {/* ── DRAWER HEADER ── */}
                <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-[#2DD4BF]">
                            <Bell className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                                <span>Notifications</span>
                                {unreadCount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-black shadow-[0_0_8px_#f43f5e]">
                                        {unreadCount} New
                                    </span>
                                )}
                            </h2>
                            <p className="text-[10px] text-[#94A3B8]">Hostel updates & alerts</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                            <button
                                onClick={handleMarkAllRead}
                                disabled={markingAll}
                                className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-white/70 hover:text-white text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition cursor-pointer"
                                title="Mark all as read"
                            >
                                <CheckCheck className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                <span className="text-[10px]">Read all</span>
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/10 text-white/70 hover:text-white flex items-center justify-center active:scale-95 transition cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* ── PWA INSTALL HELPER PILL ── */}
                {onOpenPwaModal && (
                    <div className="px-4 pt-3">
                        <button
                            onClick={onOpenPwaModal}
                            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-teal-500/10 via-cyan-500/10 to-transparent border border-teal-500/30 flex items-center justify-between text-left group active:scale-[0.98] transition cursor-pointer"
                        >
                            <div className="flex items-center gap-2">
                                <Smartphone className="w-4 h-4 text-[#2DD4BF]" />
                                <div>
                                    <p className="text-[11px] font-bold text-white group-hover:text-[#2DD4BF] transition">
                                        Enable Lockscreen Alerts
                                    </p>
                                    <p className="text-[9px] text-[#94A3B8]">
                                        Install app to phone for 10 AM &amp; 3 PM cycle alerts
                                    </p>
                                </div>
                            </div>
                            <ChevronRight className="w-3.5 h-3.5 text-white/40 group-hover:text-white transition" />
                        </button>
                    </div>
                )}

                {/* ── NOTIFICATIONS FEED ── */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {loading ? (
                        <div className="h-64 flex flex-col items-center justify-center gap-2 text-white/50">
                            <Loader2 className="w-6 h-6 text-[#2DD4BF] animate-spin" />
                            <p className="text-xs font-mono">Syncing alerts...</p>
                        </div>
                    ) : notifications.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                            <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-center text-white/30">
                                <Bell className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-sm font-bold text-white">All Caught Up!</h3>
                                <p className="text-xs text-[#94A3B8] max-w-[200px]">
                                    No new notifications. We&apos;ll ping you on your cycle days or when admin resolves your ticket!
                                </p>
                            </div>
                        </div>
                    ) : (
                        notifications.map((item) => {
                            const isUnread = !item.is_read;
                            const isBroadcast = item.type === 'admin_broadcast' || item.type === 'announcement';
                            const isCycle = item.type === 'cycle_reminder';
                            const isFoundTag = item.type === 'lost_found_tag' || item.type === 'lost_found';
                            const isReport = item.type === 'report_update' || item.type === 'helpdesk';
                            const isCounter = item.type === 'counter';
                            const isAssignment = item.type === 'assignment_update';

                            const targetUrl = item.action_url || item.link;

                            return (
                                <div
                                    key={item.id}
                                    onClick={() => handleMarkAsRead(item)}
                                    className={`relative overflow-hidden p-3.5 rounded-2xl border transition-all cursor-pointer active:scale-[0.98] ${isUnread
                                        ? 'bg-white/[0.06] border-white/20 shadow-md pl-4'
                                        : 'bg-white/[0.02] border-white/5 text-white/70 hover:bg-white/[0.04]'
                                        }`}
                                >
                                    {/* Left Unread Accent Bar + Top-Right Dot */}
                                    {isUnread && (
                                        <>
                                            <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#2DD4BF] shadow-[0_0_8px_#2DD4BF]" />
                                            <span className="absolute top-3.5 right-3.5 w-2 h-2 rounded-full bg-[#2DD4BF] shadow-[0_0_8px_#2DD4BF]" />
                                        </>
                                    )}

                                    {/* Type Pill */}
                                    <div className="flex items-center gap-1.5 text-[10px] pb-1.5">
                                        {isReport && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                                                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                                                <span>HELPDESK UPDATE</span>
                                            </span>
                                        )}
                                        {isBroadcast && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                                                <Megaphone className="w-3 h-3 text-rose-400" />
                                                <span>OFFICIAL NOTICE</span>
                                            </span>
                                        )}
                                        {isCycle && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-teal-500/20 text-[#2DD4BF] border border-teal-500/30 flex items-center gap-1">
                                                <Calendar className="w-3 h-3 text-[#2DD4BF]" />
                                                <span>CYCLE REMINDER</span>
                                            </span>
                                        )}
                                        {isFoundTag && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                                <Tag className="w-3 h-3 text-amber-400" />
                                                <span>LOST &amp; FOUND{item.tag_laundry_number ? ` #${item.tag_laundry_number}` : ''}</span>
                                            </span>
                                        )}
                                        {isCounter && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-orange-500/20 text-orange-300 border border-orange-500/30 flex items-center gap-1">
                                                <Clock className="w-3 h-3 text-orange-400" />
                                                <span>COUNTER ALERT</span>
                                            </span>
                                        )}
                                        {isAssignment && (
                                            <span className="px-2 py-0.5 rounded-full font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                                                <ShieldCheck className="w-3 h-3 text-sky-400" />
                                                <span>ASSIGNMENT UPDATE</span>
                                            </span>
                                        )}

                                        <span className="text-[10px] text-[#94A3B8] font-mono ml-auto pr-3">
                                            {formatTimeAgo(item.created_at)}
                                        </span>
                                    </div>

                                    {/* Content */}
                                    <h4 className="text-xs font-bold text-white leading-snug">
                                        {item.title}
                                    </h4>
                                    <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">
                                        {item.message}
                                    </p>

                                    {/* Action link hint */}
                                    {targetUrl && (
                                        <div className="pt-2 mt-1 flex items-center text-[10px] font-semibold text-[#2DD4BF]">
                                            <span>View details</span>
                                            <ChevronRight className="w-3 h-3 ml-0.5" />
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* ── DRAWER FOOTER ── */}
                <div className="p-3 border-t border-white/10 text-center">
                    <p className="text-[10px] font-mono text-[#94A3B8]">
                        JIIT Hostel Laundry Alerts
                    </p>
                </div>
            </aside>
        </div>
    );
}