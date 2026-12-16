/* eslint-disable @next/next/no-img-element */
'use client';

import { X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning';

export interface ToastData {
    title: string;
    subtitle?: string;
    variant?: ToastVariant;
}

interface AppToastProps {
    toast: ToastData | null;
    onClose?: () => void;
}

const VARIANT_STYLES: Record<ToastVariant, { border: string; shadow: string; subtitle: string }> = {
    info: {
        border: 'border-cyan-400/45',
        shadow: 'shadow-[0_10px_35px_rgba(6,182,212,0.28)]',
        subtitle: 'text-cyan-300/95',
    },
    success: {
        border: 'border-emerald-400/45',
        shadow: 'shadow-[0_10px_35px_rgba(16,185,129,0.28)]',
        subtitle: 'text-emerald-300/95',
    },
    warning: {
        border: 'border-amber-400/45',
        shadow: 'shadow-[0_10px_35px_rgba(245,158,11,0.25)]',
        subtitle: 'text-amber-300/95',
    },
};

export default function AppToast({ toast, onClose }: AppToastProps) {
    if (!toast) return null;

    const style = VARIANT_STYLES[toast.variant || 'info'];

    return (
        <div
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md px-4 py-3.5 rounded-2xl border ${style.border} bg-[#0A1016]/95 backdrop-blur-xl ${style.shadow} flex items-center gap-3 animate-in fade-in slide-in-from-top-3 duration-200`}
        >
            <img src="/logo.png" alt="Logo" className="w-8 h-8 rounded-xl shrink-0" />
            <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-white truncate">{toast.title}</p>
                {toast.subtitle && (
                    <p className={`text-[11px] truncate ${style.subtitle}`}>{toast.subtitle}</p>
                )}
            </div>
            {onClose && (
                <button
                    type="button"
                    onClick={onClose}
                    className="p-1 rounded-lg text-white/50 hover:text-white transition cursor-pointer shrink-0"
                    aria-label="Dismiss notification"
                >
                    <X className="w-4 h-4" />
                </button>
            )}
        </div>
    );
}