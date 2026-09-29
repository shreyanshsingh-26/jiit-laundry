'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowLeft,
  BellRing,
  Trash2,
  Edit3,
  ThumbsUp,
  Clock,
  Loader2,
  AlertCircle,
  PlusCircle,
  X,
  Check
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

export default function MyAnnouncementsPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<Announcement[]>([]);
  const [editingPost, setEditingPost] = useState<Announcement | null>(null);
  const [editMessage, setEditMessage] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    async function loadMyPosts() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          router.replace('/login');
          return;
        }

        const { data, error } = await supabase
          .from('announcements')
          .select('*')
          .eq('created_by', user.id)
          .order('created_at', { ascending: false });

        if (error) throw error;
        if (data) setPosts(data);
      } catch (err) {
        console.error('Error loading my announcements:', err);
      } finally {
        setLoading(false);
      }
    }

    loadMyPosts();
  }, [router, supabase]);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this notice?')) return;
    try {
      await supabase.from('announcements').delete().eq('id', id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error('Failed to delete post:', err);
      alert('Could not delete notice.');
    }
  };

  const handleStartEdit = (post: Announcement) => {
    setEditingPost(post);
    setEditMessage(post.message || '');
  };

  const handleSaveEdit = async () => {
    if (!editingPost) return;
    try {
      setSavingEdit(true);
      const { error } = await supabase
        .from('announcements')
        .update({ message: editMessage.trim() || null })
        .eq('id', editingPost.id);

      if (error) throw error;

      setPosts((prev) =>
        prev.map((p) => (p.id === editingPost.id ? { ...p, message: editMessage.trim() || null } : p))
      );
      setEditingPost(null);
    } catch (err) {
      console.error('Error editing notice:', err);
      alert('Failed to save changes.');
    } finally {
      setSavingEdit(false);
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

  return (
    <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 flex flex-col justify-between max-w-md mx-auto relative overflow-x-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] h-[300px] bg-gradient-to-b from-[#2DD4BF]/10 via-transparent to-transparent rounded-full blur-[90px] pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between pt-1 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push('/record')}
            className="w-8 h-8 rounded-xl glass-panel border border-white/10 flex items-center justify-center text-white/70 hover:text-white active:scale-95 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-sm font-bold text-white flex items-center gap-1.5">
              <BellRing className="w-4 h-4 text-[#2DD4BF]" />
              My Notices
            </h1>
            <p className="text-[10px] text-[#2DD4BF] font-mono">POSTED BY YOU</p>
          </div>
        </div>

        <button
          onClick={() => router.push('/record/create-announcement')}
          className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm active:scale-95 transition"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </header>

      {/* List */}
      <main className="relative z-10 flex-1 space-y-3">
        {posts.length === 0 ? (
          <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-3 my-8">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center mx-auto text-white/40">
              <BellRing className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white">No notices posted yet</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed max-w-xs mx-auto">
                When you share live counter delays or laundry alerts on your cycle days, your post history will appear here.
              </p>
            </div>
            <button
              onClick={() => router.push('/record/create-announcement')}
              className="px-4 py-2.5 rounded-xl bg-teal-500/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-bold active:scale-95 transition"
            >
              Post First Notice
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => {
              const isExpired = new Date(post.expires_at) < new Date();
              const formattedDate = new Date(post.created_at).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
              });
              const formattedTime = new Date(post.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={post.id}
                  className="glass-panel rounded-3xl p-4 border border-white/15 space-y-3 shadow-md relative overflow-hidden"
                >
                  <div
                    className={`absolute top-0 left-0 bottom-0 w-1 ${
                      post.is_urgent ? 'bg-red-500' : 'bg-teal-500'
                    }`}
                  />

                  {/* Header */}
                  <div className="flex items-center justify-between pl-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                          post.is_urgent ? 'bg-red-500/20 text-red-300' : 'bg-teal-500/20 text-[#2DD4BF]'
                        }`}
                      >
                        {post.is_urgent ? '🔴 URGENT' : 'NOTICE'}
                      </span>
                      <span
                        className={`text-[9px] font-mono px-2 py-0.5 rounded-full ${
                          isExpired
                            ? 'bg-white/10 text-white/40'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {isExpired ? 'Expired' : 'Live on Board'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEdit(post)}
                        className="w-7 h-7 rounded-lg glass-panel flex items-center justify-center text-white/60 hover:text-white"
                        title="Edit details"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(post.id)}
                        className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 hover:text-red-300"
                        title="Delete notice"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="pl-1 space-y-1">
                    <h4 className="text-xs font-bold text-white leading-tight">{post.title}</h4>
                    {post.message && <p className="text-xs text-[#94A3B8] leading-relaxed">{post.message}</p>}
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-between pl-1 pt-2 border-t border-white/5 text-[10px] text-[#94A3B8] font-mono">
                    <span className="flex items-center gap-1 text-[#2DD4BF] font-semibold">
                      <ThumbsUp className="w-3 h-3" />
                      {post.upvotes_count} verified
                    </span>
                    <span>
                      {formattedDate} · {formattedTime}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Edit Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-sm rounded-3xl p-5 border border-white/20 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-sm font-bold text-white">Edit Notice Details</h3>
              <button onClick={() => setEditingPost(null)} className="text-white/50 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <p className="text-xs font-bold text-white mb-2">{editingPost.title}</p>
              <textarea
                value={editMessage}
                onChange={(e) => setEditMessage(e.target.value)}
                placeholder="Update details..."
                rows={3}
                maxLength={150}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white text-xs focus:outline-none focus:border-[#2DD4BF]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                onClick={() => setEditingPost(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-white text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={savingEdit}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md"
              >
                {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="relative z-10 pt-4 text-center text-[11px] text-[#94A3B8]/60">
        Active notices expire daily at midnight
      </footer>
    </div>
  );
}