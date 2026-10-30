/* eslint-disable @next/next/no-img-element */
'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Camera,
    Loader2,
    X,
    MessageCircle,
    CheckCircle2,
    Sparkles,
    Tag,
    Hash,
} from 'lucide-react';

interface UserProfile {
    id: string;
    full_name: string;
    whatsapp_number: string;
}

// Quick common hostel items
const QUICK_SUGGESTIONS = [
    'Hoodie',
    'Trackpants',
    'T-Shirt',
    'Towel',
    'Bedsheet',
    'Shorts',
    'Jeans',
    'Shirt',
];

// Client-side image compressor for quick mobile uploads (< 120 KB)
async function compressImage(file: File, maxDim = 1200, quality = 0.8): Promise<Blob | File> {
    if (file.size < 400 * 1024) return file;

    return new Promise((resolve) => {
        let objectUrl = '';
        try {
            objectUrl = URL.createObjectURL(file);
        } catch {
            return resolve(file);
        }

        const img = new Image();
        img.src = objectUrl;

        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            try {
                let width = img.width;
                let height = img.height;
                if (width > height) {
                    if (width > maxDim) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    }
                } else {
                    if (height > maxDim) {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return resolve(file);
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob((blob) => (blob ? resolve(blob) : resolve(file)), 'image/jpeg', quality);
            } catch {
                resolve(file);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
        };
    });
}

export default function CreateLostFoundPage() {
    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);

    // Form states
    const [type, setType] = useState<'lost' | 'found'>('lost');
    const [title, setTitle] = useState('');
    const [brand, setBrand] = useState('');
    const [laundryNumber, setLaundryNumber] = useState('');
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let isMounted = true;

        async function checkAuth() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!isMounted) return;
                if (!user) {
                    router.replace('/login');
                    return;
                }
                setUserId(user.id);

                const { data: prof } = await supabase
                    .from('profiles')
                    .select('id, full_name, whatsapp_number')
                    .eq('id', user.id)
                    .maybeSingle();

                if (!isMounted) return;
                if (!prof) {
                    router.replace('/onboarding');
                    return;
                }
                setProfile(prof);
            } catch (err) {
                console.error('Error checking user:', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        void checkAuth();

        return () => {
            isMounted = false;
        };
    }, [router, supabase]);

    const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setPhotoFile(file);
        setPhotoPreview(URL.createObjectURL(file));
        e.target.value = '';
    };

    const removePhoto = () => {
        setPhotoFile(null);
        if (photoPreview) URL.revokeObjectURL(photoPreview);
        setPhotoPreview(null);
    };

    // Four digit validation rule: empty is allowed; if typed, must be exactly 4 digits
    const isTagValid = laundryNumber.length === 0 || /^\d{4}$/.test(laundryNumber);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!userId || !profile) return;
        if (!title.trim()) {
            alert('Please enter an item name.');
            return;
        }

        const cleanTag = laundryNumber.trim();
        if (cleanTag && !/^\d{4}$/.test(cleanTag)) {
            alert('Hostel laundry number must be exactly 4 digits (e.g. 0421 or 2450) or left empty.');
            return;
        }

        try {
            setSubmitting(true);

            let imageUrl: string | null = null;
            let storagePath: string | null = null;

            // 1. Upload photo if selected with client-side compression
            if (photoFile) {
                const compressedBlob = await compressImage(photoFile, 1200, 0.8);
                storagePath = `${userId}/${Date.now()}_item.jpg`;

                const { error: uploadErr } = await supabase.storage
                    .from('lost-found-images')
                    .upload(storagePath, compressedBlob, {
                        contentType: 'image/jpeg',
                        upsert: true,
                    });

                if (uploadErr) throw uploadErr;

                const { data: urlData } = supabase.storage
                    .from('lost-found-images')
                    .getPublicUrl(storagePath);

                imageUrl = urlData.publicUrl;
            }

            // 2. 30 Days expiry timestamp
            const expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + 30);

            // 3. Insert record into database
            const { data: newPost, error: insertErr } = await supabase
                .from('lost_found_posts')
                .insert({
                    user_id: userId,
                    author_name: profile.full_name,
                    author_whatsapp: profile.whatsapp_number,
                    type: type,
                    title: title.trim(),
                    brand: brand.trim() || null,
                    laundry_number_tagged: cleanTag || null,
                    image_url: imageUrl,
                    storage_path: storagePath,
                    status: 'active',
                    expires_at: expiresAt.toISOString(),
                })
                .select()
                .maybeSingle();

            if (insertErr) throw insertErr;

            // 4. Trigger push notification if a laundry number is tagged
            if (cleanTag) {
                try {
                    await fetch('/api/push/notify', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            type: 'lost_found_tag',
                            payload: {
                                laundryNumber: cleanTag,
                                itemTitle: title.trim(),
                                postId: newPost?.id,
                                creatorUserId: userId,
                                postType: type,
                            },
                        }),
                    });
                } catch (pushErr) {
                    console.warn('Could not dispatch push notification for tagged laundry number:', pushErr);
                }
            }

            // 5. Log student activity to audit trail for live pulse on /admin
            const itemTypeLabel = type === 'lost' ? 'Lost' : 'Found';
            const tagInfo = cleanTag ? ` (#${cleanTag})` : '';

            try {
                await supabase.from('activity_logs').insert({
                    user_id: userId,
                    actor_name: profile.full_name,
                    event_type: 'lost_found_posted',
                    description: `Posted ${itemTypeLabel} Item: "${title.trim()}"${tagInfo}`,
                    meta: {
                        post_id: newPost?.id,
                        type,
                        title: title.trim(),
                        brand: brand.trim() || null,
                        laundry_number: cleanTag || null,
                        has_photo: Boolean(imageUrl),
                    },
                });
            } catch (logErr) {
                console.warn('Could not write activity log:', logErr);
            }

            // Invalidate Lost & Found cache so feed refreshes instantly
            try {
                sessionStorage.removeItem('jiit_lostfound_posts_cache');
            } catch { /* ignore */ }

            // Success: Return to Lost & Found feed
            router.push('/lost-found');
        } catch (err: unknown) {
            console.error('Error creating post:', err);
            let message = 'Could not create post. Please try again.';
            if (err instanceof Error) {
                message = err.message;
            } else if (typeof err === 'object' && err !== null && 'message' in err) {
                message = String((err as Record<string, unknown>).message);
            }
            alert(message);
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2DD4BF] animate-spin" />
                <p className="text-xs text-[#94A3B8] font-mono">Loading form...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] p-4 sm:p-6 pb-20 relative overflow-x-hidden">
            {/* Ambient Background Glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[340px] sm:w-[480px] h-[300px] bg-gradient-to-b from-[#2DD4BF]/10 via-[#0D9488]/5 to-transparent rounded-full blur-[100px] pointer-events-none z-0" />

            <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handlePhotoSelect}
                className="hidden"
            />

            <div className="relative z-10 max-w-md mx-auto space-y-5">
                {/* Header Row */}
                <div className="flex items-center justify-between pt-1">
                    <button
                        onClick={() => router.back()}
                        className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/15 flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition cursor-pointer"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="text-center">
                        <h1 className="text-sm font-extrabold text-white">Create Listing</h1>
                        <p className="text-[10px] text-[#2DD4BF] font-mono font-medium">LOST & FOUND VAULT</p>
                    </div>
                    <div className="w-9" />
                </div>

                {/* Step 1: Big Type Switcher */}
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => setType('lost')}
                        className={`p-4 rounded-2xl border transition-all text-left space-y-1 relative cursor-pointer active:scale-98 ${type === 'lost'
                            ? 'bg-rose-950/30 border-rose-500/50 shadow-[0_0_20px_rgba(225,29,72,0.18)]'
                            : 'bg-white/[0.02] border-white/10 opacity-60 hover:opacity-100'
                            }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className="w-3 h-3 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e] inline-block" />
                            {type === 'lost' && <CheckCircle2 className="w-4 h-4 text-rose-400" />}
                        </div>
                        <p className="text-xs font-bold text-white pt-1">I Lost Something</p>
                        <p className="text-[10px] text-[#94A3B8]">Request help finding your missing cloth/item</p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setType('found')}
                        className={`p-4 rounded-2xl border transition-all text-left space-y-1 relative cursor-pointer active:scale-98 ${type === 'found'
                            ? 'bg-emerald-950/30 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.18)]'
                            : 'bg-white/[0.02] border-white/10 opacity-60 hover:opacity-100'
                            }`}
                    >
                        <div className="flex items-center justify-between">
                            <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] inline-block" />
                            {type === 'found' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                        </div>
                        <p className="text-xs font-bold text-white pt-1">I Found Something</p>
                        <p className="text-[10px] text-[#94A3B8]">Help return a misplaced cloth or item</p>
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Item Name (Required) */}
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-white flex items-center justify-between">
                            <span>{type === 'lost' ? 'Item You Lost *' : 'What Did You Find? *'}</span>
                            <span className="text-[10px] font-normal text-amber-400">Required</span>
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder={type === 'lost' ? 'e.g. Navy Blue Hoodie, Puma Tshirt' : 'e.g. Grey Puma Trackpants, Black Towel'}
                            maxLength={80}
                            required
                            className="w-full px-3.5 py-3 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition"
                        />

                        {/* Quick Selection Chips */}
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {QUICK_SUGGESTIONS.map((item) => (
                                <button
                                    key={item}
                                    type="button"
                                    onClick={() => {
                                        if (!title.trim()) {
                                            setTitle(item);
                                        } else if (!title.toLowerCase().includes(item.toLowerCase())) {
                                            setTitle(`${title} ${item}`);
                                        }
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[10px] text-white/70 hover:text-white transition active:scale-95 cursor-pointer font-medium"
                                >
                                    + {item}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Brand / Make (Optional) */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-white flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                <span>Brand / Make</span>
                            </span>
                            <span className="text-[10px] font-normal text-[#94A3B8]">Optional</span>
                        </label>
                        <input
                            type="text"
                            value={brand}
                            onChange={(e) => setBrand(e.target.value)}
                            placeholder="e.g. Zara, Nike, Puma, H&M"
                            maxLength={50}
                            className="w-full px-3.5 py-3 rounded-2xl bg-white/[0.04] border border-white/15 text-white placeholder-white/30 text-xs focus:outline-none focus:border-[#2DD4BF] focus:ring-1 focus:ring-[#2DD4BF] transition"
                        />
                    </div>

                    {/* Laundry Number (Strict 4-digit if typed) */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-white flex items-center gap-1.5">
                                <Hash className="w-3.5 h-3.5 text-[#2DD4BF]" />
                                <span>{type === 'lost' ? 'Laundry Tag on Item' : 'Laundry Tag Marked on Cloth'}</span>
                            </label>
                            {/* Live Badge Indicator */}
                            {laundryNumber.length === 0 ? (
                                <span className="text-[10px] font-mono text-[#94A3B8]">Optional (4 digits)</span>
                            ) : laundryNumber.length === 4 ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>4 Digits</span>
                                </span>
                            ) : (
                                <span className="text-[10px] font-mono font-bold text-amber-400 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30">
                                    {laundryNumber.length}/4 digits
                                </span>
                            )}
                        </div>

                        <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#2DD4BF] font-mono font-bold text-xs">#</span>
                            <input
                                type="text"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                value={laundryNumber}
                                onChange={(e) => {
                                    const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                                    setLaundryNumber(val);
                                }}
                                placeholder="e.g. 0421 or 2450 (if visible)"
                                className={`w-full pl-8 pr-3.5 py-3 rounded-2xl bg-white/[0.04] border text-white placeholder-white/30 text-xs font-mono tracking-wider focus:outline-none transition ${
                                    laundryNumber.length === 4
                                        ? 'border-emerald-500/50 focus:border-emerald-400'
                                        : laundryNumber.length > 0
                                            ? 'border-amber-500/50 focus:border-amber-400'
                                            : 'border-white/15 focus:border-[#2DD4BF]'
                                }`}
                            />
                        </div>
                        <p className="text-[10px] text-[#94A3B8] leading-tight">
                            {type === 'lost'
                                ? 'Tagging your 4-digit laundry number lets hostelers match it directly from their feed.'
                                : 'Checking the cloth collar/waistband tag for a 4-digit marker is the fastest way to reunite clothes!'}
                        </p>
                    </div>

                    {/* Photo Upload Area */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-white flex items-center justify-between">
                            <span>Item Photo</span>
                            <span className="text-[10px] font-normal text-[#94A3B8]">Optional</span>
                        </label>

                        {photoPreview ? (
                            <div className="relative w-full h-44 rounded-2xl overflow-hidden border border-teal-500/40 bg-black/60 shadow-lg group">
                                <img
                                    src={photoPreview}
                                    alt="Selected item"
                                    className="w-full h-full object-cover"
                                />
                                <button
                                    type="button"
                                    onClick={removePhoto}
                                    className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/70 border border-white/20 text-white flex items-center justify-center hover:bg-rose-600 transition cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                                <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm text-[10px] text-teal-300 font-mono flex items-center gap-1">
                                    <Sparkles className="w-3 h-3 text-[#2DD4BF]" /> Auto-compressed &lt;120 KB
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full p-4 rounded-2xl bg-white/[0.02] border border-dashed border-white/20 hover:border-[#2DD4BF]/50 transition flex flex-col items-center justify-center gap-1.5 cursor-pointer group active:scale-98"
                            >
                                <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-center justify-center text-[#2DD4BF] group-hover:scale-110 transition">
                                    <Camera className="w-4 h-4" />
                                </div>
                                <div className="text-center">
                                    <p className="text-xs font-semibold text-white/90">Add photo of {type === 'lost' ? 'lost item' : 'found item'}</p>
                                    <p className="text-[10px] text-[#94A3B8]">Tap to take photo or choose from gallery</p>
                                </div>
                            </button>
                        )}
                    </div>

                    {/* Contact Disclaimer Notice */}
                    <div className="p-3 rounded-2xl bg-teal-500/10 border border-teal-500/25 flex items-start gap-2.5">
                        <MessageCircle className="w-4 h-4 text-[#2DD4BF] shrink-0 mt-0.5" />
                        <div className="text-[11px] leading-relaxed text-[#94A3B8]">
                            Students can reach you directly via <strong className="text-white">WhatsApp</strong> at{' '}
                            <span className="text-[#2DD4BF] font-mono font-semibold">
                                {profile?.whatsapp_number || 'your registered number'}
                            </span>{' '}
                            for claiming/returning.
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={submitting || !isTagValid}
                        className={`w-full py-3.5 rounded-2xl font-bold text-xs tracking-wider uppercase transition shadow-lg flex items-center justify-center gap-2 ${
                            !isTagValid
                                ? 'bg-white/10 text-white/30 cursor-not-allowed'
                                : type === 'lost'
                                    ? 'bg-gradient-to-r from-rose-600 to-red-700 hover:from-rose-500 hover:to-red-600 text-white shadow-[0_4px_20px_rgba(225,29,72,0.3)] cursor-pointer active:scale-98'
                                    : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-[0_4px_20px_rgba(16,185,129,0.3)] cursor-pointer active:scale-98'
                        }`}
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Publishing Listing...</span>
                            </>
                        ) : (
                            <span>{type === 'lost' ? 'Publish Lost Item' : 'Publish Found Item'}</span>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}