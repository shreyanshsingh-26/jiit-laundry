'use client';

import { useState, useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import PwaInstallPrompt from '@/app/components/PwaInstallPrompt';

function subscribeNoop() {
    return () => { };
}

function getIsStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
    );
}

export default function PwaHeaderButton() {
    const isStandalone = useSyncExternalStore(subscribeNoop, getIsStandalone, () => false);
    const [open, setOpen] = useState(false);

    if (isStandalone) return null;

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                title="Install JIIT Laundry App"
                aria-label="Install JIIT Laundry App"
                className="relative w-8 h-8 rounded-xl border border-emerald-400/55 bg-emerald-500/12 hover:bg-emerald-500/20 hover:border-emerald-400/75 flex items-center justify-center active:scale-95 transition cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.3)]"
                style={{ backdropFilter: 'blur(10px)' }}
            >
                <Download className="w-4 h-4 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 border border-[#070B0E] shadow-[0_0_8px_#34d399]" />
                </span>
            </button>

            <PwaInstallPrompt
                forceOpen={open}
                onCloseForce={() => setOpen(false)}
            />
        </>
    );
}