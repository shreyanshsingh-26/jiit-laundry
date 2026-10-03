/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    Bell,
    User,
    FileText,
    Search,
    MessageSquare,
    AlertTriangle,
    MessageCircle,
    Loader2,
    Users,
    Hash,
    ArrowDownAZ,
    CalendarDays,
    X,
} from 'lucide-react';

type LaundryCycle = 'mon_thu' | 'tue_fri' | 'wed_sat';
type SortMode = 'name' | 'number' | 'cycle';

interface DirectoryMember {
    id: string;
    full_name: string;
    whatsapp_number: string;
    laundry_number: string;
    cycle: LaundryCycle;
}

const cycleConfig: Record<
    LaundryCycle,
    { label: string; days: string; glow: string; color: string; dot: string; border: string }
> = {
    mon_thu: {
        label: 'Mon / Thu',
        days: 'Monday & Thursday',
        glow: 'via-[#2DD4BF]',
        color: 'text-[#2DD4BF]',
        dot: 'bg-teal-400 shadow-[0_0_8px_#2dd4bf]',
        border: 'border-teal-500/30',
    },
    tue_fri: {
        label: 'Tue / Fri',
        days: 'Tuesday & Friday',
        glow: 'via-fuchsia-400',
        color: 'text-fuchsia-300',
        dot: 'bg-fuchsia-400 shadow-[0_0_8px_#e879f9]',
        border: 'border-fuchsia-500/30',
    },
    wed_sat: {
        label: 'Wed / Sat',
        days: 'Wednesday & Saturday',
        glow: 'via-cyan-400',
        color: 'text-cyan-300',
        dot: 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]',
        border: 'border-cyan-500/30',
    },
};

// Clean WhatsApp number & build URL
function formatWhatsAppUrl(number: string, studentName: string): string {
    let clean = number.replace(/[^0-9]/g, '');
    if (clean.length === 10) clean = `91${clean}`;
    const text = encodeURIComponent(
        `Hi ${studentName.split(' ')[0]}! Found your contact in the JIIT Laundry directory.`
    );
    return `https://wa.me/${clean}?text=${text}`;
}

export default function CommunityDirectoryPage() {
    const router = useRouter();
    const supabase = createClient();

    const [loading, setLoading] = useState(true);
    const [members, setMembers] = useState<DirectoryMember[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCycle, setSelectedCycle] = useState<'all' | LaundryCycle>('all');
    const [sortMode, setSortMode] = useState<SortMode>('name');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

    useEffect(() => {
        async function fetchDirectory() {
            try {
                // 1. Fetch profiles safely
                const { data: profs, error: profErr } = await supabase
                    .from('profiles')
                    .select('*');

                if (profErr) throw profErr;

                // 2. Fetch active assignments safely
                const { data: assigns, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('status', 'active');

                if (assignErr) throw assignErr;

                // Map by user_id
                const assignMap = new Map();
                assigns?.forEach((a: any) => {
                    assignMap.set(a.user_id, a);
                });

                // Combine data
                const combined: DirectoryMember[] = (profs || [])
                    .map((p: any) => {
                        const assign = assignMap.get(p.id);
                        if (!assign) return null;
                        const rawCycle = assign.cycle_days || assign.cycle || 'mon_thu';
                        const cycle = cycleConfig[rawCycle as LaundryCycle] ? (rawCycle as LaundryCycle) : 'mon_thu';

                        return {
                            id: p.id,
                            full_name: p.full_name || 'Hostel Student',
                            whatsapp_number: p.whatsapp_number || '',
                            laundry_number: assign.laundry_number || '---',
                            cycle: cycle,
                        };
                    })
                    .filter(Boolean) as DirectoryMember[];

                setMembers(combined);
            } catch (err: any) {
                console.error('Error fetching directory details:', err.message || err);
            } finally {
                setLoading(false);
            }
        }
        fetchDirectory();
    }, [supabase]);

    const handleSortClick = (mode: SortMode) => {
        if (sortMode === mode) {
            setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortMode(mode);
            setSortDirection('asc');
        }
    };

    // Live counts for cycle tabs
    const counts = useMemo(() => {
        return {
            all: members.length,
            mon_thu: members.filter((m) => m.cycle === 'mon_thu').length,
            tue_fri: members.filter((m) => m.cycle === 'tue_fri').length,
            wed_sat: members.filter((m) => m.cycle === 'wed_sat').length,
        };
    }, [members]);

    // Filter by Cycle & Search (Name or Laundry Number)
    const filteredMembers = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return members.filter((m) => {
            if (selectedCycle !== 'all' && m.cycle !== selectedCycle) return false;
            if (!query) return true;
            const nameMatch = m.full_name.toLowerCase().includes(query);
            const numMatch = m.laundry_number.toLowerCase().includes(query.replace('#', ''));
            return nameMatch || numMatch;
        });
    }, [members, selectedCycle, searchQuery]);

    // Flat sorted list for Name and Number sort modes
    const sortedMembers = useMemo(() => {
        const list = [...filteredMembers];
        const isAsc = sortDirection === 'asc';

        if (sortMode === 'name') {
            return list.sort((a, b) => {
                const cmp = a.full_name.localeCompare(b.full_name);
                return isAsc ? cmp : -cmp;
            });
        }

        if (sortMode === 'number') {
            return list.sort((a, b) => {
                const numA = parseInt(a.laundry_number.replace(/\D/g, ''), 10) || 0;
                const numB = parseInt(b.laundry_number.replace(/\D/g, ''), 10) || 0;
                return isAsc ? numA - numB : numB - numA;
            });
        }

        return list;
    }, [filteredMembers, sortMode, sortDirection]);

    // Single student card renderer
    const renderStudentCard = (member: DirectoryMember) => {
        const cycleData = cycleConfig[member.cycle] || cycleConfig.mon_thu;
        const initials = member.full_name
            .split(' ')
            .map((n) => n[0])
            .slice(0, 2)
            .join('')
            .toUpperCase();

        return (
            <div
                key={member.id}
                className="glass-panel rounded-2xl p-3 sm:p-3.5 border border-white/10 hover:border-white/20 transition flex items-center justify-between gap-3 shadow-md"
            >
                {/* Left: Avatar + Name + Laundry Number */}
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/20 to-emerald-500/10 border border-[#2DD4BF]/30 text-[#2DD4BF] font-black text-xs flex items-center justify-center shrink-0 font-mono">
                        {initials}
                    </div>

                    <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                            <h3 className="text-xs font-bold text-white truncate max-w-[140px] sm:max-w-[180px]">
                                {member.full_name}
                            </h3>
                            <span className="px-1.5 py-0.2 rounded-md bg-black/60 border border-[#2DD4BF]/50 text-[#2DD4BF] text-[10px] font-mono font-black shrink-0">
                                #{member.laundry_number}
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px]">
                            <span className={`px-2 py-0.5 rounded-full font-mono font-semibold border ${cycleData.color} ${cycleData.border} bg-white/[0.02]`}>
                                {cycleData.label}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Right: WhatsApp Connect Button */}
                {member.whatsapp_number ? (
                    <a
                        href={formatWhatsAppUrl(member.whatsapp_number, member.full_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-sm shrink-0 cursor-pointer"
                        title="Chat on WhatsApp"
                    >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Connect</span>
                    </a>
                ) : (
                    <span className="text-[10px] font-mono text-white/30 px-2 py-1">
                        No WA
                    </span>
                )}
            </div>
        );
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Syncing hostel directory...</p>
            </div>
        );
    }

    const cycleOrder: LaundryCycle[] = sortDirection === 'asc' 
        ? ['mon_thu', 'tue_fri', 'wed_sat'] 
        : ['wed_sat', 'tue_fri', 'mon_thu'];

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            {/* Ambient Glows */}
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

            <main className="relative z-20 max-w-md w-full mx-auto space-y-3.5 pt-1">
                {/* ── TOP TITLE & STATS ── */}
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-teal-500/15 border border-[#2DD4BF]/30 flex items-center justify-center text-[#2DD4BF]">
                            <Users className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white">Hostel Directory</h2>
                            <p className="text-[10px] text-[#94A3B8]">Verified students & laundry cycles</p>
                        </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono text-[#2DD4BF]">
                        {filteredMembers.length} {filteredMembers.length === 1 ? 'student' : 'students'}
                    </span>
                </div>

                {/* ── SEARCH BAR ── */}
                <div className="relative">
                    <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name or #laundry number..."
                        className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#2DD4BF] transition"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                {/* ── CYCLE FILTER PILLS ── */}
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    <button
                        onClick={() => setSelectedCycle('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                            selectedCycle === 'all'
                                ? 'bg-teal-500/25 border border-[#2DD4BF] text-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                        }`}
                    >
                        <span>All</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.all})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('mon_thu')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                            selectedCycle === 'mon_thu'
                                ? 'bg-teal-500/25 border border-[#2DD4BF] text-[#2DD4BF] shadow-[0_0_12px_rgba(45,212,191,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                        }`}
                    >
                        <span>Mon / Thu</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.mon_thu})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('tue_fri')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                            selectedCycle === 'tue_fri'
                                ? 'bg-fuchsia-500/25 border border-fuchsia-400 text-fuchsia-300 shadow-[0_0_12px_rgba(232,121,249,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                        }`}
                    >
                        <span>Tue / Fri</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.tue_fri})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('wed_sat')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${
                            selectedCycle === 'wed_sat'
                                ? 'bg-cyan-500/25 border border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                                : 'glass-panel border-white/10 text-white/60 hover:text-white'
                        }`}
                    >
                        <span>Wed / Sat</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.wed_sat})</span>
                    </button>
                </div>

                {/* ── TWO-WAY SORT TOGGLES ── */}
                <div className="flex items-center justify-between px-1 text-[11px] text-[#94A3B8]">
                    <span>Sort list:</span>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => handleSortClick('name')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                                sortMode === 'name'
                                    ? 'bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 font-bold'
                                    : 'glass-panel text-white/50 hover:text-white'
                            }`}
                        >
                            <ArrowDownAZ className="w-3 h-3" />
                            <span>{sortMode === 'name' && sortDirection === 'desc' ? 'Z-A' : 'A-Z'}</span>
                            {sortMode === 'name' && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                        </button>

                        <button
                            onClick={() => handleSortClick('number')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                                sortMode === 'number'
                                    ? 'bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 font-bold'
                                    : 'glass-panel text-white/50 hover:text-white'
                            }`}
                        >
                            <Hash className="w-3 h-3" />
                            <span>Number</span>
                            {sortMode === 'number' && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                        </button>

                        <button
                            onClick={() => handleSortClick('cycle')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                                sortMode === 'cycle'
                                    ? 'bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 font-bold'
                                    : 'glass-panel text-white/50 hover:text-white'
                            }`}
                        >
                            <CalendarDays className="w-3 h-3" />
                            <span>Cycle</span>
                            {sortMode === 'cycle' && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                        </button>
                    </div>
                </div>

                {/* ── DIRECTORY CONTENT ── */}
                {filteredMembers.length === 0 ? (
                    <div className="glass-panel rounded-3xl p-8 border border-white/10 text-center space-y-3 my-4">
                        <div className="w-12 h-12 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-center mx-auto text-white/30">
                            <Search className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <h3 className="text-sm font-bold text-white">No students found</h3>
                            <p className="text-xs text-[#94A3B8]">
                                {searchQuery ? `No match for "${searchQuery}"` : 'No registered students in this cycle'}
                            </p>
                        </div>
                    </div>
                ) : sortMode === 'cycle' ? (
                    /* ── 🌟 GROUPED CYCLE WISE VIEW WITH NEON RAZOR LINES ── */
                    <div className="space-y-6 pt-1">
                        {cycleOrder.map((cycleKey) => {
                            const config = cycleConfig[cycleKey];
                            const groupMembers = filteredMembers
                                .filter((m) => m.cycle === cycleKey)
                                .sort((a, b) => a.full_name.localeCompare(b.full_name));

                            // Only render section if cycle filter matches
                            if (selectedCycle !== 'all' && selectedCycle !== cycleKey) return null;
                            if (groupMembers.length === 0 && searchQuery) return null;

                            return (
                                <div key={cycleKey} className="space-y-3">
                                    {/* Cycle Header */}
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-2">
                                                <span className={`w-2 h-2 rounded-full ${config.dot}`} />
                                                <h3 className={`text-xs font-black uppercase tracking-wider ${config.color}`}>
                                                    {config.label} Cycle
                                                </h3>
                                                <span className="text-[10px] text-[#94A3B8] font-mono">
                                                    · {config.days}
                                                </span>
                                            </div>
                                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-white/70">
                                                {groupMembers.length} {groupMembers.length === 1 ? 'member' : 'members'}
                                            </span>
                                        </div>

                                        {/* ── 🌟 FULL HORIZONTAL NEON RAZOR GLOW LINE ── */}
                                        <div className="relative w-full py-0.5 pointer-events-none">
                                            <div className={`h-[1.5px] w-full bg-gradient-to-r from-transparent ${config.glow} to-transparent`} />
                                            <div className={`h-[4px] w-full -mt-[2.5px] bg-gradient-to-r from-transparent ${config.glow} to-transparent blur-[3px] opacity-80`} />
                                        </div>
                                    </div>

                                    {/* Group Student Cards (Sorted A-Z within this cycle) */}
                                    {groupMembers.length === 0 ? (
                                        <p className="text-[11px] text-white/30 font-mono px-2 py-1 italic">
                                            No students registered for this cycle yet.
                                        </p>
                                    ) : (
                                        <div className="space-y-2.5">
                                            {groupMembers.map((member) => renderStudentCard(member))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    /* ── FLAT VIEW (Name A-Z or Number Sort) ── */
                    <div className="space-y-2.5">
                        {sortedMembers.map((member) => renderStudentCard(member))}
                    </div>
                )}
            </main>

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
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full text-white/50 hover:text-white transition cursor-pointer"
                    >
                        <Search className="w-4 h-4" />
                        <span className="text-[10px] font-medium">Lost/Found</span>
                    </button>
                    <button
                        onClick={() => router.push('/community')}
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full bg-teal-500/20 text-[#2DD4BF] border border-[#2DD4BF]/40 shadow-[0_0_15px_rgba(45,212,191,0.3)] cursor-pointer"
                    >
                        <MessageSquare className="w-4 h-4" />
                        <span className="text-[10px] font-bold">Community</span>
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
        </div>
    );
}