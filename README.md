🧺 JIIT Laundry
A mobile-first Progressive Web App (PWA) built to make hostel laundry less of a headache for students and wardens at Jaypee Institute of Information Technology (JIIT).

JIIT Laundry digitizes physical laundry cards, eliminates misplaced slip receipts, sends lockscreen reminders when it’s time to drop off clothes, and includes a smart Lost & Found system to match misplaced clothes back to their owners.

✨ What It Does
🛡️ Campus-Only Auth & Warden Routing
Verified Student Login: Strictly locked to official @mail.jiit.ac.in Google accounts—personal emails get turned away automatically.

Warden Dashboard Access: Authorized hostel wardens skip student onboarding and head straight to the Admin Command Center (/admin).

📋 Smooth Onboarding & Card Setup
Automatic Details: Pulls student names directly from Google metadata and parses out enrollment numbers cleanly.

Duplicate Prevention: Checks card numbers against the database in real time to prevent accidental double registrations.

Smart Reminders: Students pick their assigned drop-off schedule (Mon/Thu, Tue/Fri, or Wed/Sat) to get timely reminders.

Privacy-Conscious Messaging: Phone numbers stay hidden—students connect safely through click-to-chat WhatsApp links.

📸 14-Day Digital Slip Log (/record)
Photo Verification: Snap a picture of your handwritten slip before handing clothes over at the basement counter.

Pinch-to-Zoom: Double-check your returned clothes against the original photo proof anytime.

Optimized Storage: Client-side compression keeps photo uploads under 100KB with automatic 14-day cleanup to keep storage lightweight.

🏷️ Clothing Lost & Found
Laundry Tag Matching: Found a stray shirt with a laundry stamp or number tag? Input the tag number to notify the owner directly.

Quick Handovers: Connect with the finder or owner in one tap via WhatsApp.

⚡ Warden Control Center (/admin)
Real-time Counter Status: Instantly toggle the laundry counter state between Open, Closed, or Delayed.

Flash Broadcasts: Post sudden delay alerts or holiday notices directly to every student's dashboard.

🎨 Design System
Designed specifically for late-night hostel scrolling with a dark-mode frosted glass aesthetic:

Base Canvas: #070B0E (Deep Obsidian)

Accent Highlight: #2DD4BF (Mint Teal with glowing border accents)

Alert Badge: #F59E0B (High-contrast notice pill)

Glass Texture: backdrop-blur-2xl with translucent layers and clean light reflections.

🛠️ Tech Stack
Framework: Next.js 16 (App Router)

UI: React 19 & Tailwind CSS v4

Language: TypeScript 5

Backend & Auth: Supabase (PostgreSQL, Row Level Security, Google OAuth via PKCE)

Icons: Lucide React

Image Compression: browser-image-compression


