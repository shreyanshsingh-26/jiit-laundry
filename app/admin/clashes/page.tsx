'use client';
import { AlertTriangle, Construction } from 'lucide-react';

export default function CardClashesPage() {
    return (
        <div className="space-y-6">
            <div className="pb-2 border-b border-white/10">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-400" />
                    Card Clash Resolver
                </h1>
                <p className="text-xs text-[#94A3B8] font-mono mt-0.5">DUPLICATE LAUNDRY NUMBER DETECTION</p>
            </div>
            <div className="rounded-3xl p-12 bg-[#090E13] border border-rose-500/20 flex flex-col items-center justify-center text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                    <Construction className="w-7 h-7" />
                </div>
                <div>
                    <h2 className="text-base font-bold text-white">Coming Soon</h2>
                    <p className="text-xs text-[#94A3B8] mt-1 max-w-xs">
                        Auto-flags when the same laundry number is claimed by 2+ students, with side-by-side card photo comparison.
                    </p>
                </div>
            </div>
        </div>
    );
}