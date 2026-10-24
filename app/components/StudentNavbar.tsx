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
    tileBorder: string;
    tileBg: string;
    glowShadow: string;
    indicatorBar: string;
}

const TAB_THEMES: Record<StudentNavTab, TabTheme> = {
    record: {
        name: 'Records',
        href: '/record',
        icon: FileText,
        textColor: 'text-lime-400',
        tileBorder: 'border-lime-500/35',
        tileBg: 'from-lime-500/20 via-lime-500/10 to-transparent',
        glowShadow: 'drop-shadow-[0_0_8px_rgba(163,230,53,0.6)]',
        indicatorBar: 'bg-lime-400 shadow-[0_0_8px_#a3e635]',
    },
    'lost-found': {
        name: 'Lost/Found',
        href: '/lost-found',
        icon: Search,
        textColor: 'text-amber-400',
        tileBorder: 'border-amber-500/35',
        tileBg: 'from-amber-500/20 via-amber-500/10 to-transparent',
        glowShadow: 'drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]',
        indicatorBar: 'bg-amber-400 shadow-[0_0_8px_#f59e0b]',
    },
    community: {
        name: 'Community',
        href: '/community',
        icon: MessageSquare,
        textColor: 'text-rose-400',
        tileBorder: 'border-rose-500/35',
        tileBg: 'from-rose-500/20 via-rose-500/10 to-transparent',
        glowShadow: 'drop-shadow-[0_0_8px_rgba(244,63,94,0.6)]',
        indicatorBar: 'bg-rose-400 shadow-[0_0_8px_#f43f5e]',
    },
    profile: {
        name: 'Profile',
        href: '/profile',
        icon: User,
        textColor: 'text-fuchsia-400',
        tileBorder: 'border-fuchsia-500/35',
        tileBg: 'from-fuchsia-500/20 via-fuchsia-500/10 to-transparent',
        glowShadow: 'drop-shadow-[0_0_8px_rgba(232,121,249,0.6)]',
        indicatorBar: 'bg-fuchsia-400 shadow-[0_0_8px_#e879f9]',
    },
};

export default function StudentNavbar({ activeTab }: StudentNavbarProps) {
    const tabs: StudentNavTab[] = ['record', 'lost-found', 'community', 'profile'];

    return (
        <nav
            aria-label="Student primary navigation"
            className="fixed bottom-4 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none"
        >
            <div
                className="w-full max-w-[345px] py-1.5 px-2.5 rounded-3xl border border-white/15 shadow-[0_12px_40px_rgba(0,0,0,0.85),0_0_20px_rgba(255,255,255,0.03)] flex items-center justify-between gap-1 pointer-events-auto"
                style={{
                    background: 'rgba(7, 11, 14, 0.88)',
                    backdropFilter: 'blur(24px)',
                }}
            >
                {tabs.map((tab) => {
                    const theme = TAB_THEMES[tab];
                    const Icon = theme.icon;
                    const isActive = activeTab === tab;

                    return (
                        <Link
                            key={tab}
                            href={theme.href}
                            prefetch={true}
                            className={`relative flex flex-1 flex-col items-center justify-center py-2 px-2 rounded-2xl transition-all duration-200 cursor-pointer active:scale-95 ${
                                isActive ? theme.textColor : 'text-white/40 hover:text-white/70'
                            }`}
                        >
                            {/* Option A: Sleek Squircle Frosted Tile */}
                            {isActive && (
                                <div
                                    className={`absolute inset-0 bg-gradient-to-b ${theme.tileBg} ${theme.tileBorder} border rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] pointer-events-none transition-all duration-200`}
                                />
                            )}

                            <Icon
                                className={`w-4 h-4 relative z-10 transition-transform duration-200 ${
                                    isActive ? `scale-110 ${theme.textColor} ${theme.glowShadow}` : 'text-white/40'
                                }`}
                                strokeWidth={isActive ? 2.3 : 1.8}
                            />

                            <span
                                className={`text-[9.5px] mt-0.5 relative z-10 tracking-tight transition-colors ${
                                    isActive ? `${theme.textColor} font-bold` : 'text-white/40 font-medium'
                                }`}
                            >
                                {theme.name}
                            </span>

                            {/* Crisp Luminous Indicator Bar */}
                            {isActive && (
                                <div
                                    className={`absolute -bottom-0.5 w-4 h-[2px] rounded-full ${theme.indicatorBar} transition-all duration-200`}
                                />
                            )}
                        </Link>
                    );
                })}
            </div>
        </nav>
    );
}