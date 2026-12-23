'use client';

import { Shirt } from 'lucide-react';

const BUBBLES = [
    { left: '16%', bottom: '18%', size: 'w-4 h-4', delay: '0s', duration: '2.2s' },
    { left: '28%', bottom: '10%', size: 'w-3 h-3', delay: '0.35s', duration: '2.6s' },
    { left: '40%', bottom: '22%', size: 'w-5 h-5', delay: '0.15s', duration: '2.4s' },
    { left: '62%', bottom: '16%', size: 'w-3.5 h-3.5', delay: '0.25s', duration: '2.3s' },
    { left: '74%', bottom: '12%', size: 'w-5 h-5', delay: '0.05s', duration: '2.7s' },
    { left: '84%', bottom: '24%', size: 'w-3 h-3', delay: '0.45s', duration: '2.1s' },
];

export default function AppSplash() {
    return (
        <div className="relative min-h-[60vh] flex flex-col items-center justify-center overflow-hidden rounded-3xl">
            {/* Ambient radial glow */}
            <div
                className="absolute w-64 h-64 rounded-full blur-[100px] opacity-25 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #2DD4BF 0%, transparent 70%)' }}
            />

            {/* Floating soap bubbles */}
            {BUBBLES.map((b, idx) => (
                <div
                    key={idx}
                    className={`absolute rounded-full glass-orb animate-bubble-rise pointer-events-none ${b.size}`}
                    style={{
                        left: b.left,
                        bottom: b.bottom,
                        animationDelay: b.delay,
                        animationDuration: b.duration,
                    }}
                />
            ))}

            {/* Washing-Drum Ring + Frosted Porthole */}
            <div className="relative flex items-center justify-center w-28 h-28">
                <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#2DD4BF]/50 animate-drum-spin" />
                <div className="absolute inset-2 rounded-full border-2 border-transparent border-t-[#2DD4BF] border-r-cyan-400/70 animate-drum-spin-reverse shadow-[0_0_25px_rgba(45,212,191,0.25)]" />
                <div className="w-16 h-16 rounded-full glass-panel border border-[#2DD4BF]/30 flex items-center justify-center shadow-[0_0_30px_rgba(45,212,191,0.2)]">
                    <Shirt className="w-7 h-7 text-[#2DD4BF] drop-shadow-[0_0_10px_rgba(45,212,191,0.6)]" />
                </div>
            </div>

            {/* Looping JIIT LAUNDRY Text Board */}
            <div className="mt-6 w-52 overflow-hidden rounded-full border border-[#2DD4BF]/30 bg-white/[0.04] backdrop-blur-md py-1.5 shadow-[0_0_20px_rgba(45,212,191,0.12)]">
                <div className="animate-marquee-loop text-[11px] font-mono font-extrabold tracking-[0.22em] text-[#2DD4BF] uppercase">
                    <span className="px-3">JIIT LAUNDRY &bull;</span>
                    <span className="px-3 text-white/90">WASH &bull;</span>
                    <span className="px-3">JIIT LAUNDRY &bull;</span>
                    <span className="px-3 text-white/90">DRY &bull;</span>
                    <span className="px-3">JIIT LAUNDRY &bull;</span>
                    <span className="px-3 text-white/90">WASH &bull;</span>
                    <span className="px-3">JIIT LAUNDRY &bull;</span>
                    <span className="px-3 text-white/90">DRY &bull;</span>
                </div>
            </div>
        </div>
    );
}