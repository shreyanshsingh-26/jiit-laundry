'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Shirt } from 'lucide-react';

const BUBBLES = [
    { left: '14%', bottom: '18%', size: 'w-5 h-5', delay: '0s', duration: '2.2s' },
    { left: '26%', bottom: '10%', size: 'w-3.5 h-3.5', delay: '0.35s', duration: '2.6s' },
    { left: '38%', bottom: '22%', size: 'w-6 h-6', delay: '0.15s', duration: '2.4s' },
    { left: '62%', bottom: '16%', size: 'w-4 h-4', delay: '0.25s', duration: '2.3s' },
    { left: '74%', bottom: '12%', size: 'w-6 h-6', delay: '0.05s', duration: '2.7s' },
    { left: '84%', bottom: '24%', size: 'w-3.5 h-3.5', delay: '0.45s', duration: '2.1s' },
];

export default function AppSplash() {
    const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
    const [dismissed, setDismissed] = useState(false);
    const [fadingOut, setFadingOut] = useState(false);

    useEffect(() => {
        if (!mounted) return;
        let alreadyShown = false;
        try {
            if (sessionStorage.getItem('jiit_splash_shown') === '1') {
                alreadyShown = true;
            } else {
                sessionStorage.setItem('jiit_splash_shown', '1');
            }
        } catch {
            // ignore storage errors
        }

        if (alreadyShown) {
            const immediateTimer = setTimeout(() => setDismissed(true), 0);
            return () => clearTimeout(immediateTimer);
        }

        const fadeTimer = setTimeout(() => setFadingOut(true), 2400);
        const hideTimer = setTimeout(() => setDismissed(true), 2750);

        return () => {
            clearTimeout(fadeTimer);
            clearTimeout(hideTimer);
        };
    }, [mounted]);

    if (!mounted || dismissed) return null;

    return (
        <div
            aria-hidden="true"
            className={`fixed inset-0 z-[200] bg-[#070B0E] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-350 ${
                fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
        >
            {/* Ambient radial glow */}
            <div
                className="absolute w-72 h-72 rounded-full blur-[110px] opacity-25 pointer-events-none"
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

            {/* Washing-Drum Ring + Frosted Porthole (No duplicate logo) */}
            <div className="relative flex items-center justify-center w-32 h-32">
                {/* Outer drum ring */}
                <div className="absolute inset-0 rounded-full border-2 border-dashed border-[#2DD4BF]/50 animate-drum-spin" />
                {/* Inner water swirl arc */}
                <div className="absolute inset-2 rounded-full border-2 border-transparent border-t-[#2DD4BF] border-r-cyan-400/70 animate-drum-spin-reverse shadow-[0_0_25px_rgba(45,212,191,0.25)]" />
                {/* Frosted porthole center */}
                <div className="w-20 h-20 rounded-full glass-panel border border-[#2DD4BF]/30 flex items-center justify-center shadow-[0_0_30px_rgba(45,212,191,0.2)]">
                    <Shirt className="w-8 h-8 text-[#2DD4BF] drop-shadow-[0_0_10px_rgba(45,212,191,0.6)]" />
                </div>
            </div>

            {/* Looping JIIT LAUNDRY Text Board */}
            <div className="mt-7 w-56 overflow-hidden rounded-full border border-[#2DD4BF]/30 bg-white/[0.04] backdrop-blur-md py-1.5 shadow-[0_0_20px_rgba(45,212,191,0.12)]">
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