'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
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
    ambientAura: string;
}

const TAB_THEMES: Record<StudentNavTab, TabTheme> = {
    record: {
        name: 'Records',
        href: '/record',
        icon: FileText,
        textColor: 'text-lime-500',
        tileBorder: 'border-lime-500/40',
        tileBg: 'from-lime-600/25 via-lime-600/10 to-transparent',
        glowShadow: 'drop-shadow-[0_0_12px_rgba(132,204,22,0.8)]',
        indicatorBar: 'bg-gradient-to-r from-lime-500 to-emerald-600 shadow-[0_0_10px_#84cc16]',
        ambientAura: 'bg-lime-600/20',
    },
    'lost-found': {
        name: 'Lost/Found',
        href: '/lost-found',
        icon: Search,
        textColor: 'text-amber-400',
        tileBorder: 'border-amber-500/35',
        tileBg: 'from-amber-500/20 via-amber-500/5 to-transparent',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(251,191,36,0.7)]',
        indicatorBar: 'bg-gradient-to-r from-amber-400 to-orange-400 shadow-[0_0_10px_#F59E0B]',
        ambientAura: 'bg-amber-500/15',
    },
    community: {
        name: 'Community',
        href: '/community',
        icon: MessageSquare,
        textColor: 'text-rose-400',
        tileBorder: 'border-rose-500/35',
        tileBg: 'from-rose-500/20 via-rose-500/5 to-transparent',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(244,63,94,0.7)]',
        indicatorBar: 'bg-gradient-to-r from-rose-400 to-red-500 shadow-[0_0_10px_#F43F5E]',
        ambientAura: 'bg-rose-500/15',
    },
    profile: {
        name: 'Profile',
        href: '/profile',
        icon: User,
        textColor: 'text-fuchsia-400',
        tileBorder: 'border-fuchsia-500/35',
        tileBg: 'from-fuchsia-500/20 via-fuchsia-500/5 to-transparent',
        glowShadow: 'drop-shadow-[0_0_10px_rgba(232,121,249,0.7)]',
        indicatorBar: 'bg-gradient-to-r from-fuchsia-400 to-pink-500 shadow-[0_0_10px_#E879F9]',
        ambientAura: 'bg-fuchsia-500/15',
    },
};

const TAB_KEYS: StudentNavTab[] = ['record', 'lost-found', 'community', 'profile'];

export default function StudentNavbar({ activeTab }: StudentNavbarProps) {
    const router = useRouter();
    const currentTheme = TAB_THEMES[activeTab] || TAB_THEMES.record;

    return (
        <nav className="fixed bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-[390px] select-none">
            {/* Dynamic Ambient Aura */}
            <div
                className={`absolute inset-0 ${currentTheme.ambientAura} rounded-full blur-xl pointer-events-none transition-all duration-500`}
            />

            {/* Frosted Glass Capsule */}
            <div className="relative rounded-full px-2 py-2 bg-[#080D11]/90 backdrop-blur-2xl border border-white/[0.12] shadow-[0_16px_40px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.15)] flex items-center justify-around">
                {/* Razor Specular Rim */}
                <div className="absolute inset-x-10 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />

                {TAB_KEYS.map((key) => {
                    const theme = TAB_THEMES[key];
                    const Icon = theme.icon;
                    const isActive = key === activeTab;

                    return (
                        <button
                            key={key}
                            onClick={() => router.push(theme.href)}
                            className={`relative flex flex-col items-center justify-center py-2 px-3.5 sm:px-4 rounded-2xl transition-all duration-300 cursor-pointer active:scale-90 ${isActive ? theme.textColor : 'text-white/40 hover:text-white/80'
                                }`}
                        >
                            {/* Color-specific Frosted Active Tile */}
                            {isActive && (
                                <div
                                    className={`absolute inset-0 bg-gradient-to-b ${theme.tileBg} rounded-2xl border ${theme.tileBorder} shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] pointer-events-none transition-all duration-300`}
                                />
                            )}

                            <Icon
                                className={`w-5 h-5 relative z-10 transition-transform duration-300 ${isActive ? `scale-110 ${theme.textColor} ${theme.glowShadow}` : 'text-white/45'
                                    }`}
                                strokeWidth={isActive ? 2.2 : 1.8}
                            />
                            <span
                                className={`text-[10px] mt-1 relative z-10 font-semibold tracking-wide transition-colors ${isActive ? `${theme.textColor} font-bold` : 'text-white/45'
                                    }`}
                            >
                                {theme.name}
                            </span>

                            {/* Color-specific Luminous Indicator Bar */}
                            {isActive && (
                                <div
                                    className={`absolute -bottom-1 w-4 h-[2.5px] rounded-full ${theme.indicatorBar} transition-all duration-300`}
                                />
                            )}
                        </button>
                    );
                })}
            </div>
        </nav>
    );
}