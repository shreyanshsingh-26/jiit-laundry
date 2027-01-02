/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import NotificationDrawer from '@/app/components/NotificationDrawer';
import StudentNavbar from '@/app/components/StudentNavbar';
import PwaHeaderButton from '@/app/components/PwaHeaderButton';
import {
    Bell,
    Settings,
    Search,
    AlertTriangle,
    Plus,
    Share2,
    MessageCircle,
    ZoomIn,
    X,
    Tag,
    Clock,
} from 'lucide-react';

interface LostFoundPost {
    id: string;
    user_id: string;
    author_name: string;
    author_whatsapp: string;
    type: 'lost' | 'found';
    title: string;
    brand: string | null;
    laundry_number_tagged: string | null;
    image_url: string | null;
    status: string;
    created_at: string;
    expires_at: string;
}

type FilterType = 'all' | 'lost' | 'found';

function formatRelativeTime(dateStr: string): string {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHrs = Math.floor(diffMins / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 21) return `${diffDays}d ago`;
    return new Date(dateStr).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// 💬 Premium WhatsApp Connect Template
function formatWhatsAppUrl(number: string, itemTitle: string, type: 'lost' | 'found', laundryTag?: string | null): string {
    let clean = number.replace(/[^0-9]/g, '');
    if (clean.length === 10) clean = `91${clean}`;
    const text = encodeURIComponent(
        `*JIIT Hostel Laundry — Lost & Found*\n\n` +
        `Hey! I saw your *${type === 'lost' ? '🔴 LOST' : '🟢 FOUND'}* post for "*${itemTitle}*"${laundryTag ? ` (Tag #${laundryTag})` : ''} on the JIIT Laundry App.\n\n` +
        `I'd like to connect regarding this item.`
    );
    return `https://wa.me/${clean}?text=${text}`;
}

export default function LostFoundPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    // ⚡ Instant Cache Hydration (0ms Load)
    const [posts, setPosts] = useState<LostFoundPost[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const cached = sessionStorage.getItem('jiit_lf_posts_cache');
                if (cached) return JSON.parse(cached);
            } catch { }
        }
        return [];
    });

    const [loading, setLoading] = useState(() => {
        if (typeof window !== 'undefined' && sessionStorage.getItem('jiit_lf_posts_cache')) {
            return false;
        }
        return true;
    });

    const [filter, setFilter] = useState<FilterType>('all');
    const [zoomImage, setZoomImage] = useState<string | null>(null);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [searchQuery, setSearchQuery] = useState('');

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
            .channel('lost_found_bell_alerts')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'user_notifications',
                },
                () => {
                    void fetchUnread();
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            void supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Fetch posts silently & update cache
    useEffect(() => {
        let isMounted = true;

        async function fetchPosts() {
            try {
                const nowIso = new Date().toISOString();
                const { data, error } = await supabase
                    .from('lost_found_posts')
                    .select('*')
                    .eq('status', 'active')
                    .gt('expires_at', nowIso)
                    .order('created_at', { ascending: false });

                if (error) throw error;
                if (isMounted && data) {
                    setPosts(data);
                    // Update cache for next instant load
                    sessionStorage.setItem('jiit_lf_posts_cache', JSON.stringify(data));
                }
            } catch (err) {
                console.error('Error fetching lost & found posts:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void fetchPosts();

        // ⚡ Stable Realtime Channel
        const channel = supabase
            .channel('lost_found_feed_realtime')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'lost_found_posts',
                },
                (payload) => {
                    const nowIso = new Date().toISOString();

                    if (payload.eventType === 'INSERT') {
                        const newPost = payload.new as LostFoundPost;
                        if (newPost.status === 'active' && newPost.expires_at > nowIso) {
                            setPosts((prev) => {
                                const next = [newPost, ...prev.filter((p) => p.id !== newPost.id)];
                                sessionStorage.setItem('jiit_lf_posts_cache', JSON.stringify(next));
                                return next;
                            });
                        }
                    } else if (payload.eventType === 'UPDATE') {
                        const updated = payload.new as LostFoundPost;
                        setPosts((prev) => {
                            let next: LostFoundPost[];
                            if (updated.status !== 'active' || updated.expires_at <= nowIso) {
                                next = prev.filter((p) => p.id !== updated.id);
                            } else {
                                next = prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p));
                            }
                            sessionStorage.setItem('jiit_lf_posts_cache', JSON.stringify(next));
                            return next;
                        });
                    } else if (payload.eventType === 'DELETE') {
                        const deleted = payload.old as { id: string };
                        setPosts((prev) => {
                            const next = prev.filter((p) => p.id !== deleted.id);
                            sessionStorage.setItem('jiit_lf_posts_cache', JSON.stringify(next));
                            return next;
                        });
                    }
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            void supabase.removeChannel(channel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const lostCount = useMemo(() => posts.filter((p) => p.type === 'lost').length, [posts]);
    const foundCount = useMemo(() => posts.filter((p) => p.type === 'found').length, [posts]);

    const filteredPosts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase().replace('#', '');
        return posts.filter((post) => {
            if (filter !== 'all' && post.type !== filter) return false;
            if (!q) return true;
            return (
                post.title.toLowerCase().includes(q) ||
                (post.brand && post.brand.toLowerCase().includes(q)) ||
                (post.laundry_number_tagged && post.laundry_number_tagged.toLowerCase().includes(q))
            );
        });
    }, [posts, filter, searchQuery]);

    // 📤 WhatsApp / Native Share Template
    const handleShare = async (post: LostFoundPost) => {
        const text =
            `*JIIT Hostel Laundry — Lost & Found Alert*\n\n` +
            `${post.type === 'lost' ? '🔴 LOST ITEM' : '🟢 FOUND ITEM'}: *${post.title}*\n` +
            `${post.laundry_number_tagged ? `🏷️ Tag: #${post.laundry_number_tagged}\n` : ''}` +
            `${post.brand ? `🏷️ Brand: ${post.brand}\n` : ''}` +
            `👤 Reported by: ${post.author_name.split(' ')[0]}\n\n` +
            `👉 View & claim on JIIT Laundry App:\nhttps://jiit-laundry.vercel.app/lost-found`;

        if (navigator.share) {
            try {
                await navigator.share({
                    title: `JIIT Laundry - ${post.title}`,
                    text: text,
                    url: 'https://jiit-laundry.vercel.app/lost-found',
                });
            } catch { }
        } else {
            window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        }
    };

    const renderCard = (post: LostFoundPost) => {
        const isLost = post.type === 'lost';
        const hasImage = Boolean(post.image_url);

        return (
            <div
                key={post.id}
                className="relative rounded-2xl border border-white/10 overflow-hidden flex flex-col justify-between shadow-md group transition hover:border-white/20 bg-[#0d1217]"
            >
                {/* ── CARD WITH PHOTO ── */}
                {hasImage ? (
                    <div className="relative w-full h-36 bg-black/60 overflow-hidden cursor-pointer">
                        <img
                            src={post.image_url!}
                            alt={post.title}
                            onClick={() => setZoomImage(post.image_url!)}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/65 pointer-events-none" />
                        <div
                            onClick={() => setZoomImage(post.image_url!)}
                            className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                        >
                            <ZoomIn className="w-4 h-4 text-white drop-shadow" />
                        </div>

                        {/* Top Overlay Pills */}
                        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                            <span
                                className={`h-6 px-2.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide shadow-md border flex items-center gap-1.5 ${isLost
                                    ? 'bg-rose-950/90 border-rose-500/60 text-rose-200'
                                    : 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                                    }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${isLost ? 'bg-rose-500' : 'bg-emerald-400'}`} />
                                <span>{isLost ? 'LOST' : 'FOUND'}</span>
                            </span>

                            {post.laundry_number_tagged && (
                                <span className="h-6 px-2.5 rounded-full text-[11px] font-mono font-black bg-black/90 border border-cyan-400/50 text-cyan-300 shadow-md flex items-center">
                                    #{post.laundry_number_tagged}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    /* ── CARD WITHOUT PHOTO ── */
                    <div className="p-3 pb-0 flex items-center justify-between gap-1">
                        <span
                            className={`h-6 px-2.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border flex items-center ${isLost
                                ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                                : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                                }`}
                        >
                            {isLost ? '🔴 LOST' : '🟢 FOUND'}
                        </span>

                        {post.laundry_number_tagged && (
                            <span className="h-5 px-2 rounded-full text-[10px] font-mono font-black bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 flex items-center">
                                #{post.laundry_number_tagged}
                            </span>
                        )}
                    </div>
                )}

                {/* ── CARD BODY INFO ── */}
                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                        <h4 className="text-sm font-bold text-white leading-tight line-clamp-2">
                            {post.title}
                        </h4>

                        {post.brand && (
                            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[11px] text-cyan-300 font-mono">
                                <Tag className="w-3 h-3 text-cyan-400" />
                                <span className="truncate max-w-[100px]">{post.brand}</span>
                            </div>
                        )}
                    </div>

                    {/* Author & Time Meta */}
                    <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[10px] text-[#94A3B8]">
                        <span className="truncate max-w-[70px]">{post.author_name.split(' ')[0]}</span>
                        <span className="flex items-center gap-0.5 font-mono text-[9px]">
                            <Clock className="w-2.5 h-2.5 text-[#94A3B8]" />
                            {formatRelativeTime(post.created_at)}
                        </span>
                    </div>
                </div>

                {/* ── CARD ACTION BUTTONS ── */}
                <div className="p-2 pt-0 grid grid-cols-4 gap-1.5">
                    <button
                        onClick={() => handleShare(post)}
                        className="col-span-1 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 hover:bg-white/10 text-white/70 hover:text-white flex items-center justify-center active:scale-95 transition cursor-pointer"
                        title="Share listing"
                    >
                        <Share2 className="w-3 h-3" />
                    </button>

                    <a
                        href={formatWhatsAppUrl(post.author_whatsapp, post.title, post.type, post.laundry_number_tagged)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-3 py-1.5 px-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-[10px] flex items-center justify-center gap-1 active:scale-95 transition shadow-sm"
                    >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Connect</span>
                    </a>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-1/4 w-[340px] sm:w-[500px] h-[300px] bg-rose-600/10 rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/2 right-[-80px] w-64 h-64 bg-cyan-600/10 rounded-full blur-[100px] pointer-events-none z-0" />

            {/* ====== HEADER ====== */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center p-0.5 border border-white/20 bg-white/[0.06] backdrop-blur-md">
                        <img src="/logo.png" alt="Logo" className="w-full h-full object-cover rounded-[10px]" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] text-cyan-400 font-mono font-semibold tracking-wider">
                            HOSTEL {new Date().getFullYear()}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <PwaHeaderButton />
                    <button
                        onClick={() => router.push('/report')}
                        className="px-2.5 py-1.5 rounded-full border border-amber-500/30 text-amber-300 hover:text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm bg-amber-500/10 backdrop-blur-md"
                    >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Report</span>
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
                                : 'text-cyan-400'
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
                        className="w-8 h-8 rounded-xl border border-white/15 flex items-center justify-center active:scale-95 transition cursor-pointer bg-white/[0.06] backdrop-blur-md"
                        title="Settings & Profile"
                    >
                        <Settings className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            {/* ====== MAIN CONTENT ====== */}
            <main className="relative z-20 max-w-md w-full mx-auto space-y-3 pt-1">
                {/* ── ACTION BAR ── */}
                <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    <button
                        onClick={() => router.push('/lost-found/my-posts')}
                        className="py-3 px-3.5 rounded-2xl border border-rose-500/25 text-left transition group active:scale-[0.98] cursor-pointer relative overflow-hidden flex items-center justify-between shadow-sm bg-[#0d1217]"
                    >
                        <div
                            className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
                            style={{ background: 'linear-gradient(to bottom, transparent, #f43f5e, transparent)' }}
                        />
                        <div className="flex items-center gap-2 pl-1.5">
                            <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-500/30 flex items-center justify-center group-hover:bg-rose-500/30 transition">
                                <Search className="w-3.5 h-3.5 text-rose-400" />
                            </div>
                            <div>
                                <p className="text-xs font-bold text-white group-hover:text-rose-200 transition">My Posts</p>
                                <p className="text-[9px] text-[#94A3B8]">Your listings</p>
                            </div>
                        </div>
                    </button>

                    <button
                        onClick={() => router.push('/lost-found/create')}
                        className="py-3 px-3.5 rounded-2xl border border-cyan-500/30 text-left transition group active:scale-[0.98] cursor-pointer relative overflow-hidden flex items-center justify-between shadow-sm bg-[#0d1217]"
                    >
                        <div
                            className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full"
                            style={{ background: 'linear-gradient(to bottom, transparent, #06b6d4, transparent)' }}
                        />
                        <div className="flex items-center gap-2 pl-1.5">
                            <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-500/35 flex items-center justify-center group-hover:bg-cyan-500/30 transition">
                                <Plus className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div>
                                <p className="text-xs font-bold text-white group-hover:text-cyan-200 transition">Post Item</p>
                                <p className="text-[9px] text-[#94A3B8]">Lost or Found</p>
                            </div>
                        </div>
                    </button>
                </div>
                {/* ── SEARCH BAR ── */}
                <div className="relative">
                    <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search item, brand, or #tag..."
                        className="w-full pl-9 pr-8 py-2 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-cyan-400 transition"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
                {/* ── ROW 2: INSTANT FILTER PILLS ── */}
                <div className="flex items-center gap-2 pt-0.5">
                    <button
                        onClick={() => setFilter('all')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'all'
                            ? 'bg-white/15 border border-white/30 text-white shadow-sm'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span>All</span>
                        <span suppressHydrationWarning className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-white/10 text-white/70">
                            {posts.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setFilter('lost')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'lost'
                            ? 'bg-rose-950/60 border border-rose-500/60 text-rose-300 shadow-sm'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        <span>Lost</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-rose-500/20 text-rose-300">
                            {lostCount}
                        </span>
                    </button>

                    <button
                        onClick={() => setFilter('found')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'found'
                            ? 'bg-emerald-950/60 border border-emerald-500/60 text-emerald-300 shadow-sm'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>Found</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-emerald-500/20 text-emerald-300">
                            {foundCount}
                        </span>
                    </button>
                </div>

                {/* ====== SKELETON LOADERS (Only on very first empty visit) ====== */}
                {loading && posts.length === 0 ? (
                    <div className="grid grid-cols-2 gap-3 pt-1 animate-pulse">
                        {[1, 2, 3, 4].map((i) => (
                            <div key={i} className="h-44 rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-3">
                                <div className="w-full h-24 rounded-xl bg-white/5" />
                                <div className="h-3 w-3/4 bg-white/10 rounded" />
                                <div className="h-2 w-1/2 bg-white/5 rounded" />
                            </div>
                        ))}
                    </div>
                ) : filteredPosts.length === 0 ? (
                    /* ====== EMPTY STATE ====== */
                    <div className="rounded-3xl p-8 border border-white/10 bg-[#0d1217] text-center space-y-3.5 my-4">
                        <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
                            <Search className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">
                                {filter === 'all'
                                    ? 'Nothing lost or found right now'
                                    : `No ${filter.toUpperCase()} items reported yet`}
                            </h3>
                            <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                Misplaced a cloth in the laundry, or found someone else&apos;s item in your batch?
                            </p>
                        </div>
                        <button
                            onClick={() => router.push('/lost-found/create')}
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Post First Listing</span>
                        </button>
                    </div>
                ) : (
                    /* ====== 2-COLUMN MASONRY FEED ====== */
                    <div className="grid grid-cols-2 gap-3 items-start pt-1">
                        <div className="space-y-3">
                            {filteredPosts
                                .filter((_, idx) => idx % 2 === 0)
                                .map((post) => renderCard(post))}
                        </div>
                        <div className="space-y-3">
                            {filteredPosts
                                .filter((_, idx) => idx % 2 !== 0)
                                .map((post) => renderCard(post))}
                        </div>
                    </div>
                )}
            </main>

            {/* ====== COMPACT FLOATING CREATE FAB ====== */}
            <div className="fixed bottom-24 right-4 z-40 pointer-events-none">
                <button
                    onClick={() => router.push('/lost-found/create')}
                    aria-label="Create Lost or Found Listing"
                    className="pointer-events-auto w-11 h-11 rounded-full border border-cyan-300/60 text-black flex items-center justify-center shadow-[0_8px_24px_rgba(34,211,238,0.35)] active:scale-95 transition cursor-pointer"
                    style={{
                        background: 'linear-gradient(135deg, #22d3ee 0%, #0284c7 100%)',
                    }}
                >
                    <Plus className="w-5 h-5 text-black stroke-[2.75]" />
                </button>
            </div>
            {/* ====== ULTRA-PREMIUM FLOATING NAVBAR ====== */}
            <StudentNavbar activeTab="lost-found" />

            {/* ====== FULL SCREEN IMAGE ZOOM MODAL ====== */}
            {zoomImage && (
                <div
                    onClick={() => setZoomImage(null)}
                    className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 animate-in fade-in duration-150"
                >
                    <div className="flex justify-end p-2">
                        <button
                            onClick={() => setZoomImage(null)}
                            className="w-9 h-9 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer hover:bg-white/30"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                    <div className="flex-1 flex items-center justify-center p-2">
                        <img
                            src={zoomImage}
                            alt="Enlarged view"
                            className="max-h-[75vh] max-w-full object-contain rounded-2xl shadow-2xl"
                        />
                    </div>
                    <p className="text-center text-[11px] font-mono text-[#94A3B8] pb-4">
                        Tap anywhere to close
                    </p>
                </div>
            )}

            {/* ====== NOTIFICATIONS DRAWER ====== */}
            <NotificationDrawer
                isOpen={isNotificationOpen}
                onClose={() => setIsNotificationOpen(false)}
            />
        </div>
    );
}