/* eslint-disable @next/next/no-img-element */
'use client';

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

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
    error: {
        border: 'border-rose-400/45',
        shadow: 'shadow-[0_10px_35px_rgba(244,63,94,0.28)]',
        subtitle: 'text-rose-300/95',
    },
};

export default function AppToast({ toast, onClose }: AppToastProps) {
    if (!toast) return null;

    const style = VARIANT_STYLES[toast.variant || 'info'];

    return (
        <div
            role="status"
            aria-live="polite"
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-md px-4 py-3.5 rounded-2xl border ${style.border} bg-[#0A1016]/95 backdrop-blur-xl ${style.shadow} flex items-center gap-3 animate-in fade-in slide-in-from-top-3 duration-200`}
        >
            <img src="/logo.png" alt="Logo" className="w-8 h-8 rounded-xl shrink-0" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[13px] font-bold text-white leading-snug break-words">{toast.title}</p>
                {toast.subtitle && (
                    <p className={`text-[11px] leading-snug break-words ${style.subtitle}`}>{toast.subtitle}</p>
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

interface ToastContextValue {
    showToast: (toast: ToastData, durationMs?: number) => void;
    hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toast, setToast] = useState<ToastData | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const hideToast = useCallback(() => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        setToast(null);
    }, []);

    const showToast = useCallback((nextToast: ToastData, durationMs = 4500) => {
        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }
        setToast(nextToast);
        timerRef.current = setTimeout(() => {
            setToast(null);
            timerRef.current = null;
        }, durationMs);
    }, []);

    return (
        <ToastContext.Provider value={{ showToast, hideToast }}>
            {children}
            <AppToast toast={toast} onClose={hideToast} />
        </ToastContext.Provider>
    );
}

export function useToast(): ToastContextValue {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        return {
            showToast: () => {},
            hideToast: () => {},
        };
    }
    return ctx;
}