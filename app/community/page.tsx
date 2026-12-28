/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import StudentNavbar from '@/app/components/StudentNavbar';
import NotificationDrawer from '@/app/components/NotificationDrawer';
import {
    Bell,
    Settings,
    Search,
    AlertTriangle,
    MessageCircle,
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
        numColor: 'text-cyan-300',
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
        numColor: 'text-yellow-300',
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
        `*JIIT Hostel Laundry — Directory*\n\n` +
        `Hey ${studentName.split(' ')[0]}! I found your contact in the JIIT Laundry directory and wanted to connect regarding laundry.`
    );
    return `https://wa.me/${clean}?text=${text}`;
}

export default function CommunityDirectoryPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    // Stale-While-Revalidate Instant State Initialization
    const [members, setMembers] = useState<DirectoryMember[]>(() => {
        if (typeof window !== 'undefined') {
            const cached = sessionStorage.getItem('jiit_community_members_cache');
            if (cached) {
                try { return JSON.parse(cached); } catch { /* ignore */ }
            }
        }
        return [];
    });

    const [loading, setLoading] = useState<boolean>(() => {
        if (typeof window !== 'undefined') {
            return !Boolean(sessionStorage.getItem('jiit_community_members_cache'));
        }
        return true;
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCycle, setSelectedCycle] = useState<'all' | LaundryCycle>('all');
    const [sortMode, setSortMode] = useState<SortMode>('name');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

    // Notifications state
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    // Fetch live unread count & listen to Realtime bell alerts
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
            .channel('community_bell_alerts')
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
        async function fetchDirectory() {
            try {
                // Filter out admin users so only genuine students show
                const { data: profs, error: profErr } = await supabase
                    .from('profiles')
                    .select('*')
                    .neq('role', 'admin');
                if (profErr) throw profErr;

                const { data: assigns, error: assignErr } = await supabase
                    .from('laundry_assignments')
                    .select('*')
                    .eq('status', 'active');
                if (assignErr) throw assignErr;

                const assignMap = new Map<string, Record<string, string>>();
                assigns?.forEach((a: Record<string, string>) => {
                    assignMap.set(a.user_id, a);
                });

                const combined: DirectoryMember[] = (profs || [])
                    .map((p: Record<string, string>) => {
                        const assign = assignMap.get(p.id);
                        if (!assign) return null;
                        const rawCycle = assign.cycle_days || assign.cycle || 'mon_thu';
                        const cycle = cycleConfig[rawCycle as LaundryCycle] ? (rawCycle as LaundryCycle) : 'mon_thu';
                        return {
                            id: p.id,
                            full_name: p.full_name || 'Hostel Student',
                            whatsapp_number: p.whatsapp_number || '',
                            laundry_number: assign.laundry_number || '---',
                            cycle,
                        };
                    })
                    .filter(Boolean) as DirectoryMember[];

                setMembers(combined);
                try {
                    sessionStorage.setItem('jiit_community_members_cache', JSON.stringify(combined));
                } catch { /* ignore */ }
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : String(err);
                console.error('Error fetching directory details:', msg);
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

    const query = searchQuery.trim().toLowerCase();

    const filteredMembers = members.filter((m) => {
        if (selectedCycle !== 'all' && m.cycle !== selectedCycle) return false;
        if (!query) return true;
        return (
            m.full_name.toLowerCase().includes(query) ||
            m.laundry_number.toLowerCase().includes(query.replace('#', ''))
        );
    });

    const counts = {
        all: members.length,
        mon_thu: members.filter((m) => m.cycle === 'mon_thu').length,
        tue_fri: members.filter((m) => m.cycle === 'tue_fri').length,
        wed_sat: members.filter((m) => m.cycle === 'wed_sat').length,
    };

    const isAsc = sortDirection === 'asc';
    const sortedMembers = [...filteredMembers].sort((a, b) => {
        if (sortMode === 'name') {
            const cmp = a.full_name.localeCompare(b.full_name);
            return isAsc ? cmp : -cmp;
        }
        if (sortMode === 'number') {
            const numA = parseInt(a.laundry_number.replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(b.laundry_number.replace(/\D/g, ''), 10) || 0;
            return isAsc ? numA - numB : numB - numA;
        }
        return 0;
    });

    const cycleOrder: LaundryCycle[] = isAsc
        ? ['mon_thu', 'tue_fri', 'wed_sat']
        : ['wed_sat', 'tue_fri', 'mon_thu'];

    // ── STUDENT CARD ──
    const renderStudentCard = (member: DirectoryMember) => {
        const cycleData = cycleConfig[member.cycle] || cycleConfig.mon_thu;
        const initials =
            member.full_name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')
                .toUpperCase() || 'SS';

        return (
            <div
                key={member.id}
                className="relative rounded-2xl p-3 border border-white/10 hover:border-white/20 transition shadow-lg overflow-hidden flex items-center justify-between gap-2"
                style={{
                    background: 'linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)',
                    backdropFilter: 'blur(16px)',
                }}
            >
                <div
                    className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full"
                    style={{ background: `linear-gradient(to bottom, transparent, ${cycleData.accent}, transparent)` }}
                />

                <div className="flex items-center gap-3 min-w-0 flex-1 pl-1">
                    <div
                        className={`w-11 h-11 rounded-2xl border ${cycleData.border} ${cycleData.color} bg-gradient-to-br ${cycleData.bg} font-black text-sm flex items-center justify-center shrink-0 font-mono tracking-wider shadow-md`}
                    >
                        {initials}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-sm font-extrabold text-white tracking-tight truncate leading-tight">
                            {member.full_name}
                        </h3>
                        <div className="flex items-center gap-1.5">
                            <div className="px-1.5 py-0.5 rounded-md bg-black/60 border border-lime-400/40 shadow-sm flex items-center shrink-0">
                                <span className="text-[10px] font-mono font-black text-lime-400">
                                    #{member.laundry_number}
                                </span>
                            </div>
                            <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/60 border ${cycleData.border} shadow-sm shrink-0`}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cycleData.dot}`} />
                                <span className={`text-[10px] font-mono font-bold whitespace-nowrap ${cycleData.color}`}>
                                    {cycleData.label}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {member.whatsapp_number ? (
                    <a
                        href={formatWhatsAppUrl(member.whatsapp_number, member.full_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold flex items-center gap-1 transition active:scale-95 shadow-sm shrink-0 cursor-pointer"
                        title="Chat on WhatsApp"
                    >
                        <MessageCircle className="w-3 h-3 text-emerald-400" />
                        <span>Connect</span>
                    </a>
                ) : (
                    <span className="text-[10px] font-mono text-white/30 px-2 py-1 shrink-0">No WA</span>
                )}
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col pb-28 p-4 sm:p-6 relative overflow-x-hidden">
            <div className="absolute top-0 left-1/4 w-[340px] sm:w-[500px] h-[300px] bg-rose-600/10 rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute top-1/3 right-[-60px] w-64 h-64 bg-pink-600/10 rounded-full blur-[100px] pointer-events-none z-0" />
            <div className="absolute bottom-1/4 left-[-60px] w-64 h-64 bg-orange-600/10 rounded-full blur-[100px] pointer-events-none z-0" />

            {/* HEADER */}
            <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center p-0.5 border border-white/20 bg-white/[0.06] backdrop-blur-md">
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
                        className="w-8 h-8 rounded-xl border border-white/15 flex items-center justify-center active:scale-95 transition cursor-pointer bg-white/[0.06] backdrop-blur-md hover:border-[#2DD4BF]/40"
                        title="Settings & Profile"
                    >
                        <Settings className="w-4 h-4 text-white/80" />
                    </button>
                </div>
            </header>

            <main className="relative z-20 max-w-md w-full mx-auto space-y-3.5 pt-1">
                {/* TITLE & STATS */}
                <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                            <Users className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-extrabold text-white">Hostel Directory</h2>
                            <p className="text-[10px] text-[#94A3B8]">Verified students & laundry cycles</p>
                        </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono text-rose-400 font-bold">
                        {filteredMembers.length} {filteredMembers.length === 1 ? 'student' : 'students'}
                    </span>
                </div>

                {/* SEARCH */}
                <div className="relative">
                    <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name or #laundry number..."
                        className="w-full pl-9 pr-8 py-2.5 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-rose-400 transition"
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

                {/* CYCLE FILTER PILLS */}
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    {([['all', 'All', counts.all, '', ''],
                    ['mon_thu', 'Mon / Thu', counts.mon_thu, 'bg-rose-400', 'bg-rose-500/25 border-rose-400 text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.35)]'],
                    ['tue_fri', 'Tue / Fri', counts.tue_fri, 'bg-pink-400', 'bg-pink-500/25 border-pink-400 text-pink-300 shadow-[0_0_12px_rgba(236,72,153,0.3)]'],
                    ['wed_sat', 'Wed / Sat', counts.wed_sat, 'bg-orange-400', 'bg-orange-500/25 border-orange-400 text-orange-300 shadow-[0_0_12px_rgba(249,115,22,0.3)]'],
                    ] as [string, string, number, string, string][]).map(([key, label, count, dotClass, activeClass]) => (
                        <button
                            key={key}
                            onClick={() => setSelectedCycle(key as 'all' | LaundryCycle)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 border ${selectedCycle === key
                                    ? key === 'all'
                                        ? 'bg-white/15 border-white/30 text-white shadow-[0_0_12px_rgba(255,255,255,0.2)]'
                                        : activeClass
                                    : 'bg-white/[0.04] border-white/10 text-white/60 hover:text-white'
                                }`}
                        >
                            {dotClass && <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />}
                            <span>{label}</span>
                            <span className="text-[10px] font-mono opacity-70">({count})</span>
                        </button>
                    ))}
                </div>

                {/* SORT TOGGLES */}
                <div className="flex items-center justify-between px-1 text-[11px] text-[#94A3B8]">
                    <span>Sort list:</span>
                    <div className="flex items-center gap-1">
                        {([
                            ['name', <ArrowDownAZ key="az" className="w-3 h-3" />, sortMode === 'name' && sortDirection === 'desc' ? 'Z-A' : 'A-Z'],
                            ['number', <Hash key="hash" className="w-3 h-3" />, 'Number'],
                            ['cycle', <CalendarDays key="cal" className="w-3 h-3" />, 'Cycle'],
                        ] as [SortMode, React.ReactNode, string][]).map(([mode, icon, label]) => (
                            <button
                                key={mode}
                                onClick={() => handleSortClick(mode)}
                                className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer active:scale-95 ${sortMode === mode
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold'
                                    : 'bg-white/[0.04] border border-white/10 text-white/50 hover:text-white'
                                    }`}
                            >
                                {icon}
                                <span>{label}</span>
                                {sortMode === mode && <span>{sortDirection === 'asc' ? '↓' : '↑'}</span>}
                            </button>
                        ))}
                    </div>
                </div>

                {/* DIRECTORY CONTENT */}
                {loading && members.length === 0 ? (
                    <div className="space-y-2.5 animate-pulse pt-1">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <div key={i} className="h-16 rounded-2xl bg-white/[0.04] border border-white/10" />
                        ))}
                    </div>
                ) : filteredMembers.length === 0 ? (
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
                                        <div className="flex items-center justify-between gap-2 px-1">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${config.dot}`} />
                                                <h3 className={`text-xs font-black uppercase tracking-wider whitespace-nowrap shrink-0 ${config.color}`}>
                                                    {config.label} Cycle
                                                </h3>
                                                <span className="text-[10px] text-[#94A3B8] font-mono truncate">· {config.days}</span>
                                            </div>
                                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-white/70 whitespace-nowrap shrink-0">
                                                {groupMembers.length} {groupMembers.length === 1 ? 'member' : 'members'}
                                            </span>
                                        </div>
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
                    <div className="space-y-2.5">
                        {sortedMembers.map((member) => renderStudentCard(member))}
                    </div>
                )}
            </main>

            {/* Notifications Drawer */}
            <NotificationDrawer
                isOpen={isNotificationOpen}
                onClose={() => setIsNotificationOpen(false)}
            />

            <StudentNavbar activeTab="community" />
        </div>
    );
}