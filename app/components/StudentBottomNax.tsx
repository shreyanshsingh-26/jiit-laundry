'use client';

import React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FileText, Search, MessageSquare, User } from 'lucide-react';

interface TabItem {
    name: string;
    href: string;
    icon: React.ElementType;
}

const TABS: TabItem[] = [
    { name: 'Records', href: '/record', icon: FileText },
    { name: 'Lost/Found', href: '/lost-found', icon: Search },
    { name: 'Community', href: '/community', icon: MessageSquare },
    { name: 'Profile', href: '/profile', icon: User },
];

export default function StudentBottomNav() {
    const router = useRouter();
    const pathname = usePathname();

    // Find active tab index (default to 0 if unmatched)
    const activeIndex = Math.max(
        0,
        TABS.findIndex((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    );

    // 4 tabs = 25% per tab slot
    // Notch center = (activeIndex * 25%) + 12.5%
    const centerPercent = activeIndex * 25 + 12.5;

    return (
        <div className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none pb-[calc(env(safe-area-inset-bottom,0px)+12px)] px-4 flex justify-center">
            <div className="relative w-full max-w-sm pointer-events-auto select-none">

                {/* ── 1. FLOATING ACTIVE CIRCLE ── */}
                <div
                    className="absolute -top-6 w-14 h-14 rounded-full transition-all duration-300 ease-out z-20 flex items-center justify-center -translate-x-1/2"
                    style={{
                        left: `${centerPercent}%`,
                        background: 'linear-gradient(135deg, #ccff00 0%, #a3e635 100%)',
                        boxShadow: '0 0 25px rgba(163, 230, 53, 0.65), 0 4px 15px rgba(0,0,0,0.5)',
                    }}
                >
                    {React.createElement(TABS[activeIndex].icon, {
                        className: 'w-6 h-6 text-black stroke-[2.5]',
                    })}
                </div>

                {/* ── 2. SVG CURVED SCOOP NOTCH FRAME ── */}
                <div className="relative w-full h-[64px] filter drop-shadow-[0_10px_30px_rgba(0,0,0,0.8)]">
                    <svg
                        className="w-full h-full"
                        viewBox="0 0 400 64"
                        preserveAspectRatio="none"
                        fill="none"
                    >
                        {/* Define SVG gradient for borders */}
                        <defs>
                            <linearGradient id="navBorderGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="rgba(255,255,255,0.18)" />
                                <stop offset="50%" stopColor="rgba(163,230,53,0.35)" />
                                <stop offset="100%" stopColor="rgba(255,255,255,0.18)" />
                            </linearGradient>
                            <linearGradient id="navBgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stopColor="#14121F" />
                                <stop offset="100%" stopColor="#0B0A11" />
                            </linearGradient>
                        </defs>

                        {/* Dynamic Path with smooth circular notch cutout */}
                        {/* SVG width: 400. Notch center at (activeIndex * 100 + 50) */}
                        {(() => {
                            const cx = activeIndex * 100 + 50; // 50, 150, 250, 350
                            const r = 38; // notch radius width
                            const left = cx - r;
                            const right = cx + r;

                            const d = `
                                M 24 0
                                L ${left - 10} 0
                                Q ${left} 0 ${left + 4} 8
                                Q ${cx - 22} 32 ${cx} 32
                                Q ${cx + 22} 32 ${right - 4} 8
                                Q ${right} 0 ${right + 10} 0
                                L 376 0
                                Q 400 0 400 24
                                L 400 44
                                Q 400 64 376 64
                                L 24 64
                                Q 0 64 0 44
                                L 0 24
                                Q 0 0 24 0
                                Z
                            `;

                            return (
                                <>
                                    {/* Background Fill */}
                                    <path d={d} fill="url(#navBgGrad)" />
                                    {/* Glass Sheen / Border Stroke */}
                                    <path
                                        d={d}
                                        fill="none"
                                        stroke="url(#navBorderGrad)"
                                        strokeWidth="1.5"
                                    />
                                </>
                            );
                        })()}
                    </svg>

                    {/* ── 3. ICONS & LABELS ROW ── */}
                    <div className="absolute inset-0 grid grid-cols-4 items-center z-10 px-2">
                        {TABS.map((tab, idx) => {
                            const isActive = idx === activeIndex;
                            const Icon = tab.icon;

                            return (
                                <button
                                    key={tab.name}
                                    type="button"
                                    onClick={() => router.push(tab.href)}
                                    className="relative flex flex-col items-center justify-end h-full pb-2.5 outline-none cursor-pointer group select-none"
                                >
                                    {isActive ? (
                                        /* Active Label placed directly under the scooped notch */
                                        <span className="text-[11px] font-extrabold text-[#ccff00] tracking-wide animate-in fade-in duration-200">
                                            {tab.name}
                                        </span>
                                    ) : (
                                        /* Inactive Tab Icon + Subtle Hover */
                                        <div className="flex flex-col items-center gap-1 transition-transform group-active:scale-95 text-white/40 hover:text-white/80">
                                            <Icon className="w-5 h-5 transition-colors" />
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

            </div>
        </div>
    );
}