'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Shield, Loader2 } from 'lucide-react';
import { useState } from 'react';

export default function AdminDashboard() {
    const router = useRouter();
    const supabase = createClient();
    const [checking, setChecking] = useState(true);
    const [adminName, setAdminName] = useState('Admin');

    useEffect(() => {
        async function checkAuth() {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { router.replace('/login'); return; }
            const { data: profile } = await supabase
                .from('profiles').select('full_name, role').eq('id', user.id).maybeSingle();
            if (!profile || profile.role !== 'admin') { router.replace('/record'); return; }
            setAdminName(profile.full_name);
            setChecking(false);
        }
        checkAuth();
    }, [router, supabase]);

    if (checking) {
        return (
            <div className="min-h-screen bg-[#070B0E] flex items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Verifying admin access...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-white flex flex-col items-center justify-center gap-4 p-6">
            <div className="w-14 h-14 rounded-2xl bg-violet-500/20 border border-violet-500/30 flex items-center justify-center shadow-[0_0_20px_rgba(139,92,246,0.2)]">
                <Shield className="w-7 h-7 text-violet-400" />
            </div>
            <div className="text-center space-y-1">
                <h1 className="text-xl font-extrabold">Admin Dashboard</h1>
                <p className="text-xs text-[#94A3B8]">Logged in as <span className="text-violet-400 font-bold">{adminName}</span></p>
            </div>
            <p className="text-xs text-[#94A3B8] border border-white/10 px-4 py-2 rounded-xl bg-white/[0.03]">
                Full admin panel coming soon
            </p>
            <button
                onClick={async () => { await supabase.auth.signOut(); router.replace('/login'); }}
                className="mt-2 px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
            >
                Sign Out
            </button>
        </div>
    );
}