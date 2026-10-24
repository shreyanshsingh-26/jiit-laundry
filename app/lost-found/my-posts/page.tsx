/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Loader2,
    Trash2,
    Edit3,
    CheckCircle2,
    RotateCcw,
    X,
    Tag,
    Plus,
    Clock,
    RefreshCw,
} from 'lucide-react';

interface MyPost {
    id: string;
    user_id: string;
    type: 'lost' | 'found';
    title: string;
    brand: string | null;
    laundry_number_tagged: string | null;
    image_url: string | null;
    storage_path: string | null;
    status: 'active' | 'resolved';
    created_at: string;
    expires_at: string;
}

type MyPostFilter = 'all' | 'active' | 'resolved' | 'expired';
type ActionType = 'resolve' | 'relist';

export default function MyLostFoundPostsPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [studentName, setStudentName] = useState<string>('Student');
    const [posts, setPosts] = useState<MyPost[]>([]);
    const [filter, setFilter] = useState<MyPostFilter>('all');

    // Confirmation Modal states
    const [confirmAction, setConfirmAction] = useState<{ post: MyPost; type: ActionType } | null>(null);
    const [actionSubmitting, setActionSubmitting] = useState(false);

    // Delete modal states
    const [postToDelete, setPostToDelete] = useState<MyPost | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Edit modal states
    const [postToEdit, setPostToEdit] = useState<MyPost | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editBrand, setEditBrand] = useState('');
    const [editLaundryNo, setEditLaundryNo] = useState('');
    const [updating, setUpdating] = useState(false);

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
                actor_name: studentName || 'Student',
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

        async function loadMyPosts() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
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
                    setStudentName(prof.full_name);
                }

                const { data, error } = await supabase
                    .from('lost_found_posts')
                    .select('*')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false });

                if (error) throw error;
                if (isMounted && data) setPosts(data);
            } catch (err) {
                console.error('Error fetching my posts:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void loadMyPosts();

        return () => {
            isMounted = false;
        };
    }, [router, supabase]);

    // Execute Confirmed Action (Resolve or Relist)
    const handleExecuteAction = async () => {
        if (!confirmAction) return;
        const { post, type } = confirmAction;

        try {
            setActionSubmitting(true);

            if (type === 'resolve') {
                const { error } = await supabase
                    .from('lost_found_posts')
                    .update({
                        status: 'resolved',
                        resolved_at: new Date().toISOString(),
                    })
                    .eq('id', post.id);

                if (error) throw error;

                setPosts((prev) =>
                    prev.map((p) => (p.id === post.id ? { ...p, status: 'resolved' } : p))
                );

                await logActivity(
                    'lost_found_resolved',
                    `Resolved ${post.type === 'lost' ? 'Lost' : 'Found'} Item: "${post.title}"`,
                    { post_id: post.id, type: post.type, title: post.title }
                );
            } else {
                // Relist: +30 Days fresh lifetime
                const newExpiry = new Date();
                newExpiry.setDate(newExpiry.getDate() + 30);
                const newExpiryIso = newExpiry.toISOString();

                const { error } = await supabase
                    .from('lost_found_posts')
                    .update({
                        status: 'active',
                        expires_at: newExpiryIso,
                        resolved_at: null,
                    })
                    .eq('id', post.id);

                if (error) throw error;

                setPosts((prev) =>
                    prev.map((p) =>
                        p.id === post.id
                            ? { ...p, status: 'active', expires_at: newExpiryIso }
                            : p
                    )
                );

                await logActivity(
                    'lost_found_relisted',
                    `Relisted ${post.type === 'lost' ? 'Lost' : 'Found'} Item to Marketplace (+30d): "${post.title}"`,
                    { post_id: post.id, type: post.type, title: post.title, expires_at: newExpiryIso }
                );
            }

            setConfirmAction(null);
        } catch (err: unknown) {
            console.error('Action error:', err);
            alert((err as Error).message || 'Failed to complete action');
        } finally {
            setActionSubmitting(false);
        }
    };

    // Open edit modal
    const openEditModal = (post: MyPost) => {
        setPostToEdit(post);
        setEditTitle(post.title);
        setEditBrand(post.brand || '');
        setEditLaundryNo(post.laundry_number_tagged || '');
    };

    // Save edited post (if inactive, relists for +30 days)
    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!postToEdit) return;
        if (!editTitle.trim()) {
            alert('Item title is required');
            return;
        }

        const cleanTag = editLaundryNo.trim();
        if (cleanTag && !/^\d{4}$/.test(cleanTag)) {
            alert('Hostel laundry number must be exactly 4 digits (e.g. 0421 or 2450) or left empty.');
            return;
        }

        try {
            setUpdating(true);
            const isInactive = postToEdit.status === 'resolved' || new Date(postToEdit.expires_at) <= new Date();

            let newExpiryIso = postToEdit.expires_at;
            let updatePayload: Record<string, unknown> = {
                title: editTitle.trim(),
                brand: editBrand.trim() || null,
                laundry_number_tagged: cleanTag || null,
            };

            if (isInactive) {
                const newExpiry = new Date();
                newExpiry.setDate(newExpiry.getDate() + 30);
                newExpiryIso = newExpiry.toISOString();
                updatePayload = {
                    ...updatePayload,
                    status: 'active',
                    expires_at: newExpiryIso,
                    resolved_at: null,
                };
            }

            const { error } = await supabase
                .from('lost_found_posts')
                .update(updatePayload)
                .eq('id', postToEdit.id);

            if (error) throw error;

            setPosts((prev) =>
                prev.map((p) =>
                    p.id === postToEdit.id
                        ? {
                            ...p,
                            title: editTitle.trim(),
                            brand: editBrand.trim() || null,
                            laundry_number_tagged: cleanTag || null,
                            status: isInactive ? 'active' : p.status,
                            expires_at: isInactive ? newExpiryIso : p.expires_at,
                        }
                        : p
                )
            );

            await logActivity(
                'lost_found_updated',
                `Updated ${postToEdit.type === 'lost' ? 'Lost' : 'Found'} Listing: "${editTitle.trim()}"`,
                {
                    post_id: postToEdit.id,
                    type: postToEdit.type,
                    title: editTitle.trim(),
                    relisted: isInactive,
                }
            );

            setPostToEdit(null);
        } catch (err: unknown) {
            console.error('Error saving post:', err);
            alert((err as Error).message || 'Could not update listing');
        } finally {
            setUpdating(false);
        }
    };

    // Confirm permanent deletion
    const confirmDelete = async () => {
        if (!postToDelete) return;
        try {
            setDeleting(true);

            if (postToDelete.storage_path) {
                await supabase.storage
                    .from('lost-found-images')
                    .remove([postToDelete.storage_path]);
            }

            const { error } = await supabase
                .from('lost_found_posts')
                .delete()
                .eq('id', postToDelete.id);

            if (error) throw error;

            await logActivity(
                'lost_found_deleted',
                `Deleted ${postToDelete.type === 'lost' ? 'Lost' : 'Found'} Listing: "${postToDelete.title}"`,
                { post_id: postToDelete.id, type: postToDelete.type, title: postToDelete.title }
            );

            setPosts((prev) => prev.filter((p) => p.id !== postToDelete.id));
            setPostToDelete(null);
        } catch (err: unknown) {
            console.error('Error deleting post:', err);
            alert((err as Error).message || 'Could not delete post');
        } finally {
            setDeleting(false);
        }
    };

    // ── COUNTS & FILTERING ──
    const nowIso = new Date().toISOString();

    const counts = useMemo(() => {
        let active = 0;
        let resolved = 0;
        let expired = 0;

        posts.forEach((p) => {
            if (p.status === 'resolved') {
                resolved++;
            } else if (p.expires_at <= nowIso) {
                expired++;
            } else {
                active++;
            }
        });

        return { total: posts.length, active, resolved, expired };
    }, [posts, nowIso]);

    const filteredPosts = useMemo(() => {
        return posts.filter((p) => {
            const isResolved = p.status === 'resolved';
            const isExpired = !isResolved && p.expires_at <= nowIso;
            const isActive = !isResolved && !isExpired;

            if (filter === 'active') return isActive;
            if (filter === 'resolved') return isResolved;
            if (filter === 'expired') return isExpired;
            return true;
        });
    }, [posts, filter, nowIso]);

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading your vault...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 pb-20 relative overflow-x-hidden">
            {/* Ambient Background Glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[480px] h-[300px] bg-gradient-to-b from-[#2DD4BF]/10 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

            <div className="relative z-10 max-w-md mx-auto space-y-4">
                {/* Header Row */}
                <div className="flex items-center justify-between pt-1">
                    <button
                        onClick={() => router.push('/lost-found')}
                        className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white">My Post Vault</h1>
                        <p className="text-[10px] text-[#2DD4BF] font-mono font-medium">MANAGE YOUR LISTINGS</p>
                    </div>
                    {/* Create Button */}
                    <button
                        onClick={() => router.push('/lost-found/create')}
                        className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-500/40 text-teal-300 text-xs font-bold transition-all hover:bg-teal-500/10 active:scale-95 cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Create</span>
                    </button>
                </div>

                {/* ── 2x2 STATUS DASHBOARD GRID ── */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                    {/* 1. All */}
                    <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex items-center justify-between ${filter === 'all'
                            ? 'bg-white/15 border-white/40 shadow-sm text-white'
                            : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="text-xs font-bold">All Listings</span>
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-white text-[11px] font-mono font-bold">
                            {counts.total}
                        </span>
                    </button>

                    {/* 2. Live on Marketplace */}
                    <button
                        type="button"
                        onClick={() => setFilter('active')}
                        className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex items-center justify-between ${filter === 'active'
                            ? 'bg-teal-500/20 border-teal-400 shadow-[0_0_12px_rgba(45,212,191,0.2)] text-teal-300'
                            : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <div className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shadow-[0_0_6px_#2dd4bf]" />
                            <span className="text-xs font-bold">Live on Feed</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[11px] font-mono font-bold">
                            {counts.active}
                        </span>
                    </button>

                    {/* 3. Resolved */}
                    <button
                        type="button"
                        onClick={() => setFilter('resolved')}
                        className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex items-center justify-between ${filter === 'resolved'
                            ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.2)] text-emerald-300'
                            : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <div className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                            <span className="text-xs font-bold">Resolved</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-mono font-bold">
                            {counts.resolved}
                        </span>
                    </button>

                    {/* 4. Past 30 Days (Rose/Pink theme) */}
                    <button
                        type="button"
                        onClick={() => setFilter('expired')}
                        className={`p-3 rounded-2xl border text-left transition active:scale-[0.98] cursor-pointer flex items-center justify-between ${filter === 'expired'
                            ? 'bg-rose-500/20 border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.25)] text-rose-300'
                            : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="text-xs font-bold">Past 30 Days</span>
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[11px] font-mono font-bold">
                            {counts.expired}
                        </span>
                    </button>
                </div>

                {/* Empty State */}
                {filteredPosts.length === 0 ? (
                    <div className="rounded-3xl p-8 border border-white/10 text-center space-y-3.5 my-6 bg-white/[0.02]">
                        <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center mx-auto text-[#2DD4BF]">
                            <Tag className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">
                                {filter === 'all'
                                    ? 'You haven’t posted anything yet'
                                    : `No ${filter} listings in your vault`}
                            </h3>
                            <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                Items posted here appear on the public campus feed for 30 days.
                            </p>
                        </div>
                    </div>
                ) : (
                    /* My Posts List */
                    <div className="space-y-3">
                        {filteredPosts.map((post) => {
                            const isLost = post.type === 'lost';
                            const isResolved = post.status === 'resolved';
                            const isExpired = !isResolved && post.expires_at <= nowIso;

                            const createdDate = new Date(post.created_at).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                            });

                            return (
                                <div
                                    key={post.id}
                                    className={`rounded-2xl p-4 border transition space-y-3 relative overflow-hidden ${isResolved
                                        ? 'border-emerald-500/30 bg-emerald-950/10'
                                        : isExpired
                                            ? 'border-white/[0.08] opacity-80 bg-white/[0.015]'
                                            : 'border-white/15 bg-white/[0.04]'
                                        }`}
                                >
                                    {/* Left Accent Bar: Faded slate for expired, emerald for resolved, rose/green for live */}
                                    <div
                                        className={`absolute top-0 left-0 bottom-0 w-1 ${isResolved
                                            ? 'bg-emerald-400'
                                            : isExpired
                                                ? 'bg-slate-600/60'
                                                : isLost
                                                    ? 'bg-rose-500'
                                                    : 'bg-emerald-500'
                                            }`}
                                    />

                                    {/* Top Row: Type, #Tag, Date & Status */}
                                    <div className="flex items-center justify-between pl-1">
                                        <div className="flex items-center gap-1.5">
                                            <span
                                                className={`h-5 px-2 rounded-full text-[10px] font-extrabold uppercase tracking-wide border flex items-center ${isExpired
                                                    ? 'bg-white/[0.04] border-white/10 text-slate-400'
                                                    : isLost
                                                        ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                                                        : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                                                    }`}
                                            >
                                                {isLost ? '🔴 LOST' : '🟢 FOUND'}
                                            </span>

                                            {post.laundry_number_tagged && (
                                                <span className={`h-5 px-2 rounded-full text-[11px] font-mono font-black border flex items-center ${isExpired
                                                    ? 'bg-white/[0.04] border-white/10 text-slate-400'
                                                    : 'bg-teal-500/15 border-[#2DD4BF]/50 text-[#2DD4BF]'
                                                    }`}>
                                                    #{post.laundry_number_tagged}
                                                </span>
                                            )}
                                        </div>

                                        {/* Right: Date + Status Badge */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-[11px] font-mono text-[#94A3B8]">
                                                {createdDate}
                                            </span>

                                            {isResolved ? (
                                                <span className="h-5 px-2 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                                                    <CheckCircle2 className="w-3 h-3" /> Resolved
                                                </span>
                                            ) : isExpired ? (
                                                <span className="h-5 px-2 rounded-full bg-white/[0.05] border border-white/10 text-slate-400 text-[10px] font-medium flex items-center gap-1">
                                                    <Clock className="w-3 h-3" /> Past 30d
                                                </span>
                                            ) : (
                                                <span className="h-5 px-2 rounded-full bg-teal-500/15 border border-[#2DD4BF]/30 text-[#2DD4BF] text-[10px] font-semibold flex items-center">
                                                    ● Live on Feed
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Middle: Details & Photo thumbnail */}
                                    <div className="flex items-center justify-between gap-3 pl-1">
                                        <div className="space-y-1 flex-1">
                                            <h3 className={`text-sm font-bold leading-snug ${isExpired ? 'text-slate-300' : 'text-white'}`}>
                                                {post.title}
                                            </h3>
                                            {post.brand && (
                                                <div className={`inline-flex items-center gap-1 text-xs font-mono ${isExpired ? 'text-slate-400' : 'text-[#2DD4BF]'}`}>
                                                    <Tag className="w-3 h-3" />
                                                    <span>{post.brand}</span>
                                                </div>
                                            )}
                                        </div>

                                        {post.image_url && (
                                            <div className={`w-14 h-14 rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0 ${isExpired ? 'opacity-70' : ''}`}>
                                                <img
                                                    src={post.image_url}
                                                    alt={post.title}
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    {/* Action Buttons Row */}
                                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 pl-1">
                                        {/* ── GLASSMORHPIC BUTTONS ── */}
                                        {isExpired ? (
                                            /* ⏳ EXPIRED POST: Cyber Yellow Neon Glass */
                                            <button
                                                onClick={() => setConfirmAction({ post, type: 'relist' })}
                                                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer border border-yellow-400/80 text-yellow-300 hover:border-yellow-300 hover:text-yellow-200"
                                                style={{
                                                    background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.16) 0%, rgba(202, 138, 4, 0.05) 100%)',
                                                    backdropFilter: 'blur(16px)',
                                                    WebkitBackdropFilter: 'blur(16px)',
                                                    boxShadow: '0 0 16px rgba(234, 179, 8, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
                                                }}
                                            >
                                                <RefreshCw className="w-3.5 h-3.5 stroke-[2.2] text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                                                <span className="drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]">
                                                    Relist to Marketplace (+30d)
                                                </span>
                                            </button>
                                        ) : isResolved ? (
                                            /* RESOLVED POST: Frosted Cyan Glass */
                                            <button
                                                onClick={() => setConfirmAction({ post, type: 'relist' })}
                                                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer border border-cyan-400/60 text-cyan-300 hover:border-cyan-300 hover:text-white"
                                                style={{
                                                    background: 'linear-gradient(135deg, rgba(6,182,212,0.16) 0%, rgba(14,165,233,0.06) 100%)',
                                                    backdropFilter: 'blur(16px)',
                                                    WebkitBackdropFilter: 'blur(16px)',
                                                    boxShadow: '0 0 14px rgba(6,182,212,0.16), inset 0 1px 0 rgba(255,255,255,0.14)',
                                                }}
                                            >
                                                <RotateCcw className="w-3.5 h-3.5 stroke-[2.2] text-cyan-400" />
                                                <span>Reopen to Marketplace</span>
                                            </button>
                                        ) : (
                                            /* ● LIVE ACTIVE POST: Frosted Emerald Glass */
                                            <button
                                                onClick={() => setConfirmAction({ post, type: 'resolve' })}
                                                className="flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer border border-emerald-400/60 text-emerald-300 hover:border-emerald-300 hover:text-white"
                                                style={{
                                                    background: 'linear-gradient(135deg, rgba(16,185,129,0.16) 0%, rgba(5,150,105,0.06) 100%)',
                                                    backdropFilter: 'blur(16px)',
                                                    WebkitBackdropFilter: 'blur(16px)',
                                                    boxShadow: '0 0 14px rgba(16,185,129,0.16), inset 0 1px 0 rgba(255,255,255,0.14)',
                                                }}
                                            >
                                                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.2] text-emerald-400" />
                                                <span>{isLost ? 'I Found My Item!' : 'Returned to Owner'}</span>
                                            </button>
                                        )}

                                        {/* Edit Button */}
                                        <button
                                            onClick={() => openEditModal(post)}
                                            className="p-2.5 rounded-xl bg-white/[0.05] border border-white/15 text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                                            title="Edit listing"
                                        >
                                            <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                                        </button>

                                        {/* Delete Button */}
                                        <button
                                            onClick={() => setPostToDelete(post)}
                                            className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 active:scale-95 transition cursor-pointer"
                                            title="Delete permanently"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ====== CONFIRMATION MODAL (Royal Purple for Relist, Emerald for Resolve) ====== */}
            {confirmAction && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-4 shadow-2xl bg-[#0d1217] animate-in zoom-in-95 duration-200 text-center">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${confirmAction.type === 'resolve'
                            ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                            : 'bg-purple-500/20 border border-purple-500/40 text-purple-400 shadow-[0_0_18px_rgba(168,85,247,0.35)]'
                            }`}>
                            {confirmAction.type === 'resolve' ? (
                                <CheckCircle2 className="w-6 h-6" />
                            ) : (
                                <RefreshCw className="w-6 h-6" />
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <h3 className="text-base font-extrabold text-white">
                                {confirmAction.type === 'resolve'
                                    ? 'Mark Item as Resolved?'
                                    : 'Relist to Marketplace?'}
                            </h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                {confirmAction.type === 'resolve' ? (
                                    <>
                                        This will mark &quot;<strong className="text-white">{confirmAction.post.title}</strong>&quot; as resolved and <strong className="text-emerald-300">pull it off the public feed</strong> so students stop texting you.
                                    </>
                                ) : (
                                    <>
                                        This will publish &quot;<strong className="text-white">{confirmAction.post.title}</strong>&quot; back onto the <strong className="text-purple-300">public campus feed for 30 fresh days</strong>.
                                    </>
                                )}
                            </p>
                        </div>
                        <div className="space-y-2 pt-2">
                            <button
                                onClick={handleExecuteAction}
                                disabled={actionSubmitting}
                                className={`w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition cursor-pointer border ${confirmAction.type === 'resolve'
                                    ? 'border-emerald-400/60 text-emerald-200 hover:border-emerald-300'
                                    : 'border-purple-400/60 text-purple-200 hover:border-purple-300'
                                    }`}
                                style={{
                                    background: confirmAction.type === 'resolve'
                                        ? 'linear-gradient(135deg, rgba(16,185,129,0.22) 0%, rgba(5,150,105,0.10) 100%)'
                                        : 'linear-gradient(135deg, rgba(168,85,247,0.24) 0%, rgba(147,51,234,0.10) 100%)',
                                    backdropFilter: 'blur(16px)',
                                    WebkitBackdropFilter: 'blur(16px)',
                                    boxShadow: confirmAction.type === 'resolve'
                                        ? '0 0 18px rgba(16,185,129,0.2), inset 0 1px 0 rgba(255,255,255,0.18)'
                                        : '0 0 18px rgba(168,85,247,0.2), inset 0 1px 0 rgba(255,255,255,0.18)',
                                }}
                            >
                                {actionSubmitting ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                                ) : confirmAction.type === 'resolve' ? (
                                    <span>Yes, Mark as Resolved</span>
                                ) : (
                                    <span>Yes, Relist for 30 Days</span>
                                )}
                            </button>
                            <button
                                onClick={() => setConfirmAction(null)}
                                disabled={actionSubmitting}
                                className="w-full py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white/70 font-medium text-xs hover:bg-white/[0.08] hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ====== EDIT MODAL ====== */}
            {postToEdit && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-4 shadow-2xl bg-[#0d1217] animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                                <Edit3 className="w-4 h-4 text-[#2DD4BF]" />
                                <span>Edit Listing</span>
                            </h3>
                            <button
                                onClick={() => setPostToEdit(null)}
                                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveEdit} className="space-y-3.5">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-white/90">Item Title *</label>
                                <input
                                    type="text"
                                    value={editTitle}
                                    onChange={(e) => setEditTitle(e.target.value)}
                                    required
                                    maxLength={80}
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs focus:outline-none focus:border-[#2DD4BF]"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-white/90">Brand / Make</label>
                                <input
                                    type="text"
                                    value={editBrand}
                                    onChange={(e) => setEditBrand(e.target.value)}
                                    placeholder="e.g. Nike, Zara, Casio"
                                    maxLength={50}
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs focus:outline-none focus:border-[#2DD4BF]"
                                />
                            </div>

                            {/* 🔒 Strict 4-Digit Laundry Tag Edit */}
                            <div className="space-y-1">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-semibold text-white/90">Laundry Tag Number</label>
                                    <span className="text-[10px] font-mono text-[#94A3B8]">4 digits (optional)</span>
                                </div>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#2DD4BF] font-mono text-xs">#</span>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={4}
                                        value={editLaundryNo}
                                        onChange={(e) => setEditLaundryNo(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                        placeholder="e.g. 0421"
                                        className="w-full pl-7 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs font-mono focus:outline-none focus:border-[#2DD4BF]"
                                    />
                                </div>
                            </div>

                            <div className="pt-2 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPostToEdit(null)}
                                    className="flex-1 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-semibold text-white/70 hover:text-white cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={updating}
                                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-98 cursor-pointer"
                                >
                                    {updating ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <span>
                                            {postToEdit.status === 'resolved' || new Date(postToEdit.expires_at) <= new Date()
                                                ? 'Save & Relist (+30d)'
                                                : 'Save Changes'}
                                        </span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ====== DELETE CONFIRMATION MODAL ====== */}
            {postToDelete && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl p-5 border border-rose-500/40 space-y-4 shadow-[0_10px_35px_rgba(225,29,72,0.25)] text-center animate-in zoom-in-95 duration-200 bg-[#0d1217]">
                        <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center mx-auto text-rose-400">
                            <Trash2 className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-base font-extrabold text-white">Delete Listing?</h3>
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                                This will permanently remove &quot;<strong className="text-white">{postToDelete.title}</strong>&quot; and delete any attached photo from storage.
                            </p>
                        </div>
                        <div className="space-y-2 pt-2">
                            <button
                                onClick={confirmDelete}
                                disabled={deleting}
                                className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-600 to-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 active:scale-98 transition shadow-lg cursor-pointer"
                            >
                                {deleting ? (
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
                                onClick={() => setPostToDelete(null)}
                                disabled={deleting}
                                className="w-full py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white font-medium text-xs hover:bg-white/10 transition cursor-pointer"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}