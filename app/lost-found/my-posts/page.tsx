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

export default function MyLostFoundPostsPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [studentName, setStudentName] = useState<string>('Student');
    const [posts, setPosts] = useState<MyPost[]>([]);

    // Delete modal states
    const [postToDelete, setPostToDelete] = useState<MyPost | null>(null);
    const [deleting, setDeleting] = useState(false);

    // Edit modal states
    const [postToEdit, setPostToEdit] = useState<MyPost | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editBrand, setEditBrand] = useState('');
    const [editLaundryNo, setEditLaundryNo] = useState('');
    const [updating, setUpdating] = useState(false);

    // Toggle status state
    const [togglingId, setTogglingId] = useState<string | null>(null);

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

    // 1. Toggle status: Active <-> Resolved
    const handleToggleStatus = async (post: MyPost) => {
        const newStatus = post.status === 'active' ? 'resolved' : 'active';
        setTogglingId(post.id);
        try {
            const { error } = await supabase
                .from('lost_found_posts')
                .update({
                    status: newStatus,
                    resolved_at: newStatus === 'resolved' ? new Date().toISOString() : null,
                })
                .eq('id', post.id);

            if (error) throw error;

            setPosts((prev) =>
                prev.map((p) => (p.id === post.id ? { ...p, status: newStatus } : p))
            );

            // Audit log
            const itemLabel = post.type === 'lost' ? 'Lost' : 'Found';
            await logActivity(
                newStatus === 'resolved' ? 'lost_found_resolved' : 'lost_found_reopened',
                newStatus === 'resolved'
                    ? `Resolved ${itemLabel} Item: "${post.title}"`
                    : `Reopened ${itemLabel} Listing: "${post.title}"`,
                {
                    post_id: post.id,
                    type: post.type,
                    title: post.title,
                    status: newStatus,
                }
            );
        } catch (err: unknown) {
            console.error('Error updating status:', err);
            alert((err as Error).message || 'Could not update status');
        } finally {
            setTogglingId(null);
        }
    };

    // 2. Open edit modal
    const openEditModal = (post: MyPost) => {
        setPostToEdit(post);
        setEditTitle(post.title);
        setEditBrand(post.brand || '');
        setEditLaundryNo(post.laundry_number_tagged || '');
    };

    // 3. Save edited post
    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!postToEdit) return;
        if (!editTitle.trim()) {
            alert('Item title is required');
            return;
        }

        try {
            setUpdating(true);
            const { error } = await supabase
                .from('lost_found_posts')
                .update({
                    title: editTitle.trim(),
                    brand: editBrand.trim() || null,
                    laundry_number_tagged: editLaundryNo.trim() || null,
                })
                .eq('id', postToEdit.id);

            if (error) throw error;

            setPosts((prev) =>
                prev.map((p) =>
                    p.id === postToEdit.id
                        ? {
                            ...p,
                            title: editTitle.trim(),
                            brand: editBrand.trim() || null,
                            laundry_number_tagged: editLaundryNo.trim() || null,
                        }
                        : p
                )
            );

            // Audit log
            await logActivity(
                'lost_found_updated',
                `Updated ${postToEdit.type === 'lost' ? 'Lost' : 'Found'} Listing: "${editTitle.trim()}"`,
                {
                    post_id: postToEdit.id,
                    type: postToEdit.type,
                    title: editTitle.trim(),
                    brand: editBrand.trim() || null,
                    laundry_number: editLaundryNo.trim() || null,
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

    // 4. Confirm permanent deletion
    const confirmDelete = async () => {
        if (!postToDelete) return;
        try {
            setDeleting(true);

            // Delete image from storage if present
            if (postToDelete.storage_path) {
                await supabase.storage
                    .from('lost-found-images')
                    .remove([postToDelete.storage_path]);
            }

            // Delete row from database
            const { error } = await supabase
                .from('lost_found_posts')
                .delete()
                .eq('id', postToDelete.id);

            if (error) throw error;

            // Audit log
            await logActivity(
                'lost_found_deleted',
                `Deleted ${postToDelete.type === 'lost' ? 'Lost' : 'Found'} Listing: "${postToDelete.title}"`,
                {
                    post_id: postToDelete.id,
                    type: postToDelete.type,
                    title: postToDelete.title,
                }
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

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading your listings...</p>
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
                        className="w-9 h-9 rounded-xl glass-panel border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white">My Listings</h1>
                        <p className="text-[10px] text-[#2DD4BF] font-mono font-medium">MANAGE YOUR POSTS</p>
                    </div>
                    {/* Create Button — Glowing Blue Glass */}
                    <button
                        onClick={() => router.push('/lost-found/create')}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-blue-400/50 text-blue-300 text-xs font-bold transition-all duration-200 hover:text-white hover:border-blue-300/80 active:scale-[0.97] cursor-pointer"
                        style={{
                            background: 'linear-gradient(135deg, rgba(59,130,246,0.24) 0%, rgba(37,99,235,0.10) 100%)',
                            backdropFilter: 'blur(16px)',
                            WebkitBackdropFilter: 'blur(16px)',
                            boxShadow: '0 0 12px rgba(59,130,246,0.18), inset 0 1px 0 rgba(147,197,253,0.18)',
                        }}
                        title="Create a new listing"
                    >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Create</span>
                    </button>
                </div>

                {/* Listing Count / Tip */}
                <div className="flex items-center justify-between px-1 text-xs text-[#94A3B8]">
                    <span>Total Listings: <strong className="text-white">{posts.length}</strong></span>
                    <span className="text-[11px]">Mark resolved once returned</span>
                </div>

                {/* Empty State */}
                {posts.length === 0 ? (
                    <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-3.5 my-6">
                        <div className="w-12 h-12 rounded-2xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center mx-auto text-[#2DD4BF]">
                            <Tag className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">You haven&apos;t posted anything yet</h3>
                            <p className="text-xs text-[#94A3B8] max-w-xs mx-auto">
                                If you misplaced or found any laundry item, create a listing to let others know.
                            </p>
                        </div>
                        <button
                            onClick={() => router.push('/lost-found/create')}
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md active:scale-95 transition cursor-pointer"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Create Your First Post</span>
                        </button>
                    </div>
                ) : (
                    /* My Posts List */
                    <div className="space-y-3">
                        {posts.map((post) => {
                            const isLost = post.type === 'lost';
                            const isResolved = post.status === 'resolved';
                            const createdDate = new Date(post.created_at).toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                            });

                            return (
                                <div
                                    key={post.id}
                                    className={`glass-panel rounded-2xl p-4 border transition space-y-3 relative overflow-hidden ${isResolved
                                        ? 'border-white/10 opacity-70 bg-white/[0.02]'
                                        : 'border-white/15 bg-white/[0.04]'
                                        }`}
                                >
                                    {/* Left Accent Bar */}
                                    <div
                                        className={`absolute top-0 left-0 bottom-0 w-1 ${isResolved
                                            ? 'bg-emerald-400'
                                            : isLost
                                                ? 'bg-rose-500'
                                                : 'bg-emerald-500'
                                            }`}
                                    />

                                    {/* Top Row: Type, #Tag, Date & Status */}
                                    <div className="flex items-center justify-between pl-1">
                                        <div className="flex items-center gap-1.5">
                                            <span
                                                className={`h-5 px-2 rounded-full text-[11px] font-extrabold uppercase tracking-wide border flex items-center ${isLost
                                                    ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                                                    : 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                                                    }`}
                                            >
                                                {isLost ? '🔴 LOST' : '🟢 FOUND'}
                                            </span>

                                            {post.laundry_number_tagged && (
                                                <span className="h-5 px-2 rounded-full text-[13px] font-mono font-black bg-teal-500/15 border border-[#2DD4BF]/50 text-[#2DD4BF] flex items-center">
                                                    #{post.laundry_number_tagged}
                                                </span>
                                            )}
                                        </div>

                                        {/* Right: Date + Live/Resolved badge */}
                                        <div className="flex items-center gap-2">
                                            <span className="text-[12px] font-mono text-[#94A3B8]">
                                                {createdDate}
                                            </span>

                                            {isResolved ? (
                                                <span className="h-5 px-2 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                                                    <CheckCircle2 className="w-3 h-3" /> Resolved
                                                </span>
                                            ) : (
                                                <span className="h-5 px-2 rounded-full bg-teal-500/15 border border-[#2DD4BF]/30 text-[#2DD4BF] text-[10px] font-semibold flex items-center">
                                                    ● Live
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Middle: Details & Photo thumbnail */}
                                    <div className="flex items-center justify-between gap-3 pl-1">
                                        <div className="space-y-1 flex-1">
                                            <h3 className="text-[15px] font-bold text-white leading-snug">
                                                {post.title}
                                            </h3>
                                            {post.brand && (
                                                <div className="inline-flex items-center gap-1 text-[14px] text-[#2DD4BF] font-mono">
                                                    <Tag className="w-3 h-3" />
                                                    <span>{post.brand}</span>
                                                </div>
                                            )}
                                        </div>

                                        {post.image_url && (
                                            <div className="w-14 h-14 rounded-xl overflow-hidden bg-black/50 border border-white/10 shrink-0">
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
                                        {/* Context-aware Button */}
                                        <button
                                            onClick={() => handleToggleStatus(post)}
                                            disabled={togglingId === post.id}
                                            className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer ${isResolved
                                                ? 'bg-white/[0.06] border border-white/15 text-white/80 hover:text-white'
                                                : 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                                                }`}
                                        >
                                            {togglingId === post.id ? (
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : isResolved ? (
                                                <>
                                                    <RotateCcw className="w-3 h-3 text-[#2DD4BF]" />
                                                    <span>Reopen Listing</span>
                                                </>
                                            ) : isLost ? (
                                                <>
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                                    <span>I Found My Item!</span>
                                                </>
                                            ) : (
                                                <>
                                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                                    <span>Returned to Owner</span>
                                                </>
                                            )}
                                        </button>

                                        {/* Edit Button */}
                                        <button
                                            onClick={() => openEditModal(post)}
                                            className="p-2 rounded-xl bg-white/[0.04] border border-white/10 text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                                            title="Edit listing"
                                        >
                                            <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                                        </button>

                                        {/* Delete Button */}
                                        <button
                                            onClick={() => setPostToDelete(post)}
                                            className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 active:scale-95 transition cursor-pointer"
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

            {/* ====== EDIT MODAL ====== */}
            {postToEdit && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between pb-2 border-b border-white/10">
                            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                                <Edit3 className="w-4 h-4 text-[#2DD4BF]" />
                                <span>Edit Listing</span>
                            </h3>
                            <button
                                onClick={() => setPostToEdit(null)}
                                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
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

                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-white/90">Laundry Number</label>
                                <input
                                    type="text"
                                    value={editLaundryNo}
                                    onChange={(e) => setEditLaundryNo(e.target.value)}
                                    placeholder="e.g. 42"
                                    maxLength={20}
                                    className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-white text-xs font-mono focus:outline-none focus:border-[#2DD4BF]"
                                />
                            </div>

                            <div className="pt-2 flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPostToEdit(null)}
                                    className="flex-1 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-semibold text-white/70 hover:text-white"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={updating}
                                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-98"
                                >
                                    {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>Save Changes</span>}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ====== DELETE CONFIRMATION MODAL ====== */}
            {postToDelete && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-rose-500/40 space-y-4 shadow-[0_10px_35px_rgba(225,29,72,0.25)] text-center animate-in zoom-in-95 duration-200">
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