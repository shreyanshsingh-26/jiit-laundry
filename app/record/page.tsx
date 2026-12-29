/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef, useMemo, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import NotificationDrawer from '@/app/components/NotificationDrawer';
import StudentNavbar from '@/app/components/StudentNavbar';
import { useToast } from '@/app/components/AppToast';
import {
    Bell,
    Settings,
    PlusCircle,
    FileText,
    Clock,
    CalendarDays,
    ShieldCheck,
    ThumbsUp,
    Camera,
    Image as ImageIcon,
    Download,
    Share2,
    ZoomIn,
    Loader2,
    X,
    CreditCard,
    Zap,
    Trash2,
    AlertTriangle,
    ShieldAlert,
    Flag,
    WifiOff,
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

interface LaundryAssignment {
    id?: string;
    user_id?: string;
    laundry_number: string;
    cycle_days?: LaundryCycle;
    cycle?: LaundryCycle;
    status: string;
    card_image_url?: string | null;
}

interface CounterOverride {
    id?: string;
    is_override: boolean;
    reason?: string;
    updated_at?: string;
    expires_at?: string | null;
}

async function compressImage(file: File, maxDim = 1280, quality = 0.8): Promise<Blob | File> {
    if (file.size < 500 * 1024) return file;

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
                    if (width > maxDim) { height = Math.round((height * maxDim) / width); width = maxDim; }
                } else {
                    if (height > maxDim) { width = Math.round((width * maxDim) / height); height = maxDim; }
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

// Persistent Storage Helpers (LocalStorage with fallback)
const safeGet = (key: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
        return localStorage.getItem(key) || sessionStorage.getItem(key);
    } catch {
        return null;
    }
};

const safeSet = (key: string, value: string) => {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, value);
        sessionStorage.setItem(key, value);
    } catch { /* ignore */ }
};

export default function RecordPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    // Hydration guard to ensure zero hydration mismatch
    const mounted = useSyncExternalStore(() => () => { }, () => true, () => false);

    // Online/Offline detection for Basement Mode
    const [isOffline, setIsOffline] = useState<boolean>(() => {
        if (typeof window !== 'undefined') return !navigator.onLine;
        return false;
    });

    const [userId, setUserId] = useState<string | null>(() => safeGet('jiit_record_user_id'));

    const [studentName, setStudentName] = useState<string>(() => {
        return safeGet('jiit_record_name_cache') || 'Student';
    });

    const [assignment, setAssignment] = useState<LaundryAssignment | null>(() => {
        const cached = safeGet('jiit_record_assign_cache');
        if (cached) {
            try { return JSON.parse(cached); } catch { /* ignore */ }
        }
        return null;
    });

    const [slips, setSlips] = useState<LaundrySlip[]>(() => {
        const cached = safeGet('jiit_record_slips_cache');
        if (cached) {
            try { return JSON.parse(cached); } catch { /* ignore */ }
        }
        return [];
    });

    const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
        const cached = safeGet('jiit_record_ann_cache');
        if (cached) {
            try { return JSON.parse(cached); } catch { /* ignore */ }
        }
        return [];
    });

    const [counterOverride, setCounterOverride] = useState<CounterOverride | null>(() => {
        const cached = safeGet('jiit_record_override_cache');
        if (cached) {
            try { return JSON.parse(cached); } catch { /* ignore */ }
        }
        return null;
    });

    const [loading, setLoading] = useState<boolean>(() => {
        const hasAssign = Boolean(safeGet('jiit_record_assign_cache'));
        return !hasAssign;
    });

    const [now, setNow] = useState(new Date());
    const carouselRef = useRef<HTMLDivElement>(null);
    const [zoomImage, setZoomImage] = useState<string | null>(null);
    const [showSameDayModal, setShowSameDayModal] = useState(false);
    const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
    const [slipToDelete, setSlipToDelete] = useState<LaundrySlip | null>(null);
    const [deletingSlip, setDeletingSlip] = useState(false);
    const [uploadingSlip, setUploadingSlip] = useState(false);
    const [uploadingCard, setUploadingCard] = useState(false);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);

    const slipInputRef = useRef<HTMLInputElement>(null);
    const cardInputRef = useRef<HTMLInputElement>(null);

    // Notification unread count state
    const [unreadCount, setUnreadCount] = useState(0);
    const { showToast } = useToast();
    const pushDisabledBanner = useSyncExternalStore(
        () => () => { },
        () => {
            if (typeof window === 'undefined' || !('Notification' in window)) return false;
            return localStorage.getItem('push_notifications_enabled') === 'false' || Notification.permission === 'denied';
        },
        () => false
    );

    // Real-time network status listeners
    useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    // Helper for audit activity logging
    const logActivity = async (eventType: string, description: string, meta: Record<string, unknown> = {}) => {
        if (!userId || isOffline) return;
        try {
            await supabase.from('activity_logs').insert({
                user_id: userId,
                actor_name: studentName || 'Student',
                event_type: eventType,
                description,
                meta,
                created_at: new Date().toISOString(),
            });
        } catch (err) {
            console.error('Failed to log student activity:', err);
        }
    };

    // Fetch unread count & listen to Realtime alerts
    useEffect(() => {
        if (isOffline) return;
        let isMounted = true;

        async function fetchUnread() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user || !isMounted) return;

                const { count } = await supabase
                    .from('user_notifications')
                    .select('*', { count: 'exact', head: true })
                    .eq('user_id', user.id)
                    .eq('is_read', false);

                if (isMounted) setUnreadCount(count || 0);
            } catch (err) {
                console.error('Error fetching notification count:', err);
            }
        }

        void fetchUnread();

        const channel = supabase
            .channel('record_bell_alerts')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'user_notifications',
                },
                (payload) => {
                    void fetchUnread();
                    const row = payload.new as { type?: string } | undefined;
                    if (row?.type === 'assignment_update') {
                        window.dispatchEvent(new CustomEvent('jiit-assignment-updated'));
                    }
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            void supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOffline]);

    useEffect(() => {
        async function fetchAnnouncementsList() {
            if (!navigator.onLine) return;
            try {
                const todayIso = new Date().toISOString();
                const { data: annData } = await supabase
                    .from('announcements')
                    .select('*')
                    .gt('expires_at', todayIso);
                if (annData) {
                    const sorted = [...annData].sort((a, b) => {
                        if (Boolean(a.is_urgent) !== Boolean(b.is_urgent)) {
                            return a.is_urgent ? -1 : 1;
                        }
                        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
                    });
                    setAnnouncements(sorted);
                    safeSet('jiit_record_ann_cache', JSON.stringify(sorted));
                }
            } catch (e) {
                console.warn('Announcements fetch skipped (offline)', e);
            }
        }

        async function loadData() {
            // If offline in the basement, rely smoothly on cached data
            if (!navigator.onLine) {
                setIsOffline(true);
                setLoading(false);
                return;
            }

            try {
                const { data: { user }, error: authErr } = await supabase.auth.getUser();
                if (authErr || !user) {
                    // If we have cached offline card data, don't boot user to login
                    if (assignment) {
                        setIsOffline(true);
                        setLoading(false);
                        return;
                    }
                    router.replace('/login');
                    return;
                }

                setUserId(user.id);
                safeSet('jiit_record_user_id', user.id);

                const isPreview = typeof window !== 'undefined' && window.location.search.includes('preview=student');
                if (!isPreview) {
                    const meRes = await fetch('/api/auth/me').catch(() => null);
                    if (meRes?.ok) {
                        const meData = await meRes.json();
                        if (meData.isAdmin) {
                            router.replace('/admin');
                            return;
                        }
                    }
                }

                const { data: profData } = await supabase
                    .from('profiles').select('*').eq('id', user.id).maybeSingle();
                if (!profData && !assignment) { router.replace('/onboarding'); return; }
                if (profData?.full_name) {
                    setStudentName(profData.full_name);
                    safeSet('jiit_record_name_cache', profData.full_name);
                }

                const { data: assignData } = await supabase
                    .from('laundry_assignments').select('*')
                    .eq('user_id', user.id).eq('status', 'active').maybeSingle();
                if (assignData) {
                    setAssignment((prev) => {
                        if (prev && (prev.cycle_days !== assignData.cycle_days || prev.laundry_number !== assignData.laundry_number)) {
                            const cycleChanged = prev.cycle_days !== assignData.cycle_days;
                            const numChanged = prev.laundry_number !== assignData.laundry_number;
                            const label = cycleDaysMap[(assignData.cycle_days || 'mon_thu') as LaundryCycle]?.label || 'Updated';
                            const title = cycleChanged && !numChanged
                                ? 'Laundry Cycle Updated by Admin 🧺'
                                : numChanged && !cycleChanged
                                    ? 'Laundry Number Updated by Admin 🧺'
                                    : 'Laundry Details Updated by Admin 🧺';
                            const subtitle = cycleChanged && !numChanged
                                ? `Laundry cycle updated to ${label} (Tag #${assignData.laundry_number})`
                                : `Laundry tag updated to #${assignData.laundry_number} (${label})`;
                            showToast({ title, subtitle, variant: 'info' });
                        }
                        safeSet('jiit_record_assign_cache', JSON.stringify(assignData));
                        return assignData;
                    });
                }

                // 14-Day Rolling Auto-Purge
                const nowIso = new Date().toISOString();

                const { data: expiredSlips } = await supabase
                    .from('laundry_slips')
                    .select('id, file_path')
                    .eq('user_id', user.id)
                    .lt('expires_at', nowIso);

                if (expiredSlips && expiredSlips.length > 0) {
                    const filePaths: string[] = [];
                    const expiredIds: string[] = [];
                    for (const s of expiredSlips) {
                        if (s.file_path) filePaths.push(s.file_path);
                        if (s.id) expiredIds.push(s.id);
                    }

                    if (filePaths.length > 0) {
                        await supabase.storage.from('laundry-slips').remove(filePaths);
                    }

                    if (expiredIds.length > 0) {
                        await supabase.from('laundry_slips').delete().in('id', expiredIds);
                    }
                }

                const { data: slipsData } = await supabase
                    .from('laundry_slips')
                    .select('*')
                    .eq('user_id', user.id)
                    .gt('expires_at', nowIso)
                    .order('laundry_date', { ascending: false })
                    .order('created_at', { ascending: false });

                if (slipsData) {
                    setSlips(slipsData);
                    safeSet('jiit_record_slips_cache', JSON.stringify(slipsData));
                }

                await fetchAnnouncementsList();

                const { data: overrideData } = await supabase
                    .from('counter_overrides')
                    .select('*')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();
                if (overrideData) {
                    setCounterOverride(overrideData as CounterOverride);
                    safeSet('jiit_record_override_cache', JSON.stringify(overrideData));
                }
            } catch (err) {
                console.warn('Network issue loading data (using offline cache):', err);
                setIsOffline(true);
            } finally {
                setLoading(false);
            }
        }

        loadData();
        const timer = setInterval(() => setNow(new Date()), 30000);

        const refreshAssignment = async () => {
            if (!navigator.onLine) return;
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;
                const { data: assignData } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('user_id', user.id)
                    .eq('status', 'active')
                    .maybeSingle();
                if (assignData) {
                    setAssignment((prev) => {
                        if (prev && (prev.cycle_days !== assignData.cycle_days || prev.laundry_number !== assignData.laundry_number)) {
                            const cycleChanged = prev.cycle_days !== assignData.cycle_days;
                            const numChanged = prev.laundry_number !== assignData.laundry_number;
                            const label = cycleDaysMap[(assignData.cycle_days || 'mon_thu') as LaundryCycle]?.label || 'Updated';
                            const title = cycleChanged && !numChanged
                                ? 'Laundry Cycle Updated by Admin 🧺'
                                : numChanged && !cycleChanged
                                    ? 'Laundry Number Updated by Admin 🧺'
                                    : 'Laundry Details Updated by Admin 🧺';
                            const subtitle = cycleChanged && !numChanged
                                ? `Laundry cycle updated to ${label} (Tag #${assignData.laundry_number})`
                                : `Laundry tag updated to #${assignData.laundry_number} (${label})`;
                            showToast({ title, subtitle, variant: 'info' });
                        }
                        safeSet('jiit_record_assign_cache', JSON.stringify(assignData));
                        return assignData;
                    });
                }
            } catch {
                // ignore transient network errors on resume
            }
        };

        const handleVisibilityOrFocus = () => {
            if (document.visibilityState === 'visible') {
                void refreshAssignment();
                void fetchAnnouncementsList();
                void supabase
                    .from('counter_overrides')
                    .select('*')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle()
                    .then(({ data }) => {
                        if (data) {
                            setCounterOverride(data as CounterOverride);
                            safeSet('jiit_record_override_cache', JSON.stringify(data));
                        }
                    });
            }
        };

        window.addEventListener('focus', handleVisibilityOrFocus);
        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        window.addEventListener('jiit-assignment-updated', refreshAssignment);

        if (!navigator.onLine) {
            return () => {
                clearInterval(timer);
                window.removeEventListener('focus', handleVisibilityOrFocus);
                document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
                window.removeEventListener('jiit-assignment-updated', refreshAssignment);
            };
        }

        const realtimeChannel = supabase
            .channel('student_dashboard_realtime')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'counter_overrides' },
                (payload) => {
                    if (payload.new) {
                        setCounterOverride(payload.new as CounterOverride);
                        safeSet('jiit_record_override_cache', JSON.stringify(payload.new));
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'announcements' },
                (payload) => {
                    void fetchAnnouncementsList();
                    if (payload.eventType === 'INSERT') {
                        const newAnn = payload.new as Announcement | undefined;
                        if (newAnn?.title && newAnn.created_by !== userId) {
                            showToast({
                                title: newAnn.author_name?.toLowerCase().includes('admin')
                                    ? `Notice by Admin: ${newAnn.title} 📢`
                                    : `New Laundry Notice: ${newAnn.title} 📢`,
                                subtitle: newAnn.message || 'Check the Flash Noticeboard for details.',
                                variant: newAnn.is_urgent ? 'warning' : 'info',
                            });
                        }
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'laundry_assignments' },
                (payload) => {
                    const updated = payload.new as LaundryAssignment | undefined;
                    if (updated?.id && updated.status === 'active') {
                        setAssignment((prev) => {
                            if (prev && prev.user_id !== updated.user_id) return prev;
                            if (prev && (prev.cycle_days !== updated.cycle_days || prev.laundry_number !== updated.laundry_number)) {
                                const cycleChanged = prev.cycle_days !== updated.cycle_days;
                                const numChanged = prev.laundry_number !== updated.laundry_number;
                                const label = cycleDaysMap[(updated.cycle_days || 'mon_thu') as LaundryCycle]?.label || 'Updated';
                                const title = cycleChanged && !numChanged
                                    ? 'Laundry Cycle Updated by Admin 🧺'
                                    : numChanged && !cycleChanged
                                        ? 'Laundry Number Updated by Admin 🧺'
                                        : 'Laundry Details Updated by Admin 🧺';
                                const subtitle = cycleChanged && !numChanged
                                    ? `Laundry cycle updated to ${label} (Tag #${updated.laundry_number})`
                                    : `Laundry tag updated to #${updated.laundry_number} (${label})`;
                                showToast({ title, subtitle, variant: 'info' });
                            }
                            safeSet('jiit_record_assign_cache', JSON.stringify(updated));
                            return updated;
                        });
                    } else {
                        void refreshAssignment();
                    }
                }
            )
            .subscribe();

        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', handleVisibilityOrFocus);
            document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
            window.removeEventListener('jiit-assignment-updated', refreshAssignment);
            void supabase.removeChannel(realtimeChannel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router]);

    const cycleDaysMap: Record<LaundryCycle, { days: number[]; label: string }> = {
        mon_thu: { days: [1, 4], label: 'Mon / Thu' },
        tue_fri: { days: [2, 5], label: 'Tue / Fri' },
        wed_sat: { days: [3, 6], label: 'Wed / Sat' },
    };

    const currentCycle: LaundryCycle = (assignment?.cycle_days || assignment?.cycle || 'mon_thu') as LaundryCycle;
    const cycleInfo = cycleDaysMap[currentCycle] || cycleDaysMap.mon_thu;
    const todayDay = now.getDay();
    const isTodayCycleDay = cycleInfo.days.includes(todayDay);

    const isOverrideExpired = counterOverride?.expires_at
        ? new Date(counterOverride.expires_at).getTime() <= now.getTime()
        : false;
    const isCounterOverridden = Boolean(counterOverride?.is_override) && !isOverrideExpired;
    const overrideReason = counterOverride?.reason || 'Counter closed by hostel administration today.';

    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const openMinutes = 16 * 60;       // 4:00 PM (960m)
    const closeMinutes = 18 * 60 + 30; // 6:30 PM (1110m)

    const isCounterOpen = !isCounterOverridden && isTodayCycleDay && currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
    const isBeforeOpen = !isCounterOverridden && isTodayCycleDay && currentMinutes < openMinutes;
    const isAfterClose = !isCounterOverridden && isTodayCycleDay && currentMinutes > closeMinutes;

    const rawOpenDiff = Math.max(0, openMinutes - currentMinutes);
    const openingHrs = Math.floor(rawOpenDiff / 60);
    const openingMinsVal = rawOpenDiff % 60;

    const rawElapsed = Math.max(0, currentMinutes - openMinutes);
    const rawRemaining = Math.max(0, closeMinutes - currentMinutes);
    const isClosingSoon = isCounterOpen && rawRemaining <= 30;
    const totalSlotMinutes = closeMinutes - openMinutes;
    const counterProgress = !isCounterOpen
        ? 0
        : Math.min(100, Math.max(0, (rawElapsed / totalSlotMinutes) * 100));

    const closingHrs = Math.floor(rawRemaining / 60);
    const closingMins = rawRemaining % 60;
    const closingCountdownText = closingHrs > 0 ? `${closingHrs}h ${closingMins}m left` : `${closingMins}m left`;

    const glowViaColor = isCounterOverridden
        ? 'via-rose-500'
        : isAfterClose
            ? 'via-red-500'
            : isBeforeOpen
                ? 'via-cyan-400'
                : isCounterOpen
                    ? (isClosingSoon ? 'via-red-500' : 'via-fuchsia-400')
                    : 'via-[#2DD4BF]';

    const statusTextColor = isCounterOverridden
        ? '#fb7185'
        : isAfterClose
            ? '#f87171'
            : isBeforeOpen
                ? '#22d3ee'
                : isCounterOpen
                    ? (isClosingSoon ? '#f87171' : '#e879f9')
                    : '#2DD4BF';

    const statusDotClass = isCounterOverridden
        ? 'bg-rose-500 shadow-[0_0_10px_#f43f5e]'
        : isAfterClose
            ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
            : isBeforeOpen
                ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                : isCounterOpen
                    ? (isClosingSoon ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-fuchsia-400 shadow-[0_0_8px_#e879f9]')
                    : 'bg-sky-400';

    let nextCycleDayName = 'Upcoming cycle';
    const days = cycleInfo.days;
    for (let i = 1; i <= 7; i++) {
        const target = (todayDay + i) % 7;
        if (days.includes(target)) {
            const nextDate = new Date(now);
            nextDate.setDate(now.getDate() + i);
            nextCycleDayName = nextDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            break;
        }
    }

    const handleUpvote = async (ann: Announcement) => {
        if (isOffline) {
            showToast({ title: 'Offline in Basement Mode', subtitle: 'Cannot verify notices without internet.', variant: 'warning' });
            return;
        }
        if (!userId) return;
        if (ann.created_by === userId) return;

        const currentUpvoters = Array.isArray(ann.upvoters) ? ann.upvoters : [];
        const alreadyUpvoted = currentUpvoters.includes(userId);
        const newUpvoters = alreadyUpvoted
            ? currentUpvoters.filter((id) => id !== userId)
            : [...currentUpvoters, userId];
        const newCount = alreadyUpvoted
            ? Math.max(0, (ann.upvotes_count || 1) - 1)
            : (ann.upvotes_count || 0) + 1;

        setAnnouncements((prev) =>
            prev.map((item) => (item.id === ann.id ? { ...item, upvotes_count: newCount, upvoters: newUpvoters } : item))
        );

        const { error } = await supabase
            .from('announcements')
            .update({
                upvotes_count: newCount,
                upvoters: newUpvoters,
            })
            .eq('id', ann.id);

        if (error) {
            console.error('Supabase upvote error:', error);
            setAnnouncements((prev) =>
                prev.map((item) => (item.id === ann.id ? { ...item, upvotes_count: ann.upvotes_count, upvoters: ann.upvoters } : item))
            );
            showToast({ title: 'Could not verify notice', subtitle: error.message, variant: 'error' });
        }
    };

    const handleCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (isOffline) {
            showToast({ title: 'Offline in Basement Mode', subtitle: 'Reconnect to upload a new card photo.', variant: 'warning' });
            return;
        }
        const file = e.target.files?.[0];
        if (!file || !userId) return;
        try {
            setUploadingCard(true);

            try {
                const { data: existingFiles } = await supabase.storage
                    .from('laundry-cards')
                    .list(userId);

                if (existingFiles && existingFiles.length > 0) {
                    const filesToDelete = existingFiles.map((f) => `${userId}/${f.name}`);
                    await supabase.storage
                        .from('laundry-cards')
                        .remove(filesToDelete);
                }
            } catch (cleanupErr) {
                console.warn('Could not remove old card file:', cleanupErr);
            }

            const compressedBlob = await compressImage(file, 1280, 0.85);
            const fileName = `${userId}/physical_card_${Date.now()}.jpg`;
            const { error: uploadErr } = await supabase.storage
                .from('laundry-cards')
                .upload(fileName, compressedBlob, { contentType: 'image/jpeg', upsert: true });
            if (uploadErr) throw uploadErr;

            const { data: urlData } = supabase.storage.from('laundry-cards').getPublicUrl(fileName);
            const { error: dbErr } = await supabase
                .from('laundry_assignments')
                .update({ card_image_url: urlData.publicUrl })
                .eq('user_id', userId)
                .eq('status', 'active');
            if (dbErr) throw dbErr;

            await logActivity(
                'card_photo_uploaded',
                `Uploaded Physical Laundry Card Photo (#${assignment?.laundry_number || 'Card'})`,
                { laundry_number: assignment?.laundry_number }
            );

            setAssignment((prev) => {
                const updated = prev ? { ...prev, card_image_url: urlData.publicUrl } : null;
                if (updated) {
                    safeSet('jiit_record_assign_cache', JSON.stringify(updated));
                }
                return updated;
            });
        } catch (err: unknown) {
            console.error('Card upload failed:', err);
            const msg = err instanceof Error ? err.message : 'Could not upload laundry card photo.';
            showToast({ title: 'Card upload failed', subtitle: msg, variant: 'error' });
        } finally {
            setUploadingCard(false);
            e.target.value = '';
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (isOffline) {
            showToast({ title: 'Offline in Basement Mode', subtitle: 'Slip uploads require an active internet connection.', variant: 'warning' });
            return;
        }
        const file = e.target.files?.[0];
        if (!file) return;
        const todayStr = new Date().toLocaleDateString('en-CA');
        const existingToday = slips.find((s) => s.laundry_date === todayStr);
        if (existingToday) { setPendingUploadFile(file); setShowSameDayModal(true); }
        else { processUpload(file, 'new'); }
        e.target.value = '';
    };

    const processUpload = async (file: File, mode: 'new' | 'replace' | 'additional') => {
        if (!userId) return;
        if (isOffline) {
            showToast({ title: 'Offline in Basement Mode', subtitle: 'Cannot upload slip without internet.', variant: 'warning' });
            return;
        }
        try {
            setUploadingSlip(true);
            setShowSameDayModal(false);
            const compressedBlob = await compressImage(file, 1280, 0.8);
            const todayStr = new Date().toLocaleDateString('en-CA');
            const fileName = `${userId}/${Date.now()}_slip.jpg`;
            const { error: uploadErr } = await supabase.storage
                .from('laundry-slips').upload(fileName, compressedBlob, { contentType: 'image/jpeg', upsert: true });
            if (uploadErr) throw uploadErr;

            const { data: urlData } = supabase.storage.from('laundry-slips').getPublicUrl(fileName);
            const publicUrl = urlData.publicUrl;
            const expDate = new Date();
            expDate.setDate(expDate.getDate() + 14);

            const label = mode === 'additional' ? 'Additional Slip' : 'Main Slip';

            if (mode === 'replace') {
                const existingToday = slips.find((s) => s.laundry_date === todayStr);
                if (existingToday) {
                    await supabase.from('laundry_slips')
                        .update({ file_path: fileName, file_url: publicUrl, created_at: new Date().toISOString() })
                        .eq('id', existingToday.id);
                    setSlips((prev) => {
                        const updated = prev.map((s) => s.id === existingToday.id ? { ...s, file_path: fileName, file_url: publicUrl } : s);
                        safeSet('jiit_record_slips_cache', JSON.stringify(updated));
                        return updated;
                    });
                }
            } else {
                const { data: newSlip } = await supabase.from('laundry_slips')
                    .insert({ user_id: userId, laundry_date: todayStr, slip_label: label, file_path: fileName, file_url: publicUrl, expires_at: expDate.toISOString() })
                    .select().single();
                if (newSlip) {
                    setSlips((prev) => {
                        const updated = [newSlip, ...prev];
                        safeSet('jiit_record_slips_cache', JSON.stringify(updated));
                        return updated;
                    });
                }
            }

            await logActivity(
                'slip_uploaded',
                `Uploaded Laundry Slip for ${todayStr} (${label})`,
                { laundry_date: todayStr, slip_label: label, mode }
            );
            showToast({
                title: mode === 'replace' ? 'Slip replaced! 📄' : 'Slip saved to vault! 📄',
                subtitle: `Logged for ${todayStr}`,
                variant: 'success',
            });

        } catch (err) {
            console.error('Slip upload failed:', err);
            showToast({ title: 'Slip upload failed', subtitle: 'Please check your connection and try again.', variant: 'error' });
        } finally {
            setUploadingSlip(false);
            setPendingUploadFile(null);
        }
    };

    const confirmDeleteSlip = async () => {
        if (!slipToDelete) return;
        if (isOffline) {
            showToast({ title: 'Offline in Basement Mode', subtitle: 'Cannot delete slip without internet.', variant: 'warning' });
            return;
        }
        try {
            setDeletingSlip(true);
            if (slipToDelete.file_path) {
                await supabase.storage.from('laundry-slips').remove([slipToDelete.file_path]);
            }
            const { error } = await supabase.from('laundry_slips').delete().eq('id', slipToDelete.id);
            if (error) throw error;

            await logActivity(
                'slip_deleted',
                `Deleted Laundry Slip for ${slipToDelete.laundry_date}`,
                { laundry_date: slipToDelete.laundry_date, slip_id: slipToDelete.id }
            );

            setSlips((prev) => {
                const updated = prev.filter((s) => s.id !== slipToDelete.id);
                safeSet('jiit_record_slips_cache', JSON.stringify(updated));
                return updated;
            });
            setSlipToDelete(null);
            showToast({
                title: 'Slip deleted 🗑️',
                subtitle: `Removed slip dated ${slipToDelete.laundry_date}`,
                variant: 'warning',
            });
        } catch (err) {
            console.error('Delete slip failed:', err);
            showToast({ title: 'Could not delete slip', subtitle: 'Please try again.', variant: 'error' });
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
            a.href = blobUrl; a.download = filename;
            document.body.appendChild(a); a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
        } catch { window.open(url, '_blank'); }
    };

    const handleShare = async (title: string, text: string, url: string) => {
        if (typeof navigator !== 'undefined' && navigator.share) {
            try { await navigator.share({ title, text, url }); } catch { /* dismissed */ }
        } else if (typeof window !== 'undefined') {
            const formatted = `🧺 *JIIT Laundry Record*\n\n${text}\n\n🔗 ${url}`;
            window.open(`https://wa.me/?text=${encodeURIComponent(formatted)}`, '_blank');
        }
    };

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col justify-between pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[350px] bg-gradient-to-b from-[#2DD4BF]/12 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/2 right-[-80px] w-64 h-64 bg-[#0D9488]/10 rounded-full blur-[90px] pointer-events-none z-0" />

            <input type="file" ref={slipInputRef} accept="image/*" capture="environment" onChange={handleFileSelect} className="hidden" />
            <input type="file" ref={cardInputRef} accept="image/*" capture="environment" onChange={handleCardUpload} className="hidden" />

            {/* ====== HEADER ====== */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden glass-panel flex items-center justify-center p-0.5 border border-white/20">
                        <img src="/logo.png" alt="Logo" className="w-full h-full object-cover rounded-[10px]" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] text-[#2DD4BF] font-mono font-semibold tracking-wider">HOSTEL {new Date().getFullYear()}</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* Header Basement Mode Badge */}
                    {isOffline && (
                        <div className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-pink-400/45 text-pink-300 text-[9px] font-mono font-bold flex items-center gap-1 animate-pulse">
                            <WifiOff className="w-2.5 h-2.5 text-pink-400" />
                            <span>Offline</span>
                        </div>
                    )}
                    <button onClick={() => router.push('/report')} className="px-2.5 py-1.5 rounded-full glass-panel border border-amber-500/30 text-amber-300 hover:text-amber-200 hover:border-amber-400/50 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /><span>Report</span>
                    </button>
                    <button
                        onClick={() => {
                            setUnreadCount(0);
                            setIsNotificationOpen(true);
                        }}
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center relative active:scale-95 transition cursor-pointer ${unreadCount > 0
                            ? 'border-amber-400/50 bg-amber-500/10 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                            : 'border-white/15 bg-white/[0.06]'
                            }`}
                        style={{ backdropFilter: 'blur(10px)' }}
                        title="Open Notifications"
                    >
                        <Bell
                            className={`w-4 h-4 transition ${unreadCount > 0
                                ? 'text-amber-400 drop-shadow-[0_0_8px_rgba(245,158,11,0.8)]'
                                : 'text-[#2DD4BF]'
                                }`}
                        />

                        {unreadCount > 0 && (
                            <span className="absolute -top-1 -right-1 flex items-center justify-center">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                <span className="relative min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-[9px] font-mono flex items-center justify-center shadow-lg border border-[#070B0E]">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => router.push('/profile')}
                        className="w-8 h-8 rounded-xl glass-panel border border-white/15 flex items-center justify-center active:scale-95 transition cursor-pointer hover:border-[#2DD4BF]/40"
                        title="Settings & Profile"
                    >
                        <Settings className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            <main className="relative z-20 max-w-md w-full mx-auto space-y-4">
                {/* Hydration-safe initial loader */}
                {!mounted || (loading && !assignment && slips.length === 0) ? (
                    <div className="space-y-4 animate-pulse">
                        <div className="h-44 rounded-3xl bg-white/[0.04] border border-white/10" />
                        <div className="h-28 rounded-3xl bg-white/[0.03] border border-white/10" />
                        <div className="h-40 rounded-3xl bg-white/[0.03] border border-white/10" />
                    </div>
                ) : (
                    <>
                        {/* ====== ACTION BANNERS (OFFLINE / PUSH PAUSED) ====== */}
                        {isOffline && (
                            <div className="px-3.5 py-2.5 rounded-2xl bg-rose-500/10 border border-pink-400/35 flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2 min-w-0">
                                    <WifiOff className="w-4 h-4 text-pink-400 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-bold text-pink-200 leading-snug">Offline Mode Active</p>
                                        <p className="text-[10px] text-pink-300/80 leading-snug">Card &amp; slips available offline. Uploads paused.</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {!isOffline && pushDisabledBanner && (
                            <button
                                type="button"
                                onClick={() => router.push('/profile')}
                                className="w-full px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 hover:bg-amber-500/15 transition flex items-center justify-between gap-2.5 text-left cursor-pointer"
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-[11px] font-bold text-amber-200 truncate">Laundry Alerts Are Paused</p>
                                        <p className="text-[10px] text-amber-300/80 truncate">Tap to enable 10 AM &amp; 3 PM cycle reminders</p>
                                    </div>
                                </div>
                                <span className="text-[10px] font-bold text-amber-300 px-2 py-1 rounded-lg bg-amber-500/20 border border-amber-500/30 shrink-0">
                                    Enable
                                </span>
                            </button>
                        )}

                        {/* ====== 1. LIVE STATUS HERO CARD ====== */}
                        <div className={`glass-panel rounded-3xl p-5 border relative overflow-hidden transition-all duration-500
                            ${isCounterOverridden
                                ? 'border-rose-500/40 shadow-[0_0_35px_rgba(244,63,94,0.25)] bg-rose-950/20'
                                : isAfterClose
                                    ? 'border-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.22)]'
                                    : isBeforeOpen
                                        ? 'border-cyan-400/30 shadow-[0_0_30px_rgba(34,211,238,0.22)]'
                                        : isCounterOpen
                                            ? isClosingSoon
                                                ? 'border-red-500/35 shadow-[0_0_30px_rgba(239,68,68,0.25)]'
                                                : 'border-fuchsia-400/30 shadow-[0_0_30px_rgba(217,70,239,0.22)]'
                                            : 'border-teal-500/30 shadow-[0_0_25px_rgba(45,212,191,0.15)]'
                            }`}>
                            {/* TOP + BOTTOM FRAMED ACCENT + SOFT CORNER AURA */}
                            <div className={`absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent ${glowViaColor} to-transparent pointer-events-none z-10`} />
                            <div className={`absolute top-0 left-0 right-0 h-[6px] bg-gradient-to-r from-transparent ${glowViaColor} to-transparent blur-[3px] opacity-80 pointer-events-none z-10`} />
                            <div className={`absolute bottom-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent ${glowViaColor} to-transparent pointer-events-none z-10`} />
                            <div className={`absolute bottom-0 left-0 right-0 h-[6px] bg-gradient-to-r from-transparent ${glowViaColor} to-transparent blur-[3px] opacity-70 pointer-events-none z-10`} />
                            <div className={`absolute -top-10 -right-10 w-44 h-44 rounded-full bg-gradient-to-br ${glowViaColor} to-transparent blur-3xl opacity-15 pointer-events-none z-0`} />

                            {/* Live Status Header */}
                            <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] pb-2 border-b border-white/10 relative z-10">
                                <span className="uppercase tracking-widest font-bold flex items-center gap-1.5" style={{ color: statusTextColor }}>
                                    <span className="relative flex h-2 w-2">
                                        {isCounterOverridden && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />}
                                        {isCounterOpen && <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isClosingSoon ? 'bg-red-400' : 'bg-fuchsia-400'}`} />}
                                        {isBeforeOpen && <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-60" />}
                                        <span className={`relative inline-flex rounded-full h-2 w-2 ${statusDotClass}`} />
                                    </span>
                                    {isCounterOverridden ? 'SPECIAL NOTICE' : 'LIVE STATUS'}
                                </span>
                                <span suppressHydrationWarning className="text-white/70 font-bold flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                    {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>

                            {/* Scenario Body */}
                            <div className="pt-3 pb-1 space-y-2 relative z-10">
                                {isCounterOverridden ? (
                                    (() => {
                                        const expiresDate = counterOverride?.expires_at ? new Date(counterOverride.expires_at) : null;
                                        const isTemporaryPause = expiresDate && (expiresDate.getHours() !== 23);

                                        const remainingMs = expiresDate ? expiresDate.getTime() - now.getTime() : 0;
                                        const remainingMins = Math.max(1, Math.round(remainingMs / 60000));
                                        const reopenTimeStr = expiresDate ? expiresDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

                                        return (
                                            <>
                                                <div className="flex items-center justify-between">
                                                    <h2 className="text-xl font-black text-rose-300 flex items-center gap-2">
                                                        <span className="text-rose-500 animate-pulse">●</span>
                                                        {isTemporaryPause ? 'Counter Temporarily Paused' : 'Counter Closed for Today'}
                                                    </h2>
                                                    {isTemporaryPause && (
                                                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold animate-pulse">
                                                            PAUSED ~{remainingMins}m
                                                        </span>
                                                    )}
                                                </div>

                                                <p className="text-xs text-rose-200/90 leading-relaxed font-medium">
                                                    {isTemporaryPause
                                                        ? `The counter is temporarily paused and is expected to reopen around ${reopenTimeStr}.`
                                                        : 'No further drop-offs or collections today. Normal counter operations resume tomorrow.'}
                                                </p>

                                                <div className="mt-2 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 space-y-1.5 shadow-[0_0_15px_rgba(244,63,94,0.15)]">
                                                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                                                        <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
                                                        <span>Reason: {overrideReason}</span>
                                                    </div>
                                                    <div className="text-[11px] text-zinc-300 leading-normal space-y-1">
                                                        {isTemporaryPause ? (
                                                            <p>Please hold onto your clothes. Operations will resume shortly at approximately <strong className="text-white">{reopenTimeStr}</strong>.</p>
                                                        ) : (
                                                            <>
                                                                <p>
                                                                    • <strong>Washed Clothes Collection:</strong> Students scheduled for today can collect their washed clothes lot tomorrow during counter hours (4:00 PM – 6:30 PM).
                                                                </p>
                                                                <p>
                                                                    • <strong>Normal Operations:</strong> Regular cycle drop-offs will resume tomorrow as per the scheduled day cycle.
                                                                </p>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </>
                                        );
                                    })()
                                ) : isCounterOpen ? (
                                    <>
                                        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
                                            <span className={isClosingSoon ? 'text-red-400 animate-pulse' : 'text-fuchsia-400'}>●</span> Counter Open Now
                                        </h2>
                                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                                            Drop off your clothes before <strong className="text-white">6:30 PM</strong> today.
                                        </p>
                                        <div className="pt-1">
                                            <div className="w-full bg-white/10 h-2.5 rounded-full overflow-hidden p-0.5 border border-white/5">
                                                <div
                                                    className={`h-full rounded-full transition-all duration-500 ${isClosingSoon
                                                        ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-red-500 shadow-[0_0_15px_rgba(239,68,68,0.7)]'
                                                        : 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-400 shadow-[0_0_15px_rgba(217,70,239,0.5)]'
                                                        }`}
                                                    style={{ width: `${counterProgress}%` }}
                                                />
                                            </div>
                                            <div className="flex justify-between items-center text-[10px] font-mono pt-1 text-[#94A3B8]">
                                                <span>Opened 4:00 PM</span>
                                                <span className={`font-bold ${isClosingSoon ? 'text-red-400 animate-pulse' : 'text-fuchsia-300'}`}>
                                                    {closingCountdownText}
                                                </span>
                                            </div>
                                        </div>
                                        {isClosingSoon && (
                                            <div className="mt-1 px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-between text-xs animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.25)]">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-amber-300 text-sm">⚡</span>
                                                    <span className="font-extrabold text-red-200 uppercase tracking-wide text-[11px]">Hurry Up!!</span>
                                                </div>
                                                <span className="text-[11px] text-red-200 font-mono">
                                                    Laundry closes in <strong className="text-white font-bold underline">{rawRemaining} mins</strong>
                                                </span>
                                            </div>
                                        )}
                                    </>
                                ) : isBeforeOpen ? (
                                    <>
                                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                            <span className="text-cyan-400">●</span> Opens Today at 4:00 PM
                                        </h2>
                                        <p className="text-xs text-[#94A3B8]">
                                            Counter opens 4:00 PM – 6:30 PM. Drop off your laundry today!
                                        </p>
                                        <div className="mt-1 px-3.5 py-2 rounded-2xl bg-cyan-500/10 border border-cyan-400/40 flex items-center justify-between shadow-[0_0_15px_rgba(34,211,238,0.18)]">
                                            <span className="text-[11px] font-mono text-cyan-300 font-bold uppercase tracking-wider flex items-center gap-1.5">
                                                <span>⏱</span> Laundry opens in :
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                <div className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 shadow-inner">
                                                    <span className="text-base font-black text-white font-mono tabular-nums drop-shadow-[0_0_6px_rgba(34,211,238,0.7)]">
                                                        {openingHrs.toString().padStart(2, '0')}
                                                    </span>
                                                    <span className="text-[9px] text-cyan-300 font-mono ml-0.5">h</span>
                                                </div>
                                                <span className="text-sm font-black text-cyan-400/80 animate-pulse">:</span>
                                                <div className="px-2 py-0.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 shadow-inner">
                                                    <span className="text-base font-black text-white font-mono tabular-nums drop-shadow-[0_0_6px_rgba(34,211,238,0.7)]">
                                                        {openingMinsVal.toString().padStart(2, '0')}
                                                    </span>
                                                    <span className="text-[9px] text-cyan-300 font-mono ml-0.5">m</span>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                ) : isAfterClose ? (
                                    <>
                                        <h2 className="text-xl font-black text-white tracking-tight">
                                            Counter Closed for Today
                                        </h2>
                                        <p className="text-xs text-[#94A3B8]">
                                            Drop-off &amp; collection ended at <strong className="text-white/90">6:30 PM</strong>.
                                        </p>
                                        <div className="mt-1.5 px-3 py-2 rounded-xl bg-red-500/12 border border-red-500/30 flex items-center justify-between gap-2 shadow-[0_0_14px_rgba(239,68,68,0.12)]">
                                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-red-300/90 flex items-center gap-1.5 whitespace-nowrap shrink-0">
                                                <CalendarDays className="w-3.5 h-3.5 text-red-400 shrink-0" />
                                                <span>Next Laundry Day</span>
                                            </span>
                                            <span className="text-[11px] font-mono font-bold text-white whitespace-nowrap shrink-0">
                                                {nextCycleDayName} · 4:00 PM
                                            </span>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-[#2DD4BF] shrink-0 shadow-[0_0_14px_rgba(45,212,191,0.18)]">
                                                <CalendarDays className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h2 className="text-lg font-black text-white tracking-tight leading-tight">
                                                    No Laundry Day Today
                                                </h2>
                                                <p className="text-[11px] text-[#94A3B8] leading-snug">
                                                    Not your cycle today — keep your bag ready!
                                                </p>
                                            </div>
                                        </div>
                                        <div className="mt-1.5 px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2DD4BF] flex items-center gap-1.5 whitespace-nowrap shrink-0">
                                                <Clock className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
                                                <span>Next Laundry Day</span>
                                            </span>
                                            <span className="text-[11px] font-mono font-bold text-white whitespace-nowrap shrink-0">
                                                {nextCycleDayName} · 4:00 PM
                                            </span>
                                        </div>
                                    </>
                                )}
                            </div>

                            <div className="pt-2.5 mt-2 border-t border-white/5 flex items-center justify-between text-xs relative z-10">
                                <span className="px-2.5 py-1 rounded-xl bg-teal-500/10 border border-teal-500/25 text-[#2DD4BF] font-mono font-semibold text-[11px]">
                                    {cycleInfo.label} Cycle
                                </span>
                                <span className="text-[11px] font-mono text-[#94A3B8]">
                                    {isCounterOverridden ? (
                                        <span className="text-rose-400 font-bold">Suspended Today</span>
                                    ) : (
                                        'Counter: 4:00 – 6:30 PM'
                                    )}
                                </span>
                            </div>
                        </div>

                        {/* ====== 2. FLASH NOTICEBOARD ====== */}
                        <div id="noticeboard" className="space-y-2.5 scroll-mt-4">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-white tracking-wide uppercase">
                                    <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                                    <span>Flash Noticeboard</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button onClick={() => router.push('/record/my-announcements')} className="px-2 py-1 rounded-lg glass-panel border border-white/10 text-[10px] font-semibold text-white/70 hover:text-white transition cursor-pointer">
                                        My Notices
                                    </button>
                                    {isTodayCycleDay ? (
                                        <button onClick={() => router.push('/record/create-announcement')} className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm active:scale-95 transition cursor-pointer">
                                            <PlusCircle className="w-3 h-3" /><span> Post</span>
                                        </button>
                                    ) : (
                                        <div className="px-2 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-white/30 text-[10px] font-medium flex items-center gap-1 cursor-not-allowed">
                                            <PlusCircle className="w-3 h-3" /><span> Post</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {announcements.length === 0 ? (
                                <div className="p-4 rounded-2xl glass-panel border border-white/10 text-center space-y-1">
                                    <p className="text-xs font-semibold text-white/80">No active flash notices right now</p>
                                    <p className="text-[11px] text-[#94A3B8]">Counter operations are running normally.</p>
                                </div>
                            ) : (
                                <div
                                    ref={carouselRef}
                                    className="flex gap-3 overflow-x-auto scrollbar-none snap-x snap-mandatory scroll-smooth pb-1"
                                >
                                    {announcements.map((ann, idx) => {
                                        const isVerifiedByMe = ann.upvoters?.includes(userId || '');
                                        return (
                                            <div key={`${ann.id}-${idx}`} className="min-w-[85%] snap-start glass-panel rounded-2xl p-4 border border-white/15 space-y-2.5 shadow-lg relative overflow-hidden">
                                                <div className={`absolute top-0 left-0 bottom-0 w-1 ${ann.is_urgent ? 'bg-red-500' : 'bg-amber-400'}`} />
                                                <div className="flex items-center justify-between text-[10px] pl-1">
                                                    <span className={`font-bold px-2 py-0.5 rounded-full ${ann.is_urgent ? 'bg-red-500/20 text-red-300 border border-red-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
                                                        {ann.is_urgent ? '🔴 URGENT' : '⚠️ NOTICE'}
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => router.push(`/report?type=notice&notice_id=${ann.id}&notice_title=${encodeURIComponent(ann.title)}`)}
                                                            className="px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/50 text-rose-300 hover:text-rose-100 hover:bg-rose-500/25 hover:border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.3)] transition-all duration-300 flex items-center gap-1 text-[10px] font-bold active:scale-95 cursor-pointer"
                                                            title="Report fake or incorrect notice"
                                                        >
                                                            <Flag className="w-3 h-3 text-rose-400 fill-rose-500/30" />
                                                            <span>Report</span>
                                                        </button>
                                                        <span className="text-[#94A3B8] font-mono">⏰ Exp 11:59 PM</span>
                                                    </div>
                                                </div>
                                                <div className="pl-1 space-y-1">
                                                    <h4 className="text-sm font-bold text-white leading-tight">{ann.title}</h4>
                                                    {ann.message && <p className="text-xs text-[#94A3B8] leading-relaxed line-clamp-2">{ann.message}</p>}
                                                </div>
                                                <div className="flex items-center justify-between pt-1 pl-1 border-t border-white/10 text-xs">
                                                    <span className="text-[11px] text-[#94A3B8] truncate max-w-[140px]">👤 {ann.author_name}</span>
                                                    {ann.created_by === userId ? (
                                                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/[0.03] border border-white/10 text-white/30 cursor-not-allowed select-none">
                                                            <ThumbsUp className="w-3 h-3" />
                                                            <span>{ann.upvotes_count}</span>
                                                            <span className="text-[10px]">Your Post</span>
                                                        </div>
                                                    ) : (
                                                        <button onClick={() => handleUpvote(ann)} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition active:scale-95 cursor-pointer ${isVerifiedByMe ? 'bg-teal-500/25 border border-[#2DD4BF] text-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.25)]' : 'bg-white/[0.06] border border-white/15 text-white/80 hover:text-white'}`}>
                                                            <ThumbsUp className={`w-3 h-3 ${isVerifiedByMe ? 'text-[#2DD4BF]' : ''}`} />
                                                            <span>{ann.upvotes_count}</span>
                                                            <span className="text-[10px]">{isVerifiedByMe ? ' Verified' : 'Verify'}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* ====== 3. HOLOGRAPHIC LAUNDRY CARD (OFFLINE BASEMENT RESILIENT) ====== */}
                        <div className="holo-sheen rounded-3xl p-5 border border-teal-500/35 bg-gradient-to-br from-[#0e2127] via-[#081519] to-[#040a0c] space-y-4 shadow-[0_12px_35px_rgba(0,0,0,0.6),0_0_25px_rgba(45,212,191,0.1)] relative overflow-hidden">
                            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#2DD4BF]/60 to-transparent pointer-events-none" />
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-[#2DD4BF]">
                                        <CreditCard className="w-4 h-4" />
                                    </div>
                                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">Hostel Laundry Card</h3>
                                </div>

                                <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 rounded-full">
                                    <ShieldCheck className="w-3.5 h-3.5" /><span>Active</span>
                                </div>
                            </div>

                            <div className="px-3.5 py-2 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between shadow-inner backdrop-blur-sm">
                                <div>
                                    <span className="text-[9px] text-[#94A3B8] font-mono tracking-widest uppercase block leading-none mb-1">Laundry Number</span>
                                    <p className="text-base font-extrabold text-white tracking-widest font-mono drop-shadow-[0_0_8px_rgba(45,212,191,0.3)] flex items-center gap-1 leading-none">
                                        <span className="text-[#2DD4BF]">#</span>{assignment?.laundry_number ?? '----'}
                                    </p>
                                </div>
                                <div className="text-right">
                                    <span className="text-[9px] text-[#94A3B8] font-mono uppercase block leading-none mb-1">Assigned Cycle</span>
                                    <p className="text-xs font-bold text-[#2DD4BF] font-mono leading-none">{cycleInfo.label}</p>
                                </div>
                            </div>

                            {assignment?.card_image_url ? (
                                <div className="space-y-2.5">
                                    <div onClick={() => { setZoomImage(assignment.card_image_url!); }} className="relative w-full h-40 rounded-2xl overflow-hidden bg-black/60 border border-teal-500/30 group cursor-pointer shadow-lg">
                                        <img src={assignment.card_image_url} alt="Physical Laundry Card" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1.5 backdrop-blur-[2px]">
                                            <ZoomIn className="w-4 h-4 text-[#2DD4BF]" /><span>Tap to inspect card</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <button onClick={() => cardInputRef.current?.click()} disabled={uploadingCard} className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer">
                                            <Camera className="w-3.5 h-3.5 text-[#2DD4BF]" /><span>Replace</span>
                                        </button>
                                        <button onClick={() => handleDownload(assignment.card_image_url!, `JIIT_LaundryCard_${assignment.laundry_number}.jpg`)} className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer">
                                            <Download className="w-3.5 h-3.5 text-sky-400" /><span>Save</span>
                                        </button>
                                        <button onClick={() => handleShare('Hostel Laundry Card', `My JIIT Hostel Laundry Card #${assignment.laundry_number} (${cycleInfo.label})`, assignment.card_image_url!)} className="py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer">
                                            <Share2 className="w-3.5 h-3.5" /><span>Share</span>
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
                                        <p className="text-[10px] text-[#94A3B8]">Snap a photo of your card once. Show it at the counter if card is misplaced.</p>
                                    </div>
                                    <button onClick={() => cardInputRef.current?.click()} disabled={uploadingCard} className="px-4 py-2.5 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-500/30 active:scale-95 transition cursor-pointer shadow-sm">
                                        {uploadingCard ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                                        <span>+ Upload Card Photo</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* ====== 4. 14-DAY SLIP RECORD ====== */}
                        <div className="space-y-3 pt-1">
                            <div className="flex items-center justify-between px-1">
                                <div>
                                    <h3 className="text-xs font-bold text-white tracking-wider uppercase flex items-center gap-1.5">
                                        <FileText className="w-3.5 h-3.5 text-[#2DD4BF]" /><span>Your Slip Record</span>
                                    </h3>
                                    <p className="text-[10px] text-[#94A3B8]">Auto-maintained 14-day rolling slip vault</p>
                                </div>
                                <button onClick={() => slipInputRef.current?.click()} disabled={uploadingSlip} className="px-3 py-1.5 rounded-xl bg-teal-500/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold flex items-center gap-1.5 hover:bg-teal-500/25 active:scale-95 transition cursor-pointer">
                                    {uploadingSlip ? (<><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Uploading...</span></>) : (<><Camera className="w-3.5 h-3.5" /><span>+ Slip</span></>)}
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
                                    <button onClick={() => slipInputRef.current?.click()} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs inline-flex items-center gap-2 shadow-md active:scale-95 transition cursor-pointer">
                                        <Camera className="w-4 h-4" /><span>Snap First Slip</span>
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {slips.map((slip) => {
                                        const formattedDate = new Date(slip.laundry_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                                        const formattedTime = new Date(slip.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                                        return (
                                            <div key={slip.id} className="glass-panel rounded-3xl p-4 border border-white/15 space-y-3 shadow-md">
                                                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                                        <CalendarDays className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                                        <span>{formattedDate} · {formattedTime}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-500/15 border border-[#2DD4BF]/30 text-[#2DD4BF]">
                                                            {slip.slip_label || 'Main Slip'}
                                                        </span>
                                                        <button onClick={() => setSlipToDelete(slip)} className="w-6 h-6 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center justify-center transition active:scale-90">
                                                            <Trash2 className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div onClick={() => setZoomImage(slip.file_url)} className="relative w-full h-44 rounded-2xl overflow-hidden bg-black/60 border border-white/10 cursor-pointer group">
                                                    <img src={slip.file_url} alt="Slip Photo" className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-xs font-bold gap-1.5 backdrop-blur-[1px]">
                                                        <ZoomIn className="w-4 h-4 text-[#2DD4BF]" /><span>Tap to view slip</span>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2 pt-1">
                                                    <button onClick={() => handleDownload(slip.file_url, `JIIT_Slip_${slip.laundry_date}.jpg`)} className="py-2 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer">
                                                        <Download className="w-3.5 h-3.5 text-sky-400" /><span>Save to Phone</span>
                                                    </button>
                                                    <button onClick={() => handleShare('Hostel Laundry Slip', `My JIIT Laundry Slip for ${formattedDate} (#${assignment?.laundry_number || ''})`, slip.file_url)} className="py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer">
                                                        <Share2 className="w-3.5 h-3.5" /><span>Share Slip</span>
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </main>

            {/* ====== SAME DAY MODAL ====== */}
            {showSameDayModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
                    <div className="max-w-sm w-full glass-panel rounded-3xl p-5 border border-white/20 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                <Clock className="w-4 h-4 text-[#2DD4BF]" /> Existing Slip Found Today
                            </h3>
                            <button onClick={() => setShowSameDayModal(false)} className="text-white/60 hover:text-white">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                            You already have a slip logged for today. Would you like to overwrite it or save this as an additional slip?
                        </p>
                        <div className="space-y-2">
                            <button onClick={() => pendingUploadFile && processUpload(pendingUploadFile, 'replace')} className="w-full py-2.5 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold hover:bg-teal-500/30 transition">
                                Replace Today&apos;s Existing Slip
                            </button>
                            <button onClick={() => pendingUploadFile && processUpload(pendingUploadFile, 'additional')} className="w-full py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white text-xs font-bold hover:bg-white/[0.1] transition">
                                Keep Both (Add as Extra Slip)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ====== DELETE CONFIRM MODAL ====== */}
            {slipToDelete && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
                    <div className="max-w-sm w-full glass-panel rounded-3xl p-5 border border-red-500/30 space-y-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
                            <Trash2 className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">Delete Laundry Slip?</h3>
                            <p className="text-xs text-[#94A3B8]">
                                This will remove the slip dated <strong className="text-white">{slipToDelete.laundry_date}</strong> from your cloud vault.
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button onClick={() => setSlipToDelete(null)} disabled={deletingSlip} className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 text-xs font-semibold">
                                Cancel
                            </button>
                            <button onClick={confirmDeleteSlip} disabled={deletingSlip} className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center justify-center gap-1.5">
                                {deletingSlip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Delete</span>}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ====== FULLSCREEN ZOOM MODAL ====== */}
            {zoomImage && (
                <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 animate-in fade-in">
                    <div className="flex items-center justify-between relative z-10 pt-2">
                        <span className="text-xs text-white/60 font-mono">Image Preview</span>
                        <button onClick={() => setZoomImage(null)} className="p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                    <div className="flex-1 flex items-center justify-center p-2 overflow-auto">
                        <img src={zoomImage} alt="Fullscreen View" className="max-w-full max-h-[80vh] object-contain rounded-xl shadow-2xl" />
                    </div>
                    <div className="flex items-center justify-center pb-4">
                        <button onClick={() => handleDownload(zoomImage, 'JIIT_Laundry_Doc.jpg')} className="px-5 py-2.5 rounded-xl bg-teal-500/20 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold flex items-center gap-2">
                            <Download className="w-4 h-4" /><span>Download Original</span>
                        </button>
                    </div>
                </div>
            )}

            {/* ====== 5. OFFICIAL PRINTABLE A4 LAUNDRY SLIP BOOK ====== */}
            <div className="space-y-2.5 pt-2 pb-6 max-w-md w-full mx-auto">
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white tracking-wider uppercase">
                        <FileText className="w-3.5 h-3.5 text-[#2DD4BF]" />
                        <span>Official Slip Template</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-teal-500/15 border border-teal-500/30 text-[#2DD4BF]">
                        A4 FORMAT
                    </span>
                </div>

                <div className="glass-panel rounded-3xl p-3.5 border border-white/15 space-y-2.5 shadow-lg relative overflow-hidden">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-[#2DD4BF] shrink-0">
                            <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-xs font-bold text-white leading-tight">Printable Laundry Slip Sheet</h4>
                            <p className="text-[10px] text-[#94A3B8] leading-snug mt-0.5">
                                Download or print 4 official slips on an A4 page.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        <a
                            href="/laundry-slip-format.pdf"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 hover:border-teal-500/40 hover:bg-white/[0.08] text-white/90 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer text-center"
                        >
                            <ZoomIn className="w-3.5 h-3.5 text-[#2DD4BF]" />
                            <span>View</span>
                        </a>

                        <a
                            href="/laundry-slip-format.pdf"
                            download="JIIT_Hostel_Laundry_Slip_A4.pdf"
                            className="py-2.5 rounded-xl bg-white/[0.04] border border-white/10 hover:border-sky-500/40 hover:bg-white/[0.08] text-white/90 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer text-center"
                        >
                            <Download className="w-3.5 h-3.5 text-sky-400" />
                            <span>Download</span>
                        </a>

                        <button
                            type="button"
                            onClick={() => {
                                const url = typeof window !== 'undefined' ? `${window.location.origin}/laundry-slip-format.pdf` : '/laundry-slip-format.pdf';
                                if (navigator.share) {
                                    navigator.share({
                                        title: 'JIIT Laundry Slip Format',
                                        text: 'Official printable A4 laundry slip format for JIIT Hostel Laundry:',
                                        url: url,
                                    }).catch(() => { /* dismissed */ });
                                } else {
                                    const shareText = `🧺 *JIIT Hostel Laundry Official A4 Slip Sheet*\n\nDownload and print official slip format here:\n${url}`;
                                    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
                                }
                            }}
                            className="py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer text-center"
                        >
                            <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Share</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Notifications Drawer */}
            <NotificationDrawer
                isOpen={isNotificationOpen}
                onClose={() => setIsNotificationOpen(false)}
            />

            {/* Student Bottom Navigation Bar */}
            <StudentNavbar activeTab="record" />
        </div>
    );
}