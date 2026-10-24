import type { Metadata, Viewport } from "next";
import "./globals.css";
// 🚀 Import PWA Installer component
import PwaInstallPrompt from "@/app/components/PwaInstallPrompt";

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
    <html lang="en" className="h-full antialiased dark" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[#070B0E] text-[#F8FAFC]">

        {/* ── Service Worker Registration for Push Notifications ── */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js')
                    .then(function(reg) {
                      console.log('[SW] Registered:', reg.scope);
                    })
                    .catch(function(err) {
                      console.warn('[SW] Registration failed:', err);
                    });
                });
              }
            `,
          }}
        />

        {children}
        {/* 🌟 Floating PWA Install Prompt (Pops up automatically for Android & iOS) */}
        <PwaInstallPrompt />
      </body>
    </html>
  );
}