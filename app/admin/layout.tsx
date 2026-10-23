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
    RefreshCw, 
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

    // Sign Out Modal State
    const [showSignOutModal, setShowSignOutModal] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const handleRefresh = () => {
        setIsRefreshing(true);
        window.dispatchEvent(new CustomEvent('admin-refresh'));
        router.refresh();
        window.location.reload();
    };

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

    const handleConfirmSignOut = async () => {
        try {
            setSigningOut(true);
            await supabase.auth.signOut();
            router.replace('/login');
        } catch (err) {
            console.error('Sign out error:', err);
        } finally {
            setSigningOut(false);
            setShowSignOutModal(false);
        }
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
                        href="/record?preview=student"
                        className="px-4 py-2 rounded-xl bg-white/[0.05] border border-white/10 text-xs font-semibold text-white hover:bg-white/10 transition"
                    >
                        Go to Student View
                    </Link>
                    <button
                        onClick={() => setShowSignOutModal(true)}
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
                            <span>JIIT Laundry Desk</span>
                            {/* Subtle status dot so counter mode awareness is preserved */}
                            <span
                                className={`w-1.5 h-1.5 rounded-full ${isOverride ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'}`}
                                title={isOverride ? 'Counter: Override' : 'Counter: Auto Mode'}
                            />
                        </h2>
                        <span className="text-[10px] text-[#94A3B8] font-mono">STUDENT COMMUNITY DESK</span>
                    </div>
                </div>

                {/* 🔄 Refresh Button (Replaced Auto Mode pill) */}
                <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={isRefreshing}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] active:scale-95 transition text-[#94A3B8] hover:text-white cursor-pointer disabled:opacity-50"
                    title="Refresh Page"
                    aria-label="Refresh Page"
                >
                    <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span className="text-[11px] font-mono font-medium text-white/90">Refresh</span>
                </button>
            </div>

            {/* Backdrop for Mobile Slide-Out Drawer */}
            {mobileOpen && (
                <div
                    onClick={() => setMobileOpen(false)}
                    className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden cursor-pointer"
                />
            )}

            {/* Sidebar */}
            <aside
                className={`
                    fixed lg:sticky top-0 left-0 h-screen z-50 lg:z-30
                    bg-[#090E13] border-r border-white/10 flex flex-col justify-between
                    transition-all duration-300 ease-in-out
                    ${mobileOpen ? 'translate-x-0 w-72' : '-translate-x-full lg:translate-x-0'}
                    ${collapsed ? 'lg:w-20' : 'lg:w-64'}
                `}
            >
                {/* Sidebar Header: Separated neatly when collapsed to prevent collision */}
                <div className="p-4 border-b border-white/10">
                    {!collapsed ? (
                        <div className="flex items-center justify-between">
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

                            <button
                                type="button"
                                onClick={() => setCollapsed(true)}
                                className="hidden lg:flex w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                title="Collapse Sidebar"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                        </div>
                    ) : (
                        /* Clean vertical stack when collapsed (NO collision!) */
                        <div className="flex flex-col items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                                <Sparkles className="w-4 h-4" />
                            </div>
                            <button
                                type="button"
                                onClick={() => setCollapsed(false)}
                                className="hidden lg:flex w-7 h-7 rounded-lg bg-white/[0.04] border border-white/10 items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition cursor-pointer"
                                title="Expand Sidebar"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {/* Live Counter Mode Pill (Expanded only) */}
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
                    {/* Switch to Student View with ?preview=student */}
                    <a
                        href="/record?preview=student"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMobileOpen(false)}
                        className={`
                            flex items-center gap-2 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-white/70 hover:text-white hover:bg-white/[0.06] transition text-[11px] cursor-pointer
                            ${collapsed ? 'justify-center px-0' : ''}
                        `}
                        title="Open Student View in new tab"
                    >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-cyan-400" />
                        {!collapsed && <span className="truncate">Student View</span>}
                    </a>

                    {/* Admin Profile Pill & Logout Trigger */}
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
                                onClick={() => setShowSignOutModal(true)}
                                className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 flex items-center justify-center shrink-0 transition cursor-pointer"
                                title="Sign Out"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setShowSignOutModal(true)}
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

            {/* 🚪 SIGN OUT CONFIRMATION MODAL */}
            {showSignOutModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-[#0D1117] border border-white/15 shadow-[0_0_40px_rgba(0,0,0,0.8)] p-6 space-y-4 animate-in zoom-in-95 duration-150">
                        <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 mx-auto">
                            <LogOut className="w-6 h-6" />
                        </div>

                        <div className="text-center space-y-1">
                            <h3 className="text-base font-bold text-white">Sign Out of Admin Desk?</h3>
                            <p className="text-xs text-[#94A3B8]">
                                You will be logged out of <strong className="text-white font-mono">{adminEmail}</strong> and redirected to the login screen.
                            </p>
                        </div>

                        <div className="flex gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowSignOutModal(false)}
                                disabled={signingOut}
                                className="flex-1 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-white/70 hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmSignOut}
                                disabled={signingOut}
                                className="flex-1 py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500/30 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-50"
                            >
                                {signingOut ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        <span>Signing out...</span>
                                    </>
                                ) : (
                                    <span>Yes, Sign Out</span>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}