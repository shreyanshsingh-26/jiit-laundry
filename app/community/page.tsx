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
    { label: string; days: string; glow: string; color: string; dot: string; border: string; bg: string; accent: string; numColor: string }
> = {
    mon_thu: {
        label: 'Mon / Thu',
        days: 'Monday & Thursday',
        glow: 'via-rose-500',
        color: 'text-rose-400',
        numColor: 'text-lime-400',
        dot: 'bg-rose-400 shadow-[0_0_8px_#f43f5e]',
        border: 'border-rose-500/40',
        bg: 'from-rose-600/20 to-pink-900/10',
        accent: '#f43f5e',
    },
    tue_fri: {
        label: 'Tue / Fri',
        days: 'Tuesday & Friday',
        glow: 'via-pink-500',
        color: 'text-pink-400',
        numColor: 'text-cyan-300', // Cyan #2450 tag
        dot: 'bg-pink-400 shadow-[0_0_8px_#ec4899]',
        border: 'border-pink-500/40',
        bg: 'from-pink-500/20 to-rose-500/10',
        accent: '#ec4899',
    },
    wed_sat: {
        label: 'Wed / Sat',
        days: 'Wednesday & Saturday',
        glow: 'via-orange-400',
        color: 'text-orange-400',
        numColor: 'text-yellow-300', // Bright Yellow #2450 tag
        dot: 'bg-orange-400 shadow-[0_0_8px_#f97316]',
        border: 'border-orange-500/40',
        bg: 'from-orange-500/20 to-amber-500/10',
        accent: '#f97316',
    },
};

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
                const { data: profs, error: profErr } = await supabase
                    .from('profiles')
                    .select('*');

                if (profErr) throw profErr;

                const { data: assigns, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('status', 'active');

                if (assignErr) throw assignErr;

                const assignMap = new Map();
                assigns?.forEach((a: any) => {
                    assignMap.set(a.user_id, a);
                });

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

    const counts = useMemo(() => {
        return {
            all: members.length,
            mon_thu: members.filter((m) => m.cycle === 'mon_thu').length,
            tue_fri: members.filter((m) => m.cycle === 'tue_fri').length,
            wed_sat: members.filter((m) => m.cycle === 'wed_sat').length,
        };
    }, [members]);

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

    // Single student card renderer with 2-line avatar and aligned pill
    const renderStudentCard = (member: DirectoryMember) => {
        const cycleData = cycleConfig[member.cycle] || cycleConfig.mon_thu;
        const initials = member.full_name
            .split(' ')
            .map((n) => n[0])
            .slice(0, 2)
            .join('')
            .toUpperCase() || 'SS';

        return (
            <div
                key={member.id}
                className="relative rounded-2xl p-3.5 border border-white/10 hover:border-white/20 transition shadow-lg overflow-hidden flex items-center justify-between gap-3"
                style={{
                    background: 'linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)',
                    backdropFilter: 'blur(16px)',
                }}
            >
                {/* Thin colored left accent bar */}
                <div
                    className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full"
                    style={{ background: `linear-gradient(to bottom, transparent, ${cycleData.accent}, transparent)` }}
                />

                {/* Left Side: Avatar Box + 2-Line Text Content Column */}
                <div className="flex items-center gap-3.5 min-w-0 flex-1 pl-1">
                    {/* Two-Line Height Avatar Box */}
                    <div
                        className={`w-12 h-12 rounded-2xl border ${cycleData.border} ${cycleData.color} bg-gradient-to-br ${cycleData.bg} font-black text-sm flex items-center justify-center shrink-0 font-mono tracking-wider shadow-md`}
                    >
                        {initials}
                    </div>

                    {/* Right of Avatar: Line 1 = Name, Line 2 = Pill directly under first letter */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                        {/* Line 1: Full Name */}
                        <h3 className="text-xs sm:text-sm font-bold text-white tracking-tight break-words leading-tight">
                            {member.full_name}
                        </h3>
                        {/* Line 2: Two Distinct Separate Pills */}
                        <div className="flex items-center gap-2 pt-0.5">
                            {/* Pill 1: Laundry Number */}
                            <div className="px-2 py-0.5 rounded-lg bg-black/60 border border-lime-400/40 shadow-sm flex items-center">
                                <span className="text-[11px] font-mono font-black text-lime-400">
                                    #{member.laundry_number}
                                </span>
                            </div>

                            {/* Pill 2: Laundry Cycle */}
                            <div className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-black/60 border ${cycleData.border} shadow-sm`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${cycleData.dot}`} />
                                <span className={`text-[10px] font-mono font-bold ${cycleData.color}`}>
                                    {cycleData.label}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Edge: WhatsApp Connect Button */}
                {member.whatsapp_number ? (
                    <a
                        href={formatWhatsAppUrl(member.whatsapp_number, member.full_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-sm shrink-0 cursor-pointer"
                        title="Chat on WhatsApp"
                    >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Connect</span>
                    </a>
                ) : (
                    <span className="text-[10px] font-mono text-white/30 px-2 py-1 shrink-0">
                        No WA
                    </span>
                )}
            </div>
        );
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Syncing hostel directory...</p>
            </div>
        );
    }

    const cycleOrder: LaundryCycle[] = sortDirection === 'asc'
        ? ['mon_thu', 'tue_fri', 'wed_sat']
        : ['wed_sat', 'tue_fri', 'mon_thu'];

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-1/4 w-[340px] sm:w-[500px] h-[300px] bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/3 right-[-60px] w-64 h-64 bg-pink-600/10 rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute bottom-1/4 left-[-60px] w-64 h-64 bg-orange-600/10 rounded-full blur-[100px] pointer-events-none z-0" />

            {/* ====== HEADER ====== */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center p-0.5 border border-white/20 bg-white/[0.06] backdrop-blur-md">
                        <img src="/logo.png" alt="Logo" className="w-full h-full object-cover rounded-[10px]" />
                    </div>
                    <div>
                        <h1 className="font-extrabold text-sm tracking-wide text-white">JIIT Laundry</h1>
                        <p className="text-[9px] text-indigo-400 font-mono font-semibold tracking-wider">
                            HOSTEL {new Date().getFullYear()}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => router.push('/report')}
                        className="px-2.5 py-1.5 rounded-full border border-amber-500/30 text-amber-300 hover:text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm bg-amber-500/10 backdrop-blur-md"
                    >
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Report</span>
                    </button>
                    <button
                        onClick={() => alert('Notification Center coming soon!')}
                        className="w-8 h-8 rounded-xl border border-white/15 flex items-center justify-center relative active:scale-95 transition cursor-pointer bg-white/[0.06] backdrop-blur-md"
                    >
                        <Bell className="w-4 h-4 text-indigo-400" />
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 absolute top-2 right-2 ring-2 ring-[#070B0E]" />
                    </button>
                    <button
                        onClick={() => router.push('/profile')}
                        className="w-8 h-8 rounded-xl border border-white/15 flex items-center justify-center active:scale-95 transition cursor-pointer bg-white/[0.06] backdrop-blur-md"
                    >
                        <User className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            <main className="relative z-20 max-w-md w-full mx-auto space-y-3.5 pt-1">
                {/* ── TOP TITLE & STATS ── */}
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                            <Users className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white">Hostel Directory</h2>
                            <p className="text-[10px] text-[#94A3B8]">Verified students & laundry cycles</p>
                        </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono text-indigo-400">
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
                        className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-indigo-400 transition"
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${selectedCycle === 'all'
                            ? 'bg-white/15 border border-white/30 text-white shadow-[0_0_12px_rgba(255,255,255,0.2)]'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span>All</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.all})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('mon_thu')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${selectedCycle === 'mon_thu'
                            ? 'bg-rose-500/25 border border-rose-400 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.35)]'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        <span>Mon / Thu</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.mon_thu})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('tue_fri')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${selectedCycle === 'tue_fri'
                            ? 'bg-pink-500/25 border border-pink-400 text-pink-300 shadow-[0_0_12px_rgba(236,72,153,0.3)]'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-pink-400" />
                        <span>Tue / Fri</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.tue_fri})</span>
                    </button>

                    <button
                        onClick={() => setSelectedCycle('wed_sat')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 ${selectedCycle === 'wed_sat'
                            ? 'bg-orange-500/25 border border-orange-400 text-orange-300 shadow-[0_0_12px_rgba(249,115,22,0.3)]'
                            : 'bg-white/[0.04] border border-white/10 text-white/60 hover:text-white'
                            }`}
                    >
                        <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
                        <span>Wed / Sat</span>
                        <span className="text-[10px] font-mono opacity-70">({counts.wed_sat})</span>
                    </button>
                </div>

                {/* ── SORT TOGGLES ── */}
                <div className="flex items-center justify-between px-1 text-[11px] text-[#94A3B8]">
                    <span>Sort list:</span>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => handleSortClick('name')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${sortMode === 'name'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-bold'
                                : 'bg-white/[0.04] border border-white/10 text-white/50 hover:text-white'
                                }`}
                        >
                            <ArrowDownAZ className="w-3 h-3" />
                            <span>{sortMode === 'name' && sortDirection === 'desc' ? 'Z-A' : 'A-Z'}</span>
                            {sortMode === 'name' && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                        </button>

                        <button
                            onClick={() => handleSortClick('number')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${sortMode === 'number'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-bold'
                                : 'bg-white/[0.04] border border-white/10 text-white/50 hover:text-white'
                                }`}
                        >
                            <Hash className="w-3 h-3" />
                            <span>Number</span>
                            {sortMode === 'number' && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                        </button>

                        <button
                            onClick={() => handleSortClick('cycle')}
                            className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${sortMode === 'cycle'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-bold'
                                : 'bg-white/[0.04] border border-white/10 text-white/50 hover:text-white'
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
                    <div className="rounded-3xl p-8 border border-white/10 bg-white/[0.02] text-center space-y-3 my-4 backdrop-blur-md">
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
                    /* ── GROUPED CYCLE WISE VIEW WITH NEON RAZOR LINES ── */
                    <div className="space-y-6 pt-1">
                        {cycleOrder.map((cycleKey) => {
                            const config = cycleConfig[cycleKey];
                            const groupMembers = filteredMembers
                                .filter((m) => m.cycle === cycleKey)
                                .sort((a, b) => a.full_name.localeCompare(b.full_name));

                            if (selectedCycle !== 'all' && selectedCycle !== cycleKey) return null;
                            if (groupMembers.length === 0 && searchQuery) return null;

                            return (
                                <div key={cycleKey} className="space-y-3">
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

                                        {/* Neon Razor Line with Cycle Colors */}
                                        <div className="relative w-full py-0.5 pointer-events-none">
                                            <div className={`h-[1.5px] w-full bg-gradient-to-r from-transparent ${config.glow} to-transparent`} />
                                            <div className={`h-[4px] w-full -mt-[2.5px] bg-gradient-to-r from-transparent ${config.glow} to-transparent blur-[3px] opacity-80`} />
                                        </div>
                                    </div>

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
                <div className="rounded-full p-2 border border-white/20 shadow-[0_10px_35px_rgba(0,0,0,0.6)] backdrop-blur-2xl flex items-center justify-around bg-white/[0.06]">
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
                        className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/40 shadow-[0_0_15px_rgba(99,102,241,0.3)] cursor-pointer"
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