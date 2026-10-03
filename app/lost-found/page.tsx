/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    Bell,
    User,
    FileText,
    Search,
    MessageSquare,
    AlertTriangle,
    Plus,
    Share2,
    MessageCircle,
    Loader2,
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

// Format relative time (e.g. "2h ago", "Yesterday")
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

// Clean WhatsApp number & build URL
function formatWhatsAppUrl(number: string, itemTitle: string, type: 'lost' | 'found'): string {
    let clean = number.replace(/[^0-9]/g, '');
    if (clean.length === 10) clean = `91${clean}`;
    const text = encodeURIComponent(
        `Hi! I saw your ${type === 'lost' ? 'Lost' : 'Found'} post for "${itemTitle}" on the JIIT Laundry app.`
    );
    return `https://wa.me/${clean}?text=${text}`;
}

export default function LostFoundPage() {
    const router = useRouter();
    const supabase = createClient();

    const [loading, setLoading] = useState(true);
    const [posts, setPosts] = useState<LostFoundPost[]>([]);
    const [filter, setFilter] = useState<FilterType>('all');
    const [zoomImage, setZoomImage] = useState<string | null>(null);

    useEffect(() => {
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
                if (data) setPosts(data);
            } catch (err) {
                console.error('Error fetching lost & found posts:', err);
            } finally {
                setLoading(false);
            }
        }
        fetchPosts();
    }, [supabase]);

    const lostCount = posts.filter((p) => p.type === 'lost').length;
    const foundCount = posts.filter((p) => p.type === 'found').length;

    const filteredPosts = posts.filter((post) => {
        if (filter === 'all') return true;
        return post.type === filter;
    });

    const handleShare = async (post: LostFoundPost) => {
        const text = `${post.type === 'lost' ? '🔴 LOST' : '🟢 FOUND'}: ${post.title}${post.laundry_number_tagged ? ` (#${post.laundry_number_tagged})` : ''
            }${post.brand ? ` [${post.brand}]` : ''} - Check on JIIT Laundry App!`;

        if (navigator.share) {
            try {
                await navigator.share({
                    title: `JIIT Laundry - ${post.title}`,
                    text: text,
                    url: window.location.href,
                });
            } catch { }
        } else {
            window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
        }
    };

    // Reusable single card renderer for Masonry layout
    const renderCard = (post: LostFoundPost) => {
        const isLost = post.type === 'lost';
        const hasImage = Boolean(post.image_url);

        return (
            <div
                key={post.id}
                className="glass-panel rounded-2xl border border-white/15 overflow-hidden flex flex-col justify-between shadow-lg relative group transition hover:border-white/25"
            >
                {/* ── CARD WITH PHOTO ── */}
                {hasImage ? (
                    <div className="relative w-full h-36 bg-black/50 overflow-hidden cursor-pointer">
                        <img
                            src={post.image_url!}
                            alt={post.title}
                            onClick={() => setZoomImage(post.image_url!)}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div
                            onClick={() => setZoomImage(post.image_url!)}
                            className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                        >
                            <ZoomIn className="w-4 h-4 text-white drop-shadow" />
                        </div>

                                                {/* Top Overlay Pills (Exact Same Size & Balance) */}
                        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                            <span
                                className={`h-6 px-2.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide backdrop-blur-md shadow-sm border flex items-center gap-1.5 ${
                                    isLost
                                        ? 'bg-rose-950/80 border-rose-500/60 text-rose-200'
                                        : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                                }`}
                            >
                                <span className={`w-2 h-2 rounded-full ${isLost ? 'bg-rose-500 shadow-[0_0_6px_#f43f5e]' : 'bg-emerald-400 shadow-[0_0_6px_#34d399]'}`} />
                                <span>{isLost ? 'LOST' : 'FOUND'}</span>
                            </span>

                            {post.laundry_number_tagged && (
                                <span className="h-6 px-2.5 rounded-full text-[11px] font-mono font-black bg-black/85 border border-[#2DD4BF]/70 text-[#2DD4BF] backdrop-blur-md shadow-sm flex items-center">
                                    #{post.laundry_number_tagged}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    /* ── CARD WITHOUT PHOTO ── */
                    <div className="p-3 pb-0 flex items-center justify-between gap-1">
                        <span
                            className={`h-6 px-2.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide border flex items-center ${isLost
                                    ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                                    : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                                }`}
                        >
                            {isLost ? '🔴 LOST' : '🟢 FOUND'}
                        </span>

                        {post.laundry_number_tagged && (
                            <span className="h-5 px-2 rounded-full text-[10px] font-mono font-black bg-teal-500/15 border border-[#2DD4BF]/50 text-[#2DD4BF] flex items-center">
                                #{post.laundry_number_tagged}
                            </span>
                        )}
                    </div>
                )}

                                {/* ── CARD BODY INFO ── */}
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                        <h4 className="text-[15px] font-extrabold text-white leading-tight line-clamp-2">
                            {post.title}
                        </h4>

                        {post.brand && (
                            <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[12px] text-[#2DD4BF] font-mono">
                                <Tag className="w-3 h-3 text-[#2DD4BF]" />
                                <span className="truncate max-w-[100px]">{post.brand}</span>
                            </div>
                        )}
                    </div>

                    {/* Author & Time Meta */}
                    <div className="pt-1 border-t border-white/5 flex items-center justify-between text-[10px] text-[#94A3B8]">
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
                        href={formatWhatsAppUrl(post.author_whatsapp, post.title, post.type)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-3 py-1.5 px-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold text-[10px] flex items-center justify-center gap-1 active:scale-95 transition shadow-sm"
                    >
                        <MessageCircle className="w-3 h-3" />
                        <span> Connect</span>
                    </a>
                </div>
            </div>
        );
    };
    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading listings...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[500px] h-[350px] bg-gradient-to-b from-[#2DD4BF]/12 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/2 right-[-80px] w-64 h-64 bg-[#0D9488]/10 rounded-full blur-[90px] pointer-events-none z-0" />

            {/* ====== HEADER ====== */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden glass-panel flex items-center justify-center p-0.5 border border-white/20">
                        <img src="/logo.png" alt="Logo" className="w-full h-full object-cover rounded-[10px]" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] text-[#2DD4BF] font-mono font-semibold tracking-wider">
                            HOSTEL {new Date().getFullYear()}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => router.push('/report')}
                        className="px-2.5 py-1.5 rounded-full glass-panel border border-amber-500/30 text-amber-300 hover:text-amber-200 hover:border-amber-400/50 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm"
                    >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Report</span>
                    </button>
                    <button
                        onClick={() => alert('Notification Center coming soon!')}
                        className="w-8 h-8 rounded-xl glass-panel border border-white/15 flex items-center justify-center relative active:scale-95 transition cursor-pointer"
                    >
                        <Bell className="w-4 h-4 text-[#2DD4BF]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute top-2 right-2 ring-2 ring-[#070B0E]" />
                    </button>
                    <button
                        onClick={() => router.push('/profile')}
                        className="w-8 h-8 rounded-xl glass-panel border border-white/15 flex items-center justify-center active:scale-95 transition cursor-pointer"
                    >
                        <User className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            {/* ====== MAIN CONTENT ====== */}
            <main className="relative z-20 max-w-md w-full mx-auto space-y-3 pt-1">
                {/* ── ROW 1: TOP CONTROL BAR ── */}
                <div className="flex items-center justify-between">
                    <button
                        onClick={() => router.push('/lost-found/my-posts')}
                        className="px-3 py-1.5 rounded-xl glass-panel border border-white/15 text-xs font-semibold text-white/80 hover:text-white transition cursor-pointer active:scale-95 flex items-center gap-1.5"
                    >
                        <span>👤 My Posts</span>
                    </button>

                    <button
                        onClick={() => router.push('/lost-found/create')}
                        className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 stroke-[3]" />
                        <span>+ Post Item</span>
                    </button>
                </div>

                {/* ── ROW 2: INSTANT FILTER PILLS ── */}
                <div className="flex items-center gap-2 pt-0.5">
                    <button
                        onClick={() => setFilter('all')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'all'
                                ? 'bg-teal-500/25 border border-[#2DD4BF] text-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span>All</span>
                        <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${filter === 'all' ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]' : 'bg-white/10 text-white/50'
                                }`}
                        >
                            {posts.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setFilter('lost')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'lost'
                                ? 'bg-rose-950/50 border border-rose-500/60 text-rose-300 shadow-[0_0_12px_rgba(225,29,72,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span>🔴 Lost</span>
                        <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${filter === 'lost' ? 'bg-rose-500/20 text-rose-300' : 'bg-white/10 text-white/50'
                                }`}
                        >
                            {lostCount}
                        </span>
                    </button>

                    <button
                        onClick={() => setFilter('found')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 ${filter === 'found'
                                ? 'bg-emerald-950/50 border border-emerald-500/60 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span>🟢 Found</span>
                        <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${filter === 'found' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/50'
                                }`}
                        >
                            {foundCount}
                        </span>
                    </button>
                </div>

                {/* ====== 2-COLUMN MASONRY FEED (Zero Dead Gaps) ====== */}
                {filteredPosts.length === 0 ? (
                    <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-3.5 my-4">
                        <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center mx-auto text-[#2DD4BF]">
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
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Post First Listing</span>
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3 items-start pt-1">
                        {/* ── LEFT COLUMN (Indices 0, 2, 4...) ── */}
                        <div className="space-y-3">
                            {filteredPosts
                                .filter((_, idx) => idx % 2 === 0)
                                .map((post) => renderCard(post))}
                        </div>

                        {/* ── RIGHT COLUMN (Indices 1, 3, 5...) ── */}
                        <div className="space-y-3">
                            {filteredPosts
                                .filter((_, idx) => idx % 2 !== 0)
                                .map((post) => renderCard(post))}
                        </div>
                    </div>
                )}
            </main>

            {/* ====== FLOATING + CREATE BUTTON (Anchored ~0.75" above navbar on laptop & phone) ====== */}
            <div className="fixed bottom-36 left-1/2 -translate-x-1/2 w-full max-w-md px-4 flex justify-end pointer-events-none z-30">
                <button
                    onClick={() => router.push('/lost-found/create')}
                    className="pointer-events-auto px-4 py-2.5 rounded-full bg-gradient-to-r from-teal-400 to-emerald-500 text-black font-extrabold text-xs flex items-center gap-1.5 shadow-[0_4px_25px_rgba(45,212,191,0.5)] hover:shadow-[0_6px_30px_rgba(45,212,191,0.7)] active:scale-95 transition cursor-pointer"
                >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Create</span>
                </button>
            </div>

            {/* ====== BOTTOM NAVBAR ====== */}
            <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm">
                <div className="glass-panel rounded-full p-2 border border-white/20 shadow-[0_10px_35px_rgba(0,0,0,0.6)] backdrop-blur-2xl flex items-center justify-around">
                    <button
                        onClick={() => router.push('/record')}
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer"
                    >
                        <FileText className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Records</span>
                    </button>
                    <button
                        onClick={() => router.push('/lost-found')}
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 shadow-[0_0_15px_rgba(45,212,191,0.3)] cursor-pointer"
                    >
                        <Search className="w-4 h-4" />
                        <span className="text-[10px] font-bold">Lost/Found</span>
                    </button>
                    <button
                        onClick={() => router.push('/community')}
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer"
                    >
                        <MessageSquare className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Community</span>
                    </button>
                    <button
                        onClick={() => router.push('/profile')}
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer"
                    >
                        <User className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Profile</span>
                    </button>
                </div>
            </nav>

            {/* ====== FULL SCREEN IMAGE ZOOM MODAL ====== */}
            {zoomImage && (
                <div
                    onClick={() => setZoomImage(null)}
                    className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col justify-between p-4 animate-in fade-in duration-150"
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
        </div>
    );
}