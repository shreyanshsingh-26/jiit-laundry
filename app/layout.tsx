import Script from 'next/script';
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
// Import PWA Installer component
import PwaInstallPrompt from "@/app/components/PwaInstallPrompt";
import { ToastProvider } from "@/app/components/AppToast";
import AppSplash from "@/app/components/AppSplash";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "JIIT Laundry",
  description: "Hostel Laundry Management Platform",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "JIIT Laundry",
  },
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#070B0E",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full antialiased dark ${plusJakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[#070B0E] text-[#F8FAFC] font-sans">

        {/* Early PWA Install capture and Immediate Service Worker Registration */}
        <Script
          id="pwa-install-early-capture"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
            // Capture beforeinstallprompt early before React components mount
            window.addEventListener('beforeinstallprompt', function(e) {
                e.preventDefault();
                window.__deferredInstallPrompt = e;
                window.dispatchEvent(new Event('pwa-prompt-ready'));
            });

            // Register service worker immediately without waiting for window load
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/sw.js').catch(function() {});
            }
        `,
          }}
        />
        <ToastProvider>
          <AppSplash />
          {children}
          <PwaInstallPrompt />
        </ToastProvider>
      </body>
    </html>
  );
}