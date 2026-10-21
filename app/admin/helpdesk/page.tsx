'use client';
import { ShieldAlert, Construction } from 'lucide-react';

export default function HelpdeskPage() {
    return (
        <div className="space-y-6">
            <div className="pb-2 border-b border-white/10">
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-amber-400" />
                    Mod & Helpdesk
                </h1>
                <p className="text-xs text-[#94A3B8] font-mono mt-0.5">NOTICES · REPORTS · LOST & FOUND MODERATION</p>
            </div>
            <div className="rounded-3xl p-12 bg-[#090E13] border border-amber-500/20 flex flex-col items-center justify-center text-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Construction className="w-7 h-7" />
                </div>
                <div>
                    <h2 className="text-base font-bold text-white">Coming Soon</h2>
                    <p className="text-xs text-[#94A3B8] mt-1 max-w-xs">
                        Broadcast notices, manage student grievance reports with status controls, and moderate Lost & Found board.
                    </p>
                </div>
            </div>
        </div>
    );
}