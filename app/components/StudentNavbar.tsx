'use client';

import React from 'react';
import Link from 'next/link';
import { FileText, Search, MessageSquare, User } from 'lucide-react';

export type StudentNavTab = 'record' | 'lost-found' | 'community' | 'profile';

interface StudentNavbarProps {
    activeTab: StudentNavTab;
}

interface TabTheme {
    name: string;
    href: string;
    icon: React.ElementType;
    textColor: string;
    spotlightBg: string;
    glowShadow: string;
    indicatorBar: string;
}

const TAB_THEMES: Record<StudentNavTab, TabTheme> = {
    record: {
        name: 'Records',
        href: '/record',
        icon: FileText,
        textColor: 'text-lime-400',
        spotlightBg: 'bg-lime-400/20',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(163,230,53,0.75)]',
        indicatorBar: 'bg-lime-400 shadow-[0_0_10px_#a3e635]',
    },
    'lost-found': {
        name: 'Lost/Found',
        href: '/lost-found',
        icon: Search,
        textColor: 'text-amber-400',
        spotlightBg: 'bg-amber-400/20',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(251,191,36,0.75)]',
        indicatorBar: 'bg-amber-400 shadow-[0_0_10px_#f59e0b]',
    },
    community: {
        name: 'Community',
        href: '/community',
        icon: MessageSquare,
        textColor: 'text-rose-400',
        spotlightBg: 'bg-rose-400/20',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(244,63,94,0.75)]',
        indicatorBar: 'bg-rose-400 shadow-[0_0_10px_#f43f5e]',
    },
    profile: {
        name: 'Profile',
        href: '/profile',
        icon: User,
        textColor: 'text-fuchsia-400',
        spotlightBg: 'bg-fuchsia-400/20',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(232,121,249,0.75)]',
        indicatorBar: 'bg-fuchsia-400 shadow-[0_0_10px_#e879f9]',
    },
};

export default function StudentNavbar({ activeTab }: StudentNavbarProps) {
    const tabs: StudentNavTab[] = ['record', 'lost-found', 'community', 'profile'];

    return (
        <nav
            aria-label="Student primary navigation"
            className="fixed bottom-0 left-0 right-0 z-40 rounded-t-3xl border-t border-white/15 pb-[env(safe-area-inset-bottom)] shadow-[0_-14px_40px_rgba(0,0,0,0.9)] overflow-hidden"
            style={{
                background: 'linear-gradient(180deg, rgba(18, 25, 33, 0.97) 0%, rgba(10, 14, 19, 0.99) 100%)',
                backdropFilter: 'blur(24px)',
            }}
        >
            {/* Subtle top specular hairline */}
            <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

            <div className="max-w-md mx-auto px-2 py-1.5 flex items-center justify-around">
                {tabs.map((tab) => {
                    const theme = TAB_THEMES[tab];
                    const Icon = theme.icon;
                    const isActive = activeTab === tab;

                    return (
                        <Link
                            key={tab}
                            href={theme.href}
                            prefetch={true}
                            className={`relative flex flex-1 flex-col items-center justify-center py-2 px-1 transition-all duration-200 cursor-pointer active:scale-95 ${isActive ? theme.textColor : 'text-white/40 hover:text-white/75'
                                }`}
                        >
                            {/* Top active indicator bar */}
                            {isActive && (
                                <div
                                    className={`absolute -top-1.5 w-7 h-[2.5px] rounded-full ${theme.indicatorBar}`}
                                />
                            )}

                            {/* Subtle active squircle + soft spotlight aura */}
                            {isActive && (
                                <>
                                    <div className="absolute inset-x-1.5 inset-y-0.5 rounded-2xl bg-white/[0.06] border border-white/12 pointer-events-none" />
                                    <div
                                        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-8 rounded-full blur-xl pointer-events-none ${theme.spotlightBg}`}
                                    />
                                </>
                            )}

                            <Icon
                                className={`w-[18px] h-[18px] relative z-10 transition-transform duration-200 ${isActive ? `scale-110 ${theme.textColor} ${theme.glowShadow}` : 'text-white/40'
                                    }`}
                                strokeWidth={isActive ? 2.3 : 1.8}
                            />

                            <span
                                className={`text-[10px] mt-1 relative z-10 tracking-tight transition-colors ${isActive ? `${theme.textColor} font-bold` : 'text-white/40 font-medium'
                                    }`}
                            >
                                {theme.name}
                            </span>
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}