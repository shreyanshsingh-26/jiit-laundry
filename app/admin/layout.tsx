'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
    LayoutDashboard,
    Radio,
    Users,
    AlertTriangle,
    ShieldAlert,
    ChevronLeft,
    ChevronRight,
    Menu,
    X,
    ExternalLink,
    LogOut,
    Loader2,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';

const ADMIN_EMAILS = [
    'shreyxnshsingh@gmail.com',
    'jiitpool@gmail.com',
    'jiitlaundry.help@gmail.com',
];

interface NavItem {
    name: string;
    href: string;
    icon: typeof LayoutDashboard;
    color: string;
    activeBorder: string;
    activeBg: string;
}

const NAV_ITEMS: NavItem[] = [
    {
        name: 'Overview & Pulse',
        href: '/admin',
        icon: LayoutDashboard,
        color: 'text-violet-400',
        activeBorder: 'border-violet-500/40',
        activeBg: 'bg-violet-500/15',
    },
    {
        name: 'Counter Desk',
        href: '/admin/counter',
        icon: Radio,
        color: 'text-emerald-400',
        activeBorder: 'border-emerald-500/40',
        activeBg: 'bg-emerald-500/15',
    },
    {
        name: 'Student Roster',
        href: '/admin/students',
        icon: Users,
        color: 'text-sky-400',
        activeBorder: 'border-sky-500/40',
        activeBg: 'bg-sky-500/15',
    },
    {
        name: 'Card Clashes',
        href: '/admin/clashes',
        icon: AlertTriangle,
        color: 'text-rose-400',
        activeBorder: 'border-rose-500/40',
        activeBg: 'bg-rose-500/15',
    },
    {
        name: 'Mod & Helpdesk',
        href: '/admin/helpdesk',
        icon: ShieldAlert,
        color: 'text-amber-400',
        activeBorder: 'border-amber-500/40',
        activeBg: 'bg-amber-500/15',
    },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const supabase = useMemo(() => createClient(), []);

    const [checkingAuth, setCheckingAuth] = useState(true);
    const [authorized, setAuthorized] = useState(false);
    const [adminEmail, setAdminEmail] = useState('');

    // Collapsible states
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    // Live Counter Status Pill
    const [isOverride, setIsOverride] = useState(false);

    // Auth verification & live counter status
    useEffect(() => {
        let isMounted = true;

        async function verifyAdmin() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    router.replace('/login');
                    return;
                }

                const email = (user.email || '').toLowerCase().trim();
                if (isMounted) setAdminEmail(email);

                const isAdminEmail = ADMIN_EMAILS.includes(email);
                let hasAdminRole = false;

                // Fallback check against profiles.role in case of dynamic admin assignment
                if (!isAdminEmail) {
                    const { data: prof } = await supabase
                        .from('profiles')
                        .select('role')
                        .eq('id', user.id)
                        .maybeSingle();

                    if (prof?.role === 'admin') {
                        hasAdminRole = true;
                    }
                }

                if (!isAdminEmail && !hasAdminRole) {
                    if (isMounted) {
                        setAuthorized(false);
                        setCheckingAuth(false);
                    }
                    return;
                }

                if (isMounted) setAuthorized(true);

                // Fetch initial counter status for sidebar pill
                const { data: ovData } = await supabase
                    .from('counter_overrides')
                    .select('is_override')
                    .order('updated_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (isMounted && ovData) {
                    setIsOverride(!!ovData.is_override);
                }
            } catch (err) {
                console.error('Admin Auth Check Failed:', err);
                router.replace('/login');
            } finally {
                if (isMounted) setCheckingAuth(false);
            }
        }

        verifyAdmin();

        // Realtime subscription for instant counter override badge changes
        const counterChannel = supabase
            .channel('admin_layout_counter_override')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'counter_overrides' },
                (payload) => {
                    if (payload.new && 'is_override' in payload.new) {
                        setIsOverride(!!(payload.new as { is_override?: boolean }).is_override);
                    }
                }
            )
            .subscribe();

        return () => {
            isMounted = false;
            supabase.removeChannel(counterChannel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router]);

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        router.replace('/login');
    };

    if (checkingAuth) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono tracking-wider">VERIFYING ADMIN CREDENTIALS...</p>
            </div>
        );
    }

    if (!authorized) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mb-4">
                    <ShieldAlert className="w-8 h-8" />
                </div>
                <h1 className="text-lg font-bold text-white mb-1">Access Restricted</h1>
                <p className="text-xs text-[#94A3B8] max-w-sm mb-6">
                    This desk is restricted to authorized student volunteer coordinators. Logged in as: <span className="font-mono text-white">{adminEmail}</span>
                </p>
                <div className="flex gap-3">
                    <Link
                        href="/record"
                        className="px-4 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-semibold text-white hover:bg-white/10 transition"
                    >
                        Go to Student View
                    </Link>
                    <button
                        onClick={handleSignOut}
                        className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 transition cursor-pointer"
                    >
                        Sign In with Admin Account
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col lg:flex-row antialiased selection:bg-amber-400 selection:text-black">
            {/* Mobile Header Bar */}
            <div className="lg:hidden flex items-center justify-between p-4 border-b border-white/10 bg-[#070B0E]/80 backdrop-blur-md sticky top-0 z-40">
                <div className="flex items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer"
                        aria-label="Toggle Menu"
                    >
                        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                    </button>
                    <div>
                        <h2 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                            JIIT Laundry Desk
                        </h2>
                        <span className="text-[10px] text-[#94A3B8] font-mono">STUDENT COMMUNITY DESK</span>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${isOverride ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`} />
                    <span className="text-[10px] font-mono text-[#94A3B8]">
                        {isOverride ? 'Counter Override' : 'Auto Mode'}
                    </span>
                </div>
            </div>

            {/* Backdrop for Mobile Slide-Out Drawer */}
            {mobileOpen && (
                <div
                    onClick={() => setMobileOpen(false)}
                    className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden cursor-pointer"
                />
            )}

            {/* Sidebar (Laptop Collapsible + Mobile Slide-out Drawer) */}
            <aside
                className={`
                    fixed lg:sticky top-0 left-0 h-screen z-50 lg:z-30
                    bg-[#090E13] border-r border-white/10 flex flex-col justify-between
                    transition-all duration-300 ease-in-out
                    ${mobileOpen ? 'translate-x-0 w-72' : '-translate-x-full lg:translate-x-0'}
                    ${collapsed ? 'lg:w-20' : 'lg:w-64'}
                `}
            >
                {/* Sidebar Header */}
                <div className="p-4 border-b border-white/10">
                    <div className="flex items-center justify-between">
                        {!collapsed ? (
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <h1 className="text-xs font-black text-white tracking-wide truncate">
                                        JIIT LAUNDRY
                                    </h1>
                                    <p className="text-[10px] font-mono text-amber-400 font-bold uppercase truncate">
                                        Student Helpdesk
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
                                <Sparkles className="w-4 h-4" />
                            </div>
                        )}

                        {/* Laptop Collapse Toggle Button */}
                        <button
                            type="button"
                            onClick={() => setCollapsed(!collapsed)}
                            className="hidden lg:flex w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                        >
                            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                        </button>
                    </div>

                    {/* Live Counter Mode Pill (Only when sidebar is expanded) */}
                    {!collapsed && (
                        <div className="mt-3.5 p-2 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${isOverride ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`} />
                                <span className="text-[11px] font-mono text-white/80 truncate">
                                    {isOverride ? 'Counter: Overridden' : 'Counter: Auto Mode'}
                                </span>
                            </div>
                            <Link
                                href="/admin/counter"
                                onClick={() => setMobileOpen(false)}
                                className="text-[10px] text-amber-400 hover:text-amber-300 font-bold shrink-0 ml-1"
                            >
                                Edit
                            </Link>
                        </div>
                    )}
                </div>

                {/* Nav Items List */}
                <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
                    {NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const isActive = pathname === item.href;

                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setMobileOpen(false)}
                                title={collapsed ? item.name : undefined}
                                className={`
                                    flex items-center gap-3 px-3 py-2.5 rounded-xl transition font-medium text-xs group relative
                                    ${isActive
                                        ? `${item.activeBg} ${item.activeBorder} border text-white font-bold shadow-md`
                                        : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.04] border border-transparent'
                                    }
                                    ${collapsed ? 'justify-center px-0' : ''}
                                `}
                            >
                                <Icon className={`w-4 h-4 shrink-0 transition ${isActive ? item.color : 'text-white/60 group-hover:text-white'}`} />
                                {!collapsed && <span className="truncate">{item.name}</span>}

                                {isActive && !collapsed && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-auto shrink-0 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
                                )}
                            </Link>
                        );
                    })}
                </nav>

                {/* Sidebar Footer */}
                <div className="p-3 border-t border-white/10 space-y-2">
                    {/* Switch to Student View */}
                    <Link
                        href="/record"
                        onClick={() => setMobileOpen(false)}
                        className={`
                            flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-white/70 hover:text-white hover:bg-white/[0.06] transition text-[11px]
                            ${collapsed ? 'justify-center px-0' : ''}
                        `}
                        title="Open Student View (/record)"
                    >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                        {!collapsed && <span className="truncate">Student View</span>}
                    </Link>

                    {/* Admin Profile Pill & Logout */}
                    {!collapsed ? (
                        <div className="p-2 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                                <p className="text-[10px] text-[#94A3B8] font-mono truncate">LOGGED IN AS</p>
                                <p className="text-[11px] font-bold text-white truncate" title={adminEmail}>
                                    {adminEmail}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleSignOut}
                                className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center shrink-0 transition cursor-pointer"
                                title="Sign Out"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={handleSignOut}
                            className="w-full h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center transition cursor-pointer"
                            title="Sign Out"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </aside>

            {/* Main Content Workstation Area */}
            <main className="flex-1 min-w-0 overflow-y-auto">
                <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
                    {children}
                </div>
            </main>
        </div>
    );
}