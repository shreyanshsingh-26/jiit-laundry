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
                className="w-8 h-8 rounded-xl border border-teal-500/35 bg-teal-500/10 text-[#2DD4BF] hover:bg-teal-500/20 hover:border-teal-400/50 flex items-center justify-center active:scale-95 transition cursor-pointer shadow-[0_0_12px_rgba(45,212,191,0.18)]"
            >
                <Download className="w-4 h-4" />
            </button>

            <PwaInstallPrompt
                forceOpen={open}
                onCloseForce={() => setOpen(false)}
            />
        </>
    );
}