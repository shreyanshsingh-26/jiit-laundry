/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import {
    X,
    Share,
    PlusSquare,
    Download,
    CheckCircle2,
    ShieldCheck,
    Zap,
    HardDrive,
    Layers,
    Eye,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorStandalone extends Navigator {
    standalone?: boolean;
}

interface PwaInstallPromptProps {
    forceOpen?: boolean;
    onCloseForce?: () => void;
}

// Extend window to hold early-captured install prompt
declare global {
    interface Window {
        __deferredInstallPrompt: BeforeInstallPromptEvent | null;
    }
}

// React 19 safe browser checks
function subscribeNoop() {
    return () => { };
}

function getIsStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as NavigatorStandalone).standalone)
    );
}

function getIsIos(): boolean {
    if (typeof window === 'undefined') return false;
    return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
}

export default function PwaInstallPrompt({
    forceOpen = false,
    onCloseForce,
}: PwaInstallPromptProps) {
    const pathname = usePathname();
    const isLoginPage = pathname === '/login';
    const isStandalone = useSyncExternalStore(subscribeNoop, getIsStandalone, () => false);
    const systemIsIos = useSyncExternalStore(subscribeNoop, getIsIos, () => false);

    // Initialized directly from global cache to satisfy React 19 ESLint rules
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
        if (typeof window !== 'undefined' && window.__deferredInstallPrompt) {
            return window.__deferredInstallPrompt;
        }
        return null;
    });

    const [showBanner, setShowBanner] = useState(false);
    const [internalModalOpen, setInternalModalOpen] = useState(false);
    const [installedSuccess, setInstalledSuccess] = useState(false);

    // Desktop tester preview toggle
    const [previewIosMode, setPreviewIosMode] = useState(false);
    const [showManualTip, setShowManualTip] = useState(false);

    // Derived states
    const isModalOpen = forceOpen || internalModalOpen;
    const showIosView = systemIsIos || previewIosMode;

    // 1-Day Auto-Snooze on Close or Dismissal
    const handleCloseWithSnooze = () => {
        const oneDayFromNow = Date.now() + 24 * 60 * 60 * 1000;
        localStorage.setItem('pwa_prompt_dismissed_until', oneDayFromNow.toString());
        setInternalModalOpen(false);
        setPreviewIosMode(false);
        setShowManualTip(false);
        setShowBanner(false);
        if (onCloseForce) {
            onCloseForce();
        }
    };

    useEffect(() => {
        if (isStandalone) return;

        // Listen for beforeinstallprompt event asynchronously
        const handleBeforeInstall = (e: Event) => {
            e.preventDefault();
            window.__deferredInstallPrompt = e as BeforeInstallPromptEvent;
            setDeferredPrompt(e as BeforeInstallPromptEvent);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstall);

        // Show banner after 2.5s if not snoozed
        const dismissedUntil = localStorage.getItem('pwa_prompt_dismissed_until');
        const now = Date.now();

        let timer: ReturnType<typeof setTimeout> | undefined;
        if (!dismissedUntil || now > parseInt(dismissedUntil, 10)) {
            timer = setTimeout(() => {
                setShowBanner(true);
            }, 1000);
        }

        return () => {
            if (timer) clearTimeout(timer);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
        };
    }, [isStandalone]);

    // One-Click Native Install
    const handleOneClickInstall = async () => {
        const promptToUse =
            deferredPrompt ||
            (typeof window !== 'undefined' ? window.__deferredInstallPrompt : null);

        if (promptToUse) {
            try {
                await promptToUse.prompt();
                const { outcome } = await promptToUse.userChoice;
                if (outcome === 'accepted') {
                    setInstalledSuccess(true);
                    // Permanently snooze after install
                    localStorage.setItem(
                        'pwa_prompt_dismissed_until',
                        (Date.now() + 365 * 24 * 60 * 60 * 1000).toString()
                    );
                    setTimeout(() => {
                        handleCloseWithSnooze();
                    }, 1600);
                }
            } catch (err) {
                console.error('Install prompt error:', err);
            } finally {
                setDeferredPrompt(null);
                if (typeof window !== 'undefined') {
                    window.__deferredInstallPrompt = null;
                }
            }
        } else if (!showIosView) {
            setShowManualTip(true);
        }
    };

    // Once installed in Standalone mode, destroy from DOM
    if (isStandalone) return null;

    return (
        <>
            {/* FLOATING NEON BOTTOM BANNER (hidden on /login) */}
            {showBanner && !isModalOpen && !isLoginPage && (
                <div className="fixed bottom-24 left-4 right-4 z-40 max-w-md mx-auto animate-in fade-in slide-in-from-bottom-5 duration-300">
                    <div className="relative rounded-2xl p-3 bg-[#090D11]/95 backdrop-blur-2xl border border-teal-500/35 shadow-[0_15px_40px_rgba(0,0,0,0.8),0_0_25px_rgba(45,212,191,0.2)] flex items-center justify-between gap-2.5 overflow-hidden">
                        {/* Razor Neon Line */}
                        <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent pointer-events-none" />

                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative w-10 h-10 rounded-xl overflow-hidden p-0.5 border border-[#2DD4BF]/40 bg-[#070B0E] shrink-0 flex items-center justify-center shadow-[0_0_12px_rgba(45,212,191,0.2)]">
                                <img src="/logo.png" alt="App Logo" className="w-full h-full object-cover rounded-[9px]" />
                                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#2DD4BF] ring-2 ring-[#090D11] animate-pulse" />
                            </div>
                            <div className="leading-tight">
                                <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-semibold text-[#94A3B8]">Install</span>
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase bg-teal-500/15 text-[#2DD4BF] border border-teal-500/30">
                                        PWA
                                    </span>
                                </div>
                                <h4 className="text-[13px] font-extrabold text-white mt-0.5">JIIT Laundry</h4>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                onClick={() => setInternalModalOpen(true)}
                                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-[#070B0E] font-black text-xs transition active:scale-95 shadow-[0_0_15px_rgba(45,212,191,0.35)] flex items-center gap-1 cursor-pointer"
                            >
                                <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                                Install
                            </button>
                            <button
                                onClick={handleCloseWithSnooze}
                                aria-label="Dismiss banner"
                                className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* HIGH-TECH INSTALL MODAL */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="w-full max-w-sm rounded-3xl p-5 sm:p-6 bg-[#090D11]/95 backdrop-blur-2xl border border-teal-500/35 shadow-[0_25px_60px_rgba(0,0,0,0.95),0_0_40px_rgba(45,212,191,0.18)] relative overflow-hidden space-y-4 animate-in zoom-in-95 duration-200">
                        {/* Ambient Neon Backlights */}
                        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent pointer-events-none" />
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-20 bg-[#2DD4BF]/15 rounded-full blur-2xl pointer-events-none" />

                        {/* Top App Identity */}
                        <div className="flex items-start justify-between relative z-10">
                            <div className="flex items-center gap-3">
                                <div className="relative w-12 h-12 rounded-2xl overflow-hidden p-0.5 border border-teal-500/40 bg-[#070B0E] shadow-[0_0_20px_rgba(45,212,191,0.25)] flex items-center justify-center">
                                    <img src="/logo.png" alt="App Logo" className="w-full h-full object-cover rounded-[13px]" />
                                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#090D11] animate-pulse" />
                                </div>
                                <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5">
                                        <h3 className="text-base font-extrabold text-white tracking-wide">JIIT Laundry</h3>
                                        <ShieldCheck className="w-4 h-4 text-[#2DD4BF]" />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="px-2 py-0.5 rounded-full bg-teal-500/15 border border-teal-500/30 text-[9px] font-mono font-bold text-[#2DD4BF] uppercase tracking-wider">
                                            Official PWA
                                        </span>
                                        {showIosView && (
                                            <span className="px-1.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-[9px] font-mono text-sky-300">
                                                iOS Safari
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={handleCloseWithSnooze}
                                aria-label="Close and snooze"
                                className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* 3-Metric Specs */}
                        <div className="grid grid-cols-3 gap-2 text-center relative z-10 pt-1">
                            <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-amber-500/20 backdrop-blur-sm space-y-0.5">
                                <Zap className="w-3.5 h-3.5 text-amber-400 mx-auto" />
                                <p className="text-[10px] text-[#94A3B8] font-mono uppercase">Speed</p>
                                <p className="text-xs font-black text-white">Instant</p>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-teal-500/20 backdrop-blur-sm space-y-0.5">
                                <HardDrive className="w-3.5 h-3.5 text-[#2DD4BF] mx-auto" />
                                <p className="text-[10px] text-[#94A3B8] font-mono uppercase">Size</p>
                                <p className="text-xs font-black text-[#2DD4BF]">&lt; 1 MB</p>
                            </div>
                            <div className="p-2.5 rounded-2xl bg-white/[0.03] border border-emerald-500/20 backdrop-blur-sm space-y-0.5">
                                <Layers className="w-3.5 h-3.5 text-emerald-400 mx-auto" />
                                <p className="text-[10px] text-[#94A3B8] font-mono uppercase">Access</p>
                                <p className="text-xs font-black text-white">Direct</p>
                            </div>
                        </div>

                        {/* Interactive Area */}
                        {installedSuccess ? (
                            <div className="py-5 text-center space-y-2 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl animate-in zoom-in-95 duration-200">
                                <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto shadow-[0_0_15px_rgba(16,185,129,0.4)]">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <h4 className="text-sm font-bold text-white">App Installed Successfully!</h4>
                                <p className="text-xs text-[#94A3B8]">App icon added to your device home screen.</p>
                            </div>
                        ) : showIosView ? (
                            /* iOS Safari Guide */
                            <div className="space-y-2.5 relative z-10">
                                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                                        <Share className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-white">Step 1: Tap Share</p>
                                        <p className="text-[11px] text-[#94A3B8]">Find the Share icon in Safari&apos;s bottom bar</p>
                                    </div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-xl bg-teal-500/15 border border-teal-500/30 text-[#2DD4BF] flex items-center justify-center shrink-0">
                                        <PlusSquare className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-white">Step 2: Add to Home Screen</p>
                                        <p className="text-[11px] text-[#94A3B8]">Scroll down and tap &quot;Add to Home Screen&quot;</p>
                                    </div>
                                </div>
                                <p className="text-[11px] text-center text-[#94A3B8]">
                                    Tip: Make sure you&apos;re in <strong className="text-sky-300">Safari</strong> if you don&apos;t see &quot;Add to Home Screen&quot;.
                                </p>
                                <button
                                    onClick={handleCloseWithSnooze}
                                    className="w-full py-3 rounded-2xl bg-white/[0.06] hover:bg-white/10 border border-white/15 text-white font-bold text-xs transition active:scale-98 cursor-pointer"
                                >
                                    Got It, Close Guide
                                </button>
                            </div>
                        ) : (
                            /* Android 1-Click Install */
                            <div className="space-y-2.5 relative z-10">
                                <button
                                    onClick={handleOneClickInstall}
                                    className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-teal-400 via-[#2DD4BF] to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-[#070B0E] font-black text-sm tracking-wide flex items-center justify-center gap-2.5 shadow-[0_0_25px_rgba(45,212,191,0.45)] hover:shadow-[0_0_35px_rgba(45,212,191,0.6)] active:scale-[0.98] transition-all cursor-pointer"
                                >
                                    <Download className="w-4 h-4 stroke-[2.8]" />
                                    <span>Install App in 1-Click</span>
                                </button>
                                {showManualTip ? (
                                    <div className="p-3 rounded-2xl bg-teal-500/10 border border-teal-500/25 text-[11px] text-[#CBD5E1] leading-relaxed">
                                        <span className="font-bold text-[#2DD4BF]">Manual Install:</span> Tap your browser menu (<strong className="text-white">⋮</strong>) → <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-center text-[#94A3B8] font-mono">
                                        Direct browser install · Zero app store clutter
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Desktop Preview Switcher */}
                        {!systemIsIos && (
                            <div className="pt-2 border-t border-white/5 flex items-center justify-center relative z-10">
                                <button
                                    onClick={() => setPreviewIosMode((prev) => !prev)}
                                    className="text-[10px] font-mono text-[#2DD4BF]/70 hover:text-[#2DD4BF] flex items-center gap-1.5 transition py-1 px-2.5 rounded-lg hover:bg-white/[0.04] cursor-pointer"
                                >
                                    <Eye className="w-3 h-3" />
                                    <span>Preview: {previewIosMode ? '1-Click (Android)' : 'iOS Safari Guide'}</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}