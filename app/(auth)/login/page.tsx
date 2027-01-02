'use client';

import { useState, useEffect, useSyncExternalStore, Suspense } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import PwaInstallPrompt from '@/app/components/PwaInstallPrompt';
import {
  ShieldCheck,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Building2,
  CheckCircle2,
  ArrowRight,
  Shirt,
  BellRing,
  Camera,
  Tag,
  Download,
} from 'lucide-react';

const SLIDES = [
  {
    Icon: Shirt,
    badge: 'Campus Laundry',
    title: 'Smart Hostel Laundry',
    description: 'Check live counter hours, skip basement queues, and carry your digital laundry card anywhere.',
    highlight: 'Offline-ready digital card',
    aura: 'bg-[#2DD4BF]/25',
    ringOuter: 'border-[#2DD4BF]/35',
    iconBox: 'border-[#2DD4BF]/55 bg-teal-500/15 shadow-[0_0_25px_rgba(45,212,191,0.35)]',
    iconColor: 'text-[#2DD4BF]',
    dotColor: 'bg-[#2DD4BF]',
    badgeText: 'text-[#2DD4BF] border-[#2DD4BF]/35 bg-teal-500/10',
    pillStyle: 'text-[#2DD4BF] border-teal-500/30 bg-teal-500/10',
  },
  {
    Icon: BellRing,
    badge: '10 AM & 3 PM Alerts',
    title: 'Lockscreen Reminders',
    description: 'Get morning cycle alerts at 10 AM and a 1-hour heads-up at 3 PM before the 4:00 PM counter opens.',
    highlight: 'Never miss your laundry day',
    aura: 'bg-amber-400/25',
    ringOuter: 'border-amber-400/35',
    iconBox: 'border-amber-400/55 bg-amber-500/15 shadow-[0_0_25px_rgba(245,158,11,0.35)]',
    iconColor: 'text-amber-300',
    dotColor: 'bg-amber-400',
    badgeText: 'text-amber-300 border-amber-400/35 bg-amber-500/10',
    pillStyle: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  },
  {
    Icon: Camera,
    badge: '14-Day Slip Vault',
    title: 'Digital Slip Records',
    description: 'Snap your book slip before drop-off and zoom in anytime to verify returned clothes at the counter.',
    highlight: 'Auto-saved for 14 days',
    aura: 'bg-sky-400/25',
    ringOuter: 'border-sky-400/35',
    iconBox: 'border-sky-400/55 bg-sky-500/15 shadow-[0_0_25px_rgba(56,189,248,0.35)]',
    iconColor: 'text-sky-300',
    dotColor: 'bg-sky-400',
    badgeText: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
    pillStyle: 'text-sky-300 border-sky-400/30 bg-sky-500/10',
  },
  {
    Icon: Tag,
    badge: 'Smart Tag Matching',
    title: 'Lost & Found Clothing',
    description: 'Spotted a misplaced cloth with a laundry tag? Post the tag number to alert the owner instantly.',
    highlight: '1-tap WhatsApp connect',
    aura: 'bg-rose-400/25',
    ringOuter: 'border-rose-400/35',
    iconBox: 'border-rose-400/55 bg-rose-500/15 shadow-[0_0_25px_rgba(244,63,94,0.35)]',
    iconColor: 'text-rose-300',
    dotColor: 'bg-rose-400',
    badgeText: 'text-rose-300 border-rose-400/35 bg-rose-500/10',
    pillStyle: 'text-rose-300 border-rose-400/30 bg-rose-500/10',
  },
];

function LoginContent() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const isStandalone = useSyncExternalStore(
    () => () => { },
    () =>
      typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)),
    () => false
  );
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');

  // Smooth auto-slide every 4 seconds (resets on swipe/tap)
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentSlide((prev) => (prev + 1) % SLIDES.length);
    }, 4000);
    return () => clearTimeout(timer);
  }, [currentSlide]);

  // Touch swipe gestures
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartX - touchEndX;
    if (diff > 45) {
      setCurrentSlide((prev) => (prev + 1) % SLIDES.length);
    } else if (diff < -45) {
      setCurrentSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
    }
    setTouchStartX(null);
  };

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setLoginError(null);

      const supabase = createClient();
      const redirectUrl = `${window.location.origin}/auth/callback`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (err: unknown) {
      console.error('Login error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Login failed. Please check network.';
      setLoginError(errorMessage);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#070B0E] text-[#F8FAFC] flex flex-col justify-between px-4 py-3 sm:p-6 relative overflow-hidden">

      {/* Background Ambient Glows */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[460px] h-[400px] bg-gradient-to-tr from-[#2DD4BF]/20 via-[#0D9488]/15 to-transparent rounded-full blur-[70px] sm:blur-[90px] pointer-events-none z-0" />
      <div className="absolute top-0 right-0 w-60 h-60 bg-[#2DD4BF]/10 rounded-full blur-[80px] pointer-events-none z-0" />
      <div className="absolute bottom-0 left-0 w-60 h-60 bg-[#0D9488]/15 rounded-full blur-[80px] pointer-events-none z-0" />

      {/* Top Header */}
      <header className="relative z-20 flex items-center justify-between max-w-md w-full mx-auto pt-1">
        <div className="flex items-center gap-3">
          <div className="relative w-10 h-10 rounded-2xl overflow-hidden glass-panel flex items-center justify-center p-0.5 border border-white/20 shadow-md shadow-[#2DD4BF]/15">
            <Image src="/logo.png" alt="JIIT Laundry Logo" fill className="object-cover rounded-[14px]" priority />
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-wide text-white drop-shadow-sm">
              JIIT Laundry
            </h1>
            <p className="text-[10px] text-[#2DD4BF] font-mono tracking-wider font-semibold">CAMPUS PWA</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full glass-pill text-[#2DD4BF] shadow-sm">
          <Building2 className="w-3.5 h-3.5 text-[#2DD4BF]" />
          <span>Hostel {new Date().getFullYear()}</span>
        </div>
      </header>

      {/* Central Glass Card */}
      <main className="relative z-20 max-w-md w-full mx-auto py-1 space-y-2.5">

        {/* Inline PWA Install Banner (between header & carousel) */}
        {!isStandalone && (
          <div className="relative rounded-2xl p-2.5 bg-[#090D11]/90 border border-teal-500/30 shadow-[0_0_20px_rgba(45,212,191,0.12)] flex items-center justify-between gap-2.5 overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#2DD4BF] to-transparent pointer-events-none" />
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl overflow-hidden p-0.5 border border-[#2DD4BF]/40 bg-[#070B0E] shrink-0">
                <Image src="/logo.png" alt="JIIT Laundry" width={36} height={36} className="w-full h-full object-cover rounded-[8px]" />
              </div>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#94A3B8]">Install</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase bg-teal-500/15 text-[#2DD4BF] border border-teal-500/30">
                    PWA
                  </span>
                </div>
                <p className="text-[13px] font-extrabold text-white mt-0.5">JIIT Laundry</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowInstallModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-[#070B0E] font-black text-xs transition active:scale-95 shadow-[0_0_12px_rgba(45,212,191,0.3)] flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              Install
            </button>
          </div>
        )}

        {/* Inline Error Notification */}
        {(errorParam === 'domain_restricted' || loginError) && (
          <div className="w-full animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="rounded-2xl p-3.5 border border-red-500/60 bg-red-950/40 backdrop-blur-2xl flex items-start gap-3 shadow-[0_0_20px_rgba(239,68,68,0.35),0_0_60px_rgba(239,68,68,0.15),inset_0_1px_0_rgba(255,255,255,0.05)]">
              <div className="w-8 h-8 rounded-xl bg-red-500/20 border border-red-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="w-4 h-4 text-red-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-xs text-white flex items-center gap-1.5">
                  🚫 College ID Required
                </p>
                <p className="text-[11px] text-red-300/90 mt-0.5 leading-relaxed">
                  Use your <span className="font-mono font-semibold text-white">@mail.jiit.ac.in</span> GSuite ID. Personal Gmail accounts are blocked.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Master Frosted Glass Card */}
        <div className="glass-panel rounded-3xl p-4 sm:p-6 relative overflow-hidden transition-all duration-300 shadow-2xl border border-white/15">

          {/* Internal Specular Glass Highlight */}
          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />

          {/* Carousel Slide Content (Smooth Horizontal Track) */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="overflow-hidden cursor-grab active:cursor-grabbing"
          >
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${currentSlide * 100}%)` }}
            >
              {SLIDES.map((slide, idx) => {
                const SlideIcon = slide.Icon;
                const isActive = idx === currentSlide;
                return (
                  <div
                    key={idx}
                    className="w-full shrink-0 min-h-[185px] sm:min-h-[215px] flex flex-col items-center text-center justify-between space-y-2.5 px-1"
                  >
                    {/* Badge & Layered Icon Stage */}
                    <div className="flex flex-col items-center gap-3 pt-0.5">
                      <span className={`text-[10px] font-bold px-3 py-0.5 rounded-full border tracking-widest uppercase ${slide.badgeText}`}>
                        {slide.badge}
                      </span>

                      <div className="relative flex items-center justify-center w-20 h-20">
                        {/* Soft Radial Aura */}
                        <div className={`absolute inset-1 rounded-full blur-xl transition-opacity duration-500 ${slide.aura} ${isActive ? 'opacity-90' : 'opacity-20'}`} />
                        {/* Outer Ring */}
                        <div className={`absolute inset-0 rounded-3xl border border-dashed transition-all duration-700 ${slide.ringOuter} ${isActive ? 'rotate-6 scale-100' : 'rotate-0 scale-90'}`} />
                        {/* Inner Glass Icon Box */}
                        <div
                          className={`relative w-16 h-16 rounded-2xl backdrop-blur-xl border flex items-center justify-center transition-all duration-500 ${slide.iconBox} ${isActive ? 'scale-100 opacity-100' : 'scale-90 opacity-60'
                            }`}
                        >
                          <SlideIcon className={`w-7 h-7 ${slide.iconColor} drop-shadow-md`} />
                          <span className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ${slide.dotColor} animate-pulse border border-[#070B0E]`} />
                        </div>
                      </div>
                    </div>

                    {/* Slide Title & Text */}
                    <div className="space-y-1.5">
                      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight drop-shadow-sm">
                        {slide.title}
                      </h2>
                      <p className="text-xs text-[#94A3B8] leading-relaxed max-w-xs mx-auto font-normal">
                        {slide.description}
                      </p>
                    </div>

                    {/* Highlight Glass Capsule */}
                    <div className={`flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full border shadow-sm ${slide.pillStyle}`}>
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{slide.highlight}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Carousel Controls */}
          <div className="relative z-30 flex items-center justify-between pt-3.5 mt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                setCurrentSlide((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
              }}
              className="p-2.5 rounded-xl glass-button text-[#94A3B8] hover:text-white active:scale-95 transition-all cursor-pointer"
              aria-label="Previous Slide"
            >
              <ChevronLeft className="w-4 h-4 pointer-events-none" />
            </button>

            {/* Indicator Dots */}
            <div className="flex items-center gap-2">
              {SLIDES.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentSlide(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${idx === currentSlide
                    ? `w-7 ${s.dotColor} shadow-[0_0_12px_rgba(255,255,255,0.35)]`
                    : 'w-2 bg-white/20 active:bg-white/40'
                    }`}
                  aria-label={`Slide ${idx + 1}`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCurrentSlide((prev) => (prev + 1) % SLIDES.length)}
              className="p-2.5 rounded-xl glass-button text-[#94A3B8] hover:text-white active:scale-95 transition-all cursor-pointer"
              aria-label="Next Slide"
            >
              <ChevronRight className="w-4 h-4 pointer-events-none" />
            </button>
          </div>

        </div>

        {/* Google Sign-In Button (Preserved Exact Forest Green Styling) */}
        <div className="relative z-30 space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-2xl bg-green-800 text-white font-bold text-sm transition-all duration-150 flex items-center justify-center gap-3 border border-green-600/60 shadow-[0_4px_15px_rgba(22,101,52,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] active:scale-[0.97] active:bg-green-700 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <div className="w-6 h-6 bg-white rounded-md flex items-center justify-center shrink-0 pointer-events-none">
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                </div>
                <span className="tracking-wide pointer-events-none">Continue with Google</span>
                <ArrowRight className="w-4 h-4 ml-1 text-green-200/70 pointer-events-none" />
              </>
            )}
          </button>
          <p className="text-center text-[11px] text-[#94A3B8]/90 leading-relaxed font-normal">
            Locked to <span className="text-[#2DD4BF] font-mono font-medium">@mail.jiit.ac.in</span> and verified campus admins.
          </p>
        </div>

      </main>

      {/* Footer */}
      <footer className="relative z-20 max-w-md w-full mx-auto text-center pt-1 pb-0.5 text-[11px] text-[#94A3B8]/80">
        <div className="flex items-center justify-center gap-1.5 text-xs">
          <ShieldCheck className="w-4 h-4 text-[#2DD4BF]" />
          <span>Built for JIIT Hostellers</span>
        </div>
      </footer>

      <PwaInstallPrompt
        forceOpen={showInstallModal}
        onCloseForce={() => setShowInstallModal(false)}
      />

    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#070B0E] text-[#F8FAFC] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#2DD4BF] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}