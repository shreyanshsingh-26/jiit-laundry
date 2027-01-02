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
                className="w-8 h-8 rounded-xl border border-purple-400/50 bg-purple-500/10 hover:bg-purple-500/20 hover:border-purple-400/70 flex items-center justify-center active:scale-95 transition cursor-pointer shadow-[0_0_15px_rgba(168,85,247,0.3)]"
                style={{ backdropFilter: 'blur(10px)' }}
            >
                <Download className="w-4 h-4 text-purple-400 drop-shadow-[0_0_8px_rgba(168,85,247,0.85)]" />
            </button>

            <PwaInstallPrompt
                forceOpen={open}
                onCloseForce={() => setOpen(false)}
            />
        </>
    );
}