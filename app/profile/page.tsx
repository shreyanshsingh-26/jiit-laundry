/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import StudentNavbar from '@/app/components/StudentNavbar';
import NotificationDrawer from '@/app/components/NotificationDrawer';
import PwaInstallPrompt from '@/app/components/PwaInstallPrompt';
import { useToast } from '@/app/components/AppToast';
import { openEmail, getWhatsAppUrl } from '@/lib/platform-utils';
import {
    Bell,
    Settings,
    User,
    FileText,
    Search,
    AlertTriangle,
    MessageCircle,
    Mail,
    Edit3,
    LogOut,
    Trash2,
    Shield,
    CreditCard,
    Loader2,
    X,
    ChevronRight,
    Megaphone,
    CheckCircle2,
    Smartphone,
    Share2,
    Download,
} from 'lucide-react';

type LaundryCycle = 'mon_thu' | 'tue_fri' | 'wed_sat';

interface ProfileData {
    id: string;
    email: string;
    full_name: string;
    whatsapp_number: string;
    role: string;
    laundry_number: string;
    cycle: LaundryCycle;
    assignment_status: string;
}

const cycleTheme: Record<
    LaundryCycle,
    { label: string; days: string; ring: string; text: string; glow: string; badgeBg: string; accent: string }
> = {
    mon_thu: {
        label: 'Mon / Thu', days: 'Monday & Thursday',
        ring: 'border-cyan-400/80 shadow-[0_0_14px_rgba(6,182,212,0.3)]',
        text: 'text-cyan-400', glow: 'from-cyan-600/15 to-blue-600/10',
        badgeBg: 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300', accent: '#06b6d4',
    },
    tue_fri: {
        label: 'Tue / Fri', days: 'Tuesday & Friday',
        ring: 'border-pink-500/80 shadow-[0_0_14px_rgba(236,72,153,0.3)]',
        text: 'text-pink-400', glow: 'from-pink-600/15 to-rose-600/10',
        badgeBg: 'bg-pink-500/15 border-pink-500/30 text-pink-300', accent: '#ec4899',
    },
    wed_sat: {
        label: 'Wed / Sat', days: 'Wednesday & Saturday',
        ring: 'border-orange-500/80 shadow-[0_0_14px_rgba(249,115,22,0.3)]',
        text: 'text-orange-400', glow: 'from-orange-600/15 to-amber-600/10',
        badgeBg: 'bg-orange-500/15 border-orange-500/30 text-orange-300', accent: '#f97316',
    },
};

const ADMIN_EMAIL = 'jiitlaundry.help@gmail.com';
const ADMIN_WA = '918586992630';

function urlBase64ToUint8Array(base64String: string) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

// React 19 clean browser standalone detection (Zero setState, zero cascading renders)
function subscribeNoop() {
    return () => { };
}
function getIsStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    );
}

function SectionDivider({ color }: { color: string }) {
    return (
        <div className="relative w-full py-2 pointer-events-none">
            <div className="h-[1.5px] w-full"
                style={{ background: `linear-gradient(to right, transparent, ${color}70, transparent)` }} />
            <div className="h-[4px] w-full -mt-[2.5px]"
                style={{ background: `linear-gradient(to right, transparent, ${color}35, transparent)`, filter: 'blur(3px)' }} />
        </div>
    );
}

function GlassCard({
    children, accentColor, accentSide = 'left', className = '',
}: {
    children: React.ReactNode;
    accentColor: string;
    accentSide?: 'left' | 'top';
    className?: string;
}) {
    return (
        <div
            className={`relative rounded-3xl overflow-hidden border border-white/20 ${className}`}
            style={{
                background: 'linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 100%)',
                backdropFilter: 'blur(20px)',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1), 0 0 0 1px rgba(255,255,255,0.05)',
            }}
        >
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
            {accentSide === 'left' ? (
                <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full pointer-events-none"
                    style={{ background: `linear-gradient(to bottom, ${accentColor}00, ${accentColor}, ${accentColor}00)` }} />
            ) : (
                <>
                    <div className="absolute top-0 left-0 right-0 h-[1.5px] pointer-events-none"
                        style={{ background: `linear-gradient(to right, transparent, ${accentColor}90, transparent)` }} />
                    <div className="absolute top-0 left-0 right-0 h-[6px] pointer-events-none"
                        style={{ background: `linear-gradient(to right, transparent, ${accentColor}25, transparent)`, filter: 'blur(4px)' }} />
                </>
            )}
            {children}
        </div>
    );
}

// Clear all app caches safely on logout
function purgeLocalUserData() {
    if (typeof window === 'undefined') return;
    try {
        localStorage.removeItem('jiit_record_assign_cache');
        localStorage.removeItem('jiit_record_slips_cache');
        localStorage.removeItem('jiit_record_name_cache');
        localStorage.removeItem('jiit_record_ann_cache');
        localStorage.removeItem('jiit_record_override_cache');
        localStorage.removeItem('jiit_record_user_id');
        localStorage.removeItem('jiit_profile_data_cache');
        sessionStorage.clear();
    } catch { /* ignore */ }
}

export default function ProfilePage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    // Instant PWA mode detector via ExternalStore (No cascading render warning)
    const isInstalledApp = useSyncExternalStore(subscribeNoop, getIsStandalone, () => false);

    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    const [isEditingName, setIsEditingName] = useState(false);
    const [newName, setNewName] = useState('');
    const [savingName, setSavingName] = useState(false);
    const [isEditingPhone, setIsEditingPhone] = useState(false);
    const [newPhone, setNewPhone] = useState('');
    const [savingPhone, setSavingPhone] = useState(false);
    const [showSignOutModal, setShowSignOutModal] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [confirmDeleteChecked, setConfirmDeleteChecked] = useState(false);
    const [deletingAccount, setDeletingAccount] = useState(false);

    // App Install state
    const [showInstallPromptModal, setShowInstallPromptModal] = useState(false);

    // Notifications state
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [pushEnabled, setPushEnabled] = useState(false);
    const [pushLoading, setPushLoading] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const { showToast } = useToast();

    // Fetch unread count & listen to Realtime alerts
    useEffect(() => {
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
            .channel('profile_bell_alerts')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'user_notifications' },
                () => { void fetchUnread(); }
            )
            .subscribe();

        return () => {
            isMounted = false;
            void supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        async function loadProfile() {
            // 1. Instant Cache Hydration (localStorage + sessionStorage)
            try {
                const cached = localStorage.getItem('jiit_profile_data_cache') || sessionStorage.getItem('jiit_profile_data_cache');
                if (cached) {
                    setProfile(JSON.parse(cached));
                    setLoading(false);
                }
            } catch { /* ignore */ }

            // 2. Read live Push Subscription from Service Worker
            if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
                navigator.serviceWorker.ready.then(async (registration) => {
                    const sub = await registration.pushManager.getSubscription();
                    const userPref = localStorage.getItem('push_notifications_enabled');
                    setPushEnabled(Boolean(sub) && userPref !== 'false');
                }).catch(() => { });
            }

            // 3. Live Sync from Supabase
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    if (!profile) router.replace('/login');
                    return;
                }
                const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
                const { data: assign } = await supabase.from('laundry_assignments').select('*')
                    .eq('user_id', user.id).eq('status', 'active').maybeSingle();
                const rawCycle = assign?.cycle_days || assign?.cycle || 'mon_thu';
                const cycle = cycleTheme[rawCycle as LaundryCycle] ? (rawCycle as LaundryCycle) : 'mon_thu';
                const profileObj: ProfileData = {
                    id: user.id, email: user.email || '',
                    full_name: prof?.full_name || 'Hostel Student',
                    whatsapp_number: prof?.whatsapp_number || '',
                    role: prof?.role || 'student',
                    laundry_number: assign?.laundry_number || '---',
                    cycle, assignment_status: assign?.status || 'active',
                };
                setProfile(profileObj);
                try {
                    localStorage.setItem('jiit_profile_data_cache', JSON.stringify(profileObj));
                    sessionStorage.setItem('jiit_profile_data_cache', JSON.stringify(profileObj));
                } catch { /* ignore */ }
            } catch (err: unknown) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        }
        loadProfile();

        const refreshAssignmentLive = async () => {
            if (!navigator.onLine) return;
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) return;
                const { data: assign } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('user_id', user.id)
                    .eq('status', 'active')
                    .maybeSingle();
                if (!assign) return;

                const rawCycle = assign.cycle_days || assign.cycle || 'mon_thu';
                const nextCycle = cycleTheme[rawCycle as LaundryCycle] ? (rawCycle as LaundryCycle) : 'mon_thu';
                const nextNo = assign.laundry_number || '---';

                setProfile((prev) => {
                    if (!prev) return prev;
                    if (prev.cycle !== nextCycle || prev.laundry_number !== nextNo) {
                        const cycleChanged = prev.cycle !== nextCycle;
                        const numChanged = prev.laundry_number !== nextNo;
                        const label = cycleTheme[nextCycle].label;
                        const title = cycleChanged && !numChanged
                            ? 'Laundry Cycle Updated by Admin 🧺'
                            : numChanged && !cycleChanged
                                ? 'Laundry Number Updated by Admin 🧺'
                                : 'Laundry Details Updated by Admin 🧺';
                        const subtitle = cycleChanged && !numChanged
                            ? `Laundry cycle updated to ${label} (Tag #${nextNo})`
                            : `Laundry tag updated to #${nextNo} (${label})`;
                        showToast({ title, subtitle, variant: 'info' });
                    }
                    const updated: ProfileData = {
                        ...prev,
                        laundry_number: nextNo,
                        cycle: nextCycle,
                        assignment_status: assign.status || 'active',
                    };
                    try {
                        localStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                        sessionStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                    } catch { /* ignore */ }
                    return updated;
                });
            } catch { /* ignore */ }
        };

        const handleVisible = () => {
            if (document.visibilityState === 'visible') {
                void refreshAssignmentLive();
            }
        };

        window.addEventListener('focus', handleVisible);
        document.addEventListener('visibilitychange', handleVisible);

        const assignChannel = supabase
            .channel('profile_assignment_realtime')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'laundry_assignments' },
                (payload) => {
                    const row = payload.new as { user_id?: string; laundry_number?: string; cycle_days?: string; cycle?: string; status?: string } | undefined;
                    if (row?.status === 'active') {
                        const rawCycle = row.cycle_days || row.cycle || 'mon_thu';
                        const nextCycle = cycleTheme[rawCycle as LaundryCycle] ? (rawCycle as LaundryCycle) : 'mon_thu';
                        const nextNo = row.laundry_number || '---';
                        setProfile((prev) => {
                            if (!prev || (row.user_id && prev.id !== row.user_id)) return prev;
                            if (prev.cycle !== nextCycle || prev.laundry_number !== nextNo) {
                                const cycleChanged = prev.cycle !== nextCycle;
                                const numChanged = prev.laundry_number !== nextNo;
                                const label = cycleTheme[nextCycle].label;
                                const title = cycleChanged && !numChanged
                                    ? 'Laundry Cycle Updated by Admin 🧺'
                                    : numChanged && !cycleChanged
                                        ? 'Laundry Number Updated by Admin 🧺'
                                        : 'Laundry Details Updated by Admin 🧺';
                                const subtitle = cycleChanged && !numChanged
                                    ? `Laundry cycle updated to ${label} (Tag #${nextNo})`
                                    : `Laundry tag updated to #${nextNo} (${label})`;
                                showToast({ title, subtitle, variant: 'info' });
                            }
                            const updated: ProfileData = {
                                ...prev,
                                laundry_number: nextNo,
                                cycle: nextCycle,
                                assignment_status: row.status || 'active',
                            };
                            try {
                                localStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                                sessionStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                            } catch { /* ignore */ }
                            return updated;
                        });
                    } else {
                        void refreshAssignmentLive();
                    }
                }
            )
            .subscribe();

        return () => {
            window.removeEventListener('focus', handleVisible);
            document.removeEventListener('visibilitychange', handleVisible);
            void supabase.removeChannel(assignChannel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router]);

    const handleSaveName = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profile || !newName.trim()) return;
        try {
            setSavingName(true);
            const { error } = await supabase.from('profiles').update({ full_name: newName.trim() }).eq('id', profile.id);
            if (error) throw error;
            setProfile(p => {
                const updated = p ? { ...p, full_name: newName.trim() } : p;
                if (updated) {
                    try {
                        localStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                        sessionStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                        localStorage.setItem('jiit_record_name_cache', newName.trim());
                    } catch { /* ignore */ }
                }
                return updated;
            });
            setIsEditingName(false);
            showToast({
                title: 'Profile Name Updated ✨',
                subtitle: `Saved as ${newName.trim()}`,
                variant: 'success',
            });
        } catch (err: unknown) {
            showToast({
                title: 'Could not update name',
                subtitle: err instanceof Error ? err.message : 'Please try again',
                variant: 'error',
            });
        } finally { setSavingName(false); }
    };

    const handleSavePhone = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!profile) return;
        const cleaned = newPhone.replace(/\D/g, '').slice(0, 10);
        if (cleaned.length !== 10) {
            showToast({
                title: 'Invalid WhatsApp number',
                subtitle: 'Please enter a valid 10-digit number.',
                variant: 'warning',
            });
            return;
        }
        try {
            setSavingPhone(true);
            const { error } = await supabase.from('profiles').update({ whatsapp_number: cleaned }).eq('id', profile.id);
            if (error) throw error;
            setProfile(p => {
                const updated = p ? { ...p, whatsapp_number: cleaned } : p;
                if (updated) {
                    try {
                        localStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                        sessionStorage.setItem('jiit_profile_data_cache', JSON.stringify(updated));
                    } catch { /* ignore */ }
                }
                return updated;
            });
            setIsEditingPhone(false);
            showToast({
                title: 'WhatsApp Number Updated 📱',
                subtitle: `Saved as +91 - ${cleaned}`,
                variant: 'success',
            });
        } catch (err: unknown) {
            showToast({
                title: 'Could not update phone',
                subtitle: err instanceof Error ? err.message : 'Please try again',
                variant: 'error',
            });
        } finally { setSavingPhone(false); }
    };

    const handleConfirmSignOut = async () => {
        try {
            setSigningOut(true);
            purgeLocalUserData();
            await supabase.auth.signOut();
            router.replace('/login');
        } catch (err: unknown) {
            console.error(err);
        } finally {
            setSigningOut(false);
            setShowSignOutModal(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (!profile || !confirmDeleteChecked) return;
        try {
            setDeletingAccount(true);
            await supabase.from('announcements').delete().eq('created_by', profile.id);
            await supabase.from('lost_found_posts').delete().eq('user_id', profile.id);
            await supabase.from('laundry_slips').delete().eq('user_id', profile.id);
            await supabase.from('laundry_assignments').delete().eq('user_id', profile.id);
            await supabase.from('profiles').delete().eq('id', profile.id);
            purgeLocalUserData();
            await supabase.auth.signOut();
            router.replace('/login');
        } catch (err: unknown) {
            showToast({
                title: 'Deletion failed',
                subtitle: err instanceof Error ? err.message : 'Contact admin for help.',
                variant: 'error',
            });
        } finally { setDeletingAccount(false); }
    };

    const handleShareApp = () => {
        const shareData = {
            title: 'JIIT Hostel Laundry App',
            text: 'Hey! Check your JIIT hostel laundry cycle, digital card, and lost & found here:',
            url: 'https://jiit-laundry.vercel.app',
        };
        if (typeof navigator !== 'undefined' && navigator.share) {
            navigator.share(shareData).catch(() => { /* dismissed */ });
        } else {
            const waMsg = encodeURIComponent(
                '*JIIT Hostel Laundry App*\n\nCheck your hostel laundry cycle, digital card, and lost & found clothes here:\nhttps://jiit-laundry.vercel.app'
            );
            window.open(`https://wa.me/?text=${waMsg}`, '_blank');
        }
    };

    const handleTogglePush = async () => {
        if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
            showToast({
                title: 'Push not supported',
                subtitle: 'This browser or device does not support Web Push.',
                variant: 'warning',
            });
            return;
        }

        try {
            setPushLoading(true);

            // 1. Turn off push notifications (Unsubscribe this device and delete its endpoint)
            if (pushEnabled) {
                let existingEndpoint = '';
                try {
                    const reg = await navigator.serviceWorker.getRegistration();
                    const sub = await reg?.pushManager.getSubscription();
                    if (sub) {
                        existingEndpoint = sub.endpoint;
                        await sub.unsubscribe();
                    }
                } catch (unsubErr) {
                    console.warn('Could not unsubscribe pushManager:', unsubErr);
                }

                if (existingEndpoint) {
                    await supabase
                        .from('push_subscriptions')
                        .delete()
                        .eq('endpoint', existingEndpoint);
                } else {
                    const { data: { user } } = await supabase.auth.getUser();
                    if (user) {
                        await supabase
                            .from('push_subscriptions')
                            .delete()
                            .eq('user_id', user.id);
                    }
                }

                localStorage.setItem('push_notifications_enabled', 'false');
                setPushEnabled(false);
                showToast({
                    title: 'Notifications paused 🔕',
                    subtitle: 'Reminders & counter alerts turned off',
                    variant: 'warning',
                });
                return;
            }

            // 2. Turn on push notifications (Request permission, subscribe, and upsert endpoint)
            if (Notification.permission === 'denied') {
                showToast({
                    title: 'Notifications blocked in browser',
                    subtitle: 'Enable notifications in site permissions to continue.',
                    variant: 'error',
                });
                return;
            }

            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
                showToast({
                    title: 'Permission not granted',
                    subtitle: 'Allow notifications to receive laundry alerts.',
                    variant: 'warning',
                });
                setPushEnabled(false);
                localStorage.setItem('push_notifications_enabled', 'false');
                return;
            }

            // Ensure service worker is active
            let registration = await navigator.serviceWorker.getRegistration();
            if (!registration) {
                registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
            }
            await navigator.serviceWorker.ready;

            const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
            if (!vapidPublicKey) {
                showToast({
                    title: 'Push config missing',
                    subtitle: 'VAPID key is missing from build.',
                    variant: 'error',
                });
                return;
            }

            if (registration.pushManager) {
                const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);
                let subscription = await registration.pushManager.getSubscription();

                if (!subscription) {
                    subscription = await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: convertedVapidKey,
                    });
                }

                const { data: { user } } = await supabase.auth.getUser();

                if (subscription && user) {
                    const subJson = subscription.toJSON();
                    const p256dh = subJson.keys?.p256dh || '';
                    const auth = subJson.keys?.auth || '';

                    const { error: dbError } = await supabase.from('push_subscriptions').upsert(
                        {
                            user_id: user.id,
                            endpoint: subscription.endpoint,
                            p256dh,
                            auth,
                        },
                        { onConflict: 'endpoint' }
                    );

                    if (dbError) {
                        console.error('Supabase DB error:', dbError);
                        showToast({
                            title: 'Could not save subscription',
                            subtitle: dbError.message,
                            variant: 'error',
                        });
                        return;
                    }
                }
            }

            const rawFirst = profile?.full_name?.trim().split(/\s+/)[0] || '';
            const firstName = rawFirst
                ? rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase()
                : '';

            const activeSW = registration.active;
            if (activeSW) {
                activeSW.postMessage({ type: 'SHOW_WELCOME_NOTIFICATION', name: firstName });
            }

            localStorage.setItem('push_notifications_enabled', 'true');
            setPushEnabled(true);
            showToast({
                title: firstName
                    ? `Alerts Enabled, ${firstName} 🔔`
                    : 'Alerts Enabled 🔔',
                subtitle: 'All notifications & reminders active',
                variant: 'success',
            });
        } catch (err: unknown) {
            console.error('Error toggling push notifications:', err);
            showToast({
                title: 'Push update failed',
                subtitle: err instanceof Error ? err.message : 'Please try again',
                variant: 'error',
            });
        } finally {
            setPushLoading(false);
        }
    };

    const theme = profile ? cycleTheme[profile.cycle] : cycleTheme.mon_thu;
    const accent = theme.accent;

    const formatPhone = (num: string) => {
        if (!num) return 'No phone linked';
        const d = num.replace(/\D/g, '');
        if (d.length === 10) return `+91 - ${d}`;
        if (d.startsWith('91') && d.length === 12) return `+91 - ${d.slice(2)}`;
        return `+91 - ${d.slice(-10)}`;
    };

    const getPhoneForEdit = () => {
        if (!profile) return '';
        const d = profile.whatsapp_number.replace(/\D/g, '');
        if (d.startsWith('91') && d.length === 12) return d.slice(2);
        return d.slice(0, 10);
    };

    const waUrl = profile ? getWhatsAppUrl(ADMIN_WA,
        `*JIIT Hostel Laundry — Change Request*\n\n` +
        `• *Student:* ${profile.full_name}\n` +
        `• *Laundry Tag:* #${profile.laundry_number}\n` +
        `• *Current Cycle:* ${cycleTheme[profile.cycle].label}\n` +
        `• *Requested Change:* \n` +
        `• *Reason:* `
    ) : '#';

    const handleEmailAdmin = () => {
        if (!profile) return;
        openEmail(
            ADMIN_EMAIL,
            'Laundry Change Request - ' + profile.full_name + ' (#' + profile.laundry_number + ')',
            'Hi Admin,\n\nI want to request a change to my laundry details:\n\n' +
            'Student: ' + profile.full_name + '\n' +
            'Laundry No.: #' + profile.laundry_number + '\n' +
            'Current Cycle: ' + cycleTheme[profile.cycle].label + '\n' +
            'Requested Change: \nReason: \n\nThank you,\n' + profile.full_name
        );
    };

    return (
        <div suppressHydrationWarning className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">

            {/* Ambient glows */}
            <div className="absolute top-[-40px] left-1/2 -translate-x-1/2 w-[340px] h-[200px] rounded-full blur-[120px] pointer-events-none z-0 opacity-12"
                style={{ background: `radial-gradient(ellipse, ${accent} 0%, transparent 70%)` }} />
            <div className="absolute top-[40%] right-[-60px] w-40 h-40 rounded-full blur-[90px] pointer-events-none z-0 opacity-10"
                style={{ background: '#22d3ee' }} />
            <div className="absolute top-[60%] left-[-40px] w-36 h-36 rounded-full blur-[80px] pointer-events-none z-0 opacity-8"
                style={{ background: '#f43f5e' }} />

            {/* Header */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center p-0.5 border border-white/20"
                        style={{ background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(10px)' }}>
                        <img src="/logo.png" alt="Logo" className="w-full h-full object-cover rounded-[10px]" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] font-mono font-semibold tracking-wider" style={{ color: accent }}>
                            HOSTEL {new Date().getFullYear()}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => router.push('/report')}
                        className="px-2.5 py-1.5 rounded-full border border-amber-500/30 text-amber-300 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                        style={{ background: 'rgba(245,158,11,0.08)', backdropFilter: 'blur(10px)' }}>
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
                            className={`w-4 h-4 transition ${unreadCount > 0 ? 'text-amber-400 drop-shadow-[0_0_8px_rgba(245,158,11,0.8)]' : ''}`}
                            style={unreadCount === 0 ? { color: accent } : undefined}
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
                    <div className="w-8 h-8 rounded-xl border flex items-center justify-center"
                        style={{ backgroundColor: `${accent}25`, borderColor: `${accent}50`, backdropFilter: 'blur(10px)' }}>
                        <Settings className="w-4 h-4" style={{ color: accent }} />
                    </div>
                </div>
            </header>

            <main className="relative z-20 max-w-md w-full mx-auto space-y-4 pt-1">
                {loading && !profile ? (
                    <div className="space-y-4 animate-pulse">
                        <div className="h-32 rounded-3xl bg-white/[0.04] border border-white/10" />
                        <div className="h-44 rounded-3xl bg-white/[0.03] border border-white/10" />
                        <div className="h-28 rounded-3xl bg-white/[0.03] border border-white/10" />
                    </div>
                ) : profile && (
                    <>
                        {/* 1. Hero Profile Card */}
                        <div className="relative rounded-3xl bg-gradient-to-b from-white/[0.07] to-white/[0.02] border border-white/10 p-5 sm:p-6 backdrop-blur-xl shadow-2xl overflow-hidden">
                            <div className="absolute top-0 left-0 right-0 h-[2px] opacity-70"
                                style={{ background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)` }} />
                            <div className="flex flex-row items-center gap-5 sm:gap-6">
                                <div className="relative flex-shrink-0">
                                    <div className={`w-20 h-20 sm:w-22 sm:h-22 rounded-full border-2 ${theme.ring} bg-gradient-to-br from-[#12111d] to-[#1c162e] flex items-center justify-center transition-all duration-300`}>
                                        <span className={`text-2xl sm:text-3xl font-extrabold tracking-wider ${theme.text}`}>
                                            {profile.full_name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase() || 'SS'}
                                        </span>
                                    </div>
                                    <div className="absolute -bottom-1 -right-1 bg-emerald-500 text-black rounded-full p-1 border-2 border-[#0B0F17] shadow-md">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-black stroke-[3]" />
                                    </div>
                                </div>
                                <div className="flex-1 min-w-0 space-y-1">
                                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight truncate">{profile.full_name}</h2>
                                    <p className="text-[11px] font-mono text-slate-400 truncate">{profile.email}</p>
                                    <div className="flex items-center gap-1.5 pt-0.5">
                                        <span className={`text-[11px] font-mono font-medium ${theme.text}`}>
                                            {profile.whatsapp_number ? formatPhone(profile.whatsapp_number) : 'No phone linked'}
                                        </span>
                                        <button onClick={() => { setNewPhone(getPhoneForEdit()); setIsEditingPhone(true); }}
                                            className="p-1 text-slate-400 hover:text-white transition-colors" title="Edit Phone Number">
                                            <Edit3 className="w-3 h-3" />
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${theme.badgeBg}`}>
                                            <Shield className="w-3 h-3" />
                                            {profile.role.charAt(0).toUpperCase() + profile.role.slice(1)}
                                        </span>
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/5 border border-white/10 text-slate-300">
                                            JIIT Hostel
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <SectionDivider color={accent} />

                        {/* 2. Laundry Assignment Card */}
                        <GlassCard accentColor={accent} accentSide="left">
                            <div className="p-4 sm:p-5 space-y-3.5 pl-5">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-xl border flex items-center justify-center"
                                            style={{ backgroundColor: `${accent}18`, borderColor: `${accent}35` }}>
                                            <CreditCard className="w-4 h-4" style={{ color: accent }} />
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-bold text-white">Laundry Assignment</h3>
                                            <p className="text-[10px] text-[#94A3B8]">Current hostel allocation</p>
                                        </div>
                                    </div>
                                    <span className="px-2.5 py-0.5 rounded-full border border-emerald-500/30 text-emerald-300 text-[10px] font-bold"
                                        style={{ background: 'rgba(16,185,129,0.1)' }}>● Active</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div className="p-3 rounded-2xl border border-white/10 space-y-0.5"
                                        style={{ background: 'rgba(255,255,255,0.03)' }}>
                                        <span className="text-[10px] text-[#94A3B8] font-mono uppercase">Laundry Tag</span>
                                        <p className="text-xl font-black font-mono" style={{ color: accent }}>#{profile.laundry_number}</p>
                                    </div>
                                    <div className="p-3 rounded-2xl border border-white/10 space-y-0.5"
                                        style={{ background: 'rgba(255,255,255,0.03)' }}>
                                        <span className="text-[10px] text-[#94A3B8] font-mono uppercase">Assigned Cycle</span>
                                        <p className={`text-sm font-bold ${theme.text} pt-0.5`}>{theme.label}</p>
                                        <p className="text-[9px] text-[#94A3B8] font-mono">{theme.days}</p>
                                    </div>
                                </div>
                                <div className="pt-1 border-t border-white/8 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] text-[#94A3B8]">Issue with cycle or number?</span>
                                        <span className="text-[10px] font-mono font-semibold" style={{ color: accent }}>Contact Admin</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <a href={waUrl} target="_blank" rel="noopener noreferrer"
                                            className="py-2.5 px-2.5 rounded-xl border border-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition active:scale-95 cursor-pointer"
                                            style={{ background: 'rgba(16,185,129,0.1)', backdropFilter: 'blur(8px)' }}>
                                            <MessageCircle className="w-3.5 h-3.5 shrink-0" /><span>WhatsApp Admin</span>
                                        </a>
                                        <button onClick={handleEmailAdmin}
                                            className="py-2.5 px-2.5 rounded-xl border border-white/15 text-white/90 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition active:scale-95 cursor-pointer hover:border-white/30"
                                            style={{ background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(8px)' }}>
                                            <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} /><span>Email Admin</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </GlassCard>

                        <SectionDivider color={accent} />

                        {/* 3. Quick Shortcuts (2x2 Grid) */}
                        <div className="space-y-2">
                            <p className="text-[11px] font-bold text-[#94A3B8] px-1 uppercase tracking-wider font-mono">Quick Shortcuts</p>
                            <div className="grid grid-cols-2 gap-2.5">
                                {[
                                    { label: 'My Slips', sub: '14-day vault', color: '#f59e0b', Icon: FileText, iconClass: 'text-amber-400', bg: 'rgba(245,158,11,0.08)', bgIcon: 'bg-amber-500/20 border-amber-500/30', route: '/record' },
                                    { label: 'My Posts', sub: 'Lost & Found', color: '#f43f5e', Icon: Search, iconClass: 'text-rose-400', bg: 'rgba(244,63,94,0.08)', bgIcon: 'bg-rose-500/20 border-rose-500/30', route: '/lost-found/my-posts' },
                                    { label: 'My Notices', sub: 'Broadcasts', color: '#8b5cf6', Icon: Megaphone, iconClass: 'text-violet-400', bg: 'rgba(139,92,246,0.08)', bgIcon: 'bg-violet-500/20 border-violet-500/30', route: '/record/my-announcements' },
                                    { label: 'Laundry Card', sub: 'Holographic ID', color: '#22d3ee', Icon: CreditCard, iconClass: 'text-cyan-400', bg: 'rgba(34,211,238,0.08)', bgIcon: 'bg-cyan-500/20 border-cyan-500/30', route: '/record' },
                                                                ].map(({ label, sub, color, Icon, iconClass, bg, bgIcon, route }) => (
                                    <button key={label} onClick={() => router.push(route)}
                                        className="p-3 pl-3.5 rounded-2xl border border-white/10 text-left transition group active:scale-98 cursor-pointer relative overflow-hidden flex items-center justify-between gap-2"
                                        style={{ background: `linear-gradient(135deg, ${bg} 0%, rgba(255,255,255,0.03) 100%)`, backdropFilter: 'blur(16px)' }}>
                                        <div className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
                                            style={{ background: `linear-gradient(to bottom, transparent, ${color}, transparent)` }} />
                                        <div className="absolute top-0 left-0 right-0 h-px"
                                            style={{ background: `linear-gradient(to right, transparent, ${color}50, transparent)` }} />
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className={`w-8 h-8 rounded-xl ${bgIcon} border flex items-center justify-center shrink-0 transition`}>
                                                <Icon className={`w-4 h-4 ${iconClass}`} />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-white truncate transition">{label}</p>
                                                <p className="text-[10px] text-[#94A3B8] truncate">{sub}</p>
                                            </div>
                                        </div>
                                        <ChevronRight className="w-3.5 h-3.5 text-white/25 group-hover:text-white/60 transition shrink-0" />
                                    </button>
                                ))}
                            </div>
                        </div>

                        <SectionDivider color={accent} />

                        {/* 4. Category 1: Account Settings */}
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold text-[#94A3B8] px-1 uppercase tracking-wider font-mono">Account Settings</p>
                            <div className="grid grid-cols-1 gap-2">
                                {/* Full Name Edit */}
                                <button onClick={() => { setNewName(profile.full_name); setIsEditingName(true); }}
                                    className="p-3 pl-4 rounded-xl border border-white/10 text-left transition group active:scale-[0.99] cursor-pointer relative overflow-hidden flex items-center justify-between"
                                    style={{ background: 'linear-gradient(135deg, rgba(6,182,212,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(16px)' }}>
                                    <div className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                                        style={{ background: 'linear-gradient(to bottom, transparent, #06b6d4, transparent)' }} />
                                    <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                                            <User className="w-3.5 h-3.5 text-cyan-400" />
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-mono uppercase tracking-wider text-[#94A3B8]">Full Name</p>
                                            <p className="text-xs font-bold text-white group-hover:text-cyan-200 transition">{profile.full_name}</p>
                                        </div>
                                    </div>
                                    <span className="text-[10px] font-bold text-cyan-400 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/25">Edit</span>
                                </button>

                                {/* WhatsApp Contact Edit */}
                                <button onClick={() => { setNewPhone(getPhoneForEdit()); setIsEditingPhone(true); }}
                                    className="p-3 pl-4 rounded-xl border border-white/10 text-left transition group active:scale-[0.99] cursor-pointer relative overflow-hidden flex items-center justify-between"
                                    style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(16px)' }}>
                                    <div className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                                        style={{ background: 'linear-gradient(to bottom, transparent, #10b981, transparent)' }} />
                                    <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                                            <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-mono uppercase tracking-wider text-[#94A3B8]">WhatsApp Contact</p>
                                            <p className="text-xs font-mono font-bold text-white group-hover:text-emerald-200 transition">
                                                {profile.whatsapp_number ? formatPhone(profile.whatsapp_number) : 'Not set'}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="text-[10px] font-bold text-emerald-400 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25">Edit</span>
                                </button>
                            </div>
                        </div>

                        <SectionDivider color="#2DD4BF" />

                        {/* 5. Category 2: App & Campus */}
                        <div className="space-y-2">
                            <p className="text-[10px] font-bold text-[#2DD4BF] px-1 uppercase tracking-wider font-mono">App & Campus</p>
                            <div className="grid grid-cols-1 gap-2">
                                {/* Push Notifications */}
                                <div
                                    onClick={!pushLoading ? handleTogglePush : undefined}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if ((e.key === 'Enter' || e.key === ' ') && !pushLoading) {
                                            e.preventDefault();
                                            handleTogglePush();
                                        }
                                    }}
                                    className={`p-3.5 pl-4 rounded-xl border border-white/10 text-left transition relative overflow-hidden flex items-center justify-between cursor-pointer active:scale-[0.99] select-none hover:border-white/20 ${pushLoading ? 'opacity-80' : ''
                                        }`}
                                    style={{ background: 'linear-gradient(135deg, rgba(168,85,247,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(16px)' }}
                                >
                                    <div className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                                        style={{ background: 'linear-gradient(to bottom, transparent, #a855f7, transparent)' }} />
                                    <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-purple-500/15 border border-purple-500/30 flex items-center justify-center shrink-0">
                                            {pushLoading ? (
                                                <Loader2 className="w-3.5 h-3.5 text-purple-400 animate-spin" />
                                            ) : (
                                                <Smartphone className="w-3.5 h-3.5 text-purple-400" />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-mono uppercase tracking-wider text-[#94A3B8]">Alerts & Reminders</p>
                                            <p className="text-xs font-bold text-white">Push Notifications</p>
                                            <p className="text-[10px] text-white/50">Cycle reminders & lost item tags</p>
                                        </div>
                                    </div>
                                    <div className="pointer-events-none shrink-0 flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={pushLoading}
                                            tabIndex={-1}
                                            aria-label="Toggle notifications"
                                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${pushEnabled ? 'bg-purple-500 shadow-[0_0_10px_#a855f7]' : 'bg-white/15'
                                                }`}
                                        >
                                            <span
                                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${pushEnabled ? 'translate-x-6' : 'translate-x-1'
                                                    }`}
                                            />
                                        </button>
                                    </div>
                                </div>

                                {/* Install App */}
                                <div
                                    onClick={() => {
                                        if (isInstalledApp) {
                                            alert('JIIT Laundry is already installed and running as a native app on your device!');
                                        } else {
                                            setShowInstallPromptModal(true);
                                        }
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    className={`p-3 pl-4 rounded-xl border border-white/10 text-left transition relative overflow-hidden flex items-center justify-between select-none ${isInstalledApp
                                        ? 'cursor-default'
                                        : 'cursor-pointer active:scale-[0.99] hover:border-white/20'
                                        }`}
                                    style={{ background: 'linear-gradient(135deg, rgba(45,212,191,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(16px)' }}
                                >
                                    <div className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                                        style={{ background: 'linear-gradient(to bottom, transparent, #2DD4BF, transparent)' }} />
                                    <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                                            {isInstalledApp ? (
                                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-300" />
                                            ) : (
                                                <Download className="w-3.5 h-3.5 text-teal-300" />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-mono uppercase tracking-wider text-[#94A3B8]">PWA Application</p>
                                            <p className="text-xs font-bold text-white">
                                                {isInstalledApp ? 'App Installed to Device' : 'Install App to Home Screen'}
                                            </p>
                                            <p className="text-[10px] text-white/50">
                                                {isInstalledApp ? 'Running in native standalone mode' : 'Direct install for 1-tap card access'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="pointer-events-none shrink-0">
                                        <span
                                            className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold border transition ${isInstalledApp
                                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                                : 'bg-teal-500/20 border-teal-500/40 text-teal-300'
                                                }`}
                                        >
                                            {isInstalledApp ? 'Installed' : 'Install'}
                                        </span>
                                    </div>
                                </div>

                                {/* Share App with Wingmates */}
                                <div
                                    onClick={handleShareApp}
                                    role="button"
                                    tabIndex={0}
                                    className="p-3 pl-4 rounded-xl border border-white/10 text-left transition relative overflow-hidden flex items-center justify-between cursor-pointer active:scale-[0.99] select-none hover:border-white/20"
                                    style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(16px)' }}
                                >
                                    <div className="absolute left-0 top-2.5 bottom-2.5 w-[2.5px] rounded-r-full"
                                        style={{ background: 'linear-gradient(to bottom, transparent, #10b981, transparent)' }} />
                                    <div className="flex items-center gap-3">
                                        <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                                            <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-mono uppercase tracking-wider text-[#94A3B8]">Invite Wingmates</p>
                                            <p className="text-xs font-bold text-white">Share App with Wingmates</p>
                                            <p className="text-[10px] text-white/50">Spread the word to your hostel floor</p>
                                        </div>
                                    </div>
                                    <div className="pointer-events-none shrink-0">
                                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                                            <Share2 className="w-3 h-3" />
                                            <span>Share</span>
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <SectionDivider color="#f43f5e" />

                        {/* 6. Danger Zone */}
                        <div className="space-y-2 pt-1 pb-3">
                            <p className="text-[10px] font-bold text-rose-400/80 px-1 uppercase tracking-wider font-mono">Danger Zone</p>
                            <div className="space-y-2">
                                <button onClick={() => setShowSignOutModal(true)}
                                    className="w-full py-2.5 px-4 rounded-xl border border-amber-500/25 text-left transition active:scale-[0.99] cursor-pointer relative overflow-hidden flex items-center justify-center gap-2"
                                    style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.06) 0%, rgba(255,255,255,0.02) 100%)', backdropFilter: 'blur(12px)' }}>
                                    <LogOut className="w-3.5 h-3.5 text-amber-400" />
                                    <span className="text-xs font-bold text-amber-200">Sign Out of Account</span>
                                </button>
                                <button onClick={() => { setConfirmDeleteChecked(false); setIsDeleteModalOpen(true); }}
                                    className="w-full py-2.5 px-4 rounded-xl border border-rose-500/30 transition active:scale-[0.99] cursor-pointer relative overflow-hidden flex items-center justify-center gap-2 shadow-[0_2px_12px_rgba(244,63,94,0.1)]"
                                    style={{ background: 'linear-gradient(135deg, rgba(159,18,57,0.18) 0%, rgba(30,10,15,0.4) 100%)', backdropFilter: 'blur(12px)' }}>
                                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                                    <span className="text-xs font-bold text-rose-300">Delete My Account Permanently</span>
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </main>

            {/* Modal: Sign Out */}
            {showSignOutModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl overflow-hidden border border-amber-500/30 shadow-[0_10px_40px_rgba(245,158,11,0.2)] animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
                        style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.07) 0%, rgba(15,12,8,0.95) 100%)', backdropFilter: 'blur(28px)' }}>
                        <div className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
                        <div className="p-6 space-y-5">
                            <div className="flex flex-col items-center gap-3 text-center">
                                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                                    <LogOut className="w-7 h-7 text-amber-400" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-base font-extrabold text-white">Sign out of account?</h3>
                                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                                        You will be returned to the login screen.<br />Your data will remain safe.
                                    </p>
                                </div>
                            </div>

                            {profile && (
                                <div className="flex items-center gap-3 p-3 rounded-2xl border border-white/8"
                                    style={{ background: 'rgba(255,255,255,0.03)' }}>
                                    <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                                        <User className="w-4 h-4 text-amber-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-white truncate">{profile.full_name}</p>
                                        <p className="text-[10px] font-mono text-[#94A3B8] truncate">{profile.email}</p>
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <button
                                    onClick={handleConfirmSignOut}
                                    disabled={signingOut}
                                    className="w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
                                    style={{ background: 'linear-gradient(to right, #d97706, #b45309)', color: '#fff' }}>
                                    {signingOut
                                        ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Signing out...</span></>
                                        : <><LogOut className="w-4 h-4" /><span>Yes, Sign Out</span></>}
                                </button>
                                <button
                                    onClick={() => setShowSignOutModal(false)}
                                    disabled={signingOut}
                                    className="w-full py-2.5 rounded-xl border border-white/10 text-white/70 hover:text-white text-xs font-semibold cursor-pointer transition"
                                    style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(8px)' }}>
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Edit Name */}
            {isEditingName && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl overflow-hidden border border-white/20 shadow-2xl animate-in zoom-in-95 duration-150"
                        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.04) 100%)', backdropFilter: 'blur(24px)' }}>
                        <div className="h-[1.5px] w-full"
                            style={{ background: `linear-gradient(to right, transparent, ${accent}, transparent)` }} />
                        <div className="p-5 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                                    <Edit3 className="w-4 h-4" style={{ color: accent }} /><span>Edit Full Name</span>
                                </h3>
                                <button onClick={() => setIsEditingName(false)}
                                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <form onSubmit={handleSaveName} className="space-y-3.5">
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-white/80">Full Name</label>
                                    <input type="text" value={newName} onChange={e => setNewName(e.target.value)}
                                        required maxLength={50}
                                        onFocus={e => { e.target.style.borderColor = accent; }}
                                        onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.15)'; }}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white text-xs focus:outline-none transition-colors" />
                                </div>
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setIsEditingName(false)}
                                        className="flex-1 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={savingName}
                                        className="flex-1 py-2.5 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                        style={{ background: `linear-gradient(to right, ${accent}cc, ${accent}88)` }}>
                                        {savingName ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save Name'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Edit WhatsApp */}
            {isEditingPhone && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl overflow-hidden border border-white/20 shadow-2xl animate-in zoom-in-95 duration-150"
                        style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.04) 100%)', backdropFilter: 'blur(24px)' }}>
                        <div className="h-[1.5px] w-full"
                            style={{ background: `linear-gradient(to right, transparent, ${accent}, transparent)` }} />
                        <div className="p-5 space-y-4">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                                    <MessageCircle className="w-4 h-4 text-emerald-400" /><span>Edit WhatsApp Number</span>
                                </h3>
                                <button onClick={() => setIsEditingPhone(false)}
                                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <form onSubmit={handleSavePhone} className="space-y-3.5">
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-white/80">WhatsApp Number</label>
                                    <div className="flex items-center gap-2">
                                        <span className="px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white/60 text-xs font-mono flex-shrink-0">+91</span>
                                        <input type="tel" value={newPhone}
                                            onChange={e => setNewPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                                            placeholder="9876543210" required maxLength={10}
                                            onFocus={e => { e.target.style.borderColor = accent; }}
                                            onBlur={e => { e.target.style.borderColor = 'rgba(255,255,255,0.15)'; }}
                                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white font-mono text-xs focus:outline-none transition-colors" />
                                    </div>
                                    <p className="text-[10px] text-[#94A3B8]">10-digit number. Others use this to contact you for Lost & Found.</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setIsEditingPhone(false)}
                                        className="flex-1 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={savingPhone}
                                        className="flex-1 py-2.5 rounded-xl text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                        style={{ background: `linear-gradient(to right, ${accent}cc, ${accent}88)` }}>
                                        {savingPhone ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save Phone'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Delete Account */}
            {isDeleteModalOpen && profile && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-4">
                    <div
                        className="w-full max-w-sm rounded-3xl overflow-hidden border border-rose-500/40 shadow-[0_10px_50px_rgba(244,63,94,0.25)] animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
                        style={{
                            background: 'linear-gradient(135deg, rgba(244,63,94,0.07) 0%, rgba(15,8,10,0.97) 100%)',
                            backdropFilter: 'blur(28px)',
                        }}
                    >
                        <div className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-rose-500 to-transparent" />
                        <div className="p-6 space-y-5">
                            <div className="flex flex-col items-center gap-3 text-center">
                                <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shadow-[0_0_20px_rgba(244,63,94,0.2)]">
                                    <Trash2 className="w-7 h-7 text-rose-400" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-base font-extrabold text-white">Permanently Delete Account?</h3>
                                    <p className="text-xs text-rose-400/90 font-medium leading-relaxed">
                                        This action cannot be undone.<br />All your data will be purged forever.
                                    </p>
                                </div>
                            </div>

                            <div
                                className="p-3.5 rounded-2xl border border-white/8 space-y-2 text-[11px]"
                                style={{ background: 'rgba(255,255,255,0.03)' }}
                            >
                                <p className="font-bold text-white/90">This will immediately delete:</p>
                                <ul className="space-y-1.5 text-white/60">
                                    {[
                                        'Your student profile & WhatsApp link',
                                        'All your laundry slip records',
                                        'All your Lost & Found listings',
                                        'All your announcements & upvotes',
                                        `Freed laundry number #${profile.laundry_number} for reassignment`,
                                    ].map((item) => (
                                        <li key={item} className="flex items-start gap-2">
                                            <span className="w-1 h-1 rounded-full bg-rose-500/60 mt-1.5 shrink-0" />
                                            <span>{item}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>

                            <label
                                className="flex items-start gap-3 p-3 rounded-2xl border border-white/10 cursor-pointer"
                                style={{ background: 'rgba(255,255,255,0.03)' }}
                            >
                                <input
                                    type="checkbox"
                                    checked={confirmDeleteChecked}
                                    onChange={e => setConfirmDeleteChecked(e.target.checked)}
                                    className="mt-0.5 rounded border-white/30 text-rose-500 focus:ring-0 cursor-pointer accent-rose-500"
                                />
                                <span className="text-[11px] text-white/80 leading-relaxed">
                                    I understand that deleting my account is permanent and all my data will be purged.
                                </span>
                            </label>

                            <div className="space-y-2">
                                <button
                                    onClick={handleDeleteAccount}
                                    disabled={!confirmDeleteChecked || deletingAccount}
                                    className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] ${confirmDeleteChecked
                                        ? 'cursor-pointer'
                                        : 'opacity-40 cursor-not-allowed'
                                        }`}
                                    style={
                                        confirmDeleteChecked
                                            ? { background: 'linear-gradient(to right, #e11d48, #9f1239)', color: '#fff' }
                                            : { background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.3)' }
                                    }
                                >
                                    {deletingAccount ? (
                                        <><Loader2 className="w-4 h-4 animate-spin" /><span>Purging account...</span></>
                                    ) : (
                                        <><Trash2 className="w-4 h-4" /><span>Permanently Delete Everything</span></>
                                    )}
                                </button>
                                <button
                                    onClick={() => setIsDeleteModalOpen(false)}
                                    disabled={deletingAccount}
                                    className="w-full py-2.5 rounded-xl border border-white/10 text-white/70 hover:text-white text-xs font-semibold cursor-pointer transition"
                                    style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(8px)' }}
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Force Open PWA Install Dialog */}
            {showInstallPromptModal && (
                <PwaInstallPrompt
                    forceOpen={true}
                    onCloseForce={() => setShowInstallPromptModal(false)}
                />
            )}

            {/* Notifications Drawer */}
            <NotificationDrawer
                isOpen={isNotificationOpen}
                onClose={() => setIsNotificationOpen(false)}
            />

            <StudentNavbar activeTab="profile" />
        </div>
    );
}