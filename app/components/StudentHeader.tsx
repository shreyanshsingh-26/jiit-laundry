/* eslint-disable @next/next/no-img-element */
'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Bell, Settings, WifiOff } from 'lucide-react';
import PwaHeaderButton from '@/app/components/PwaHeaderButton';

interface StudentHeaderProps {
    unreadCount: number;
    onOpenNotifications: () => void;
    isOffline?: boolean;
}

export default function StudentHeader({
    unreadCount,
    onOpenNotifications,
    isOffline = false,
}: StudentHeaderProps) {
    const router = useRouter();

    return (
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

            <div className="flex items-center gap-1.5 shrink-0">
                {isOffline && (
                    <div className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-pink-400/45 text-pink-300 text-[9px] font-mono font-bold flex items-center gap-1 animate-pulse">
                        <WifiOff className="w-2.5 h-2.5 text-pink-400" />
                        <span>Offline</span>
                    </div>
                )}

                <PwaHeaderButton />

                <button
                    onClick={() => router.push('/report')}
                    className="px-2.5 py-1.5 rounded-full border border-amber-500/30 text-amber-300 hover:text-amber-200 hover:border-amber-400/50 text-[11px] font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer shadow-sm bg-amber-500/10 backdrop-blur-md"
                >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Report</span>
                </button>

                <button
                    onClick={onOpenNotifications}
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center relative active:scale-95 transition cursor-pointer ${
                        unreadCount > 0
                            ? 'border-amber-400/50 bg-amber-500/10 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                            : 'border-white/15 bg-white/[0.06]'
                    }`}
                    style={{ backdropFilter: 'blur(10px)' }}
                    title="Open Notifications"
                >
                    <Bell
                        className={`w-4 h-4 transition ${
                            unreadCount > 0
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
    );
}