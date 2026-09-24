<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 🧺 JIIT Laundry — Agent Project Context & Core Rules

## 1. Project Reference
- **Master Project Specification**: See [docs/PROJECT_SPEC.md](file:///d:/Projects%20BTech/jiit-laundry/docs/PROJECT_SPEC.md) for complete data schemas, routes, and feature requirements.
- **Master Implementation Plan**: [docs/implementation_plan.md](file:///d:/Projects%20BTech/jiit-laundry/docs/implementation_plan.md).
- **Interactive Build Plan**: [docs/master_build_plan.html](file:///d:/Projects%20BTech/jiit-laundry/docs/master_build_plan.html).

## 2. Core Architecture Rules
1. **Vertical Slice Development**: Always implement feature-by-feature across DB schema + RLS → Server Actions → UI components → verification.
2. **Two Interfaces, Single Codebase**:
   - Student PWA: `/(student)` — Mobile-first, bottom nav, touch-optimized.
   - Admin Portal: `/(admin)/admin` — Desktop/tablet dashboard. Hard-block non-admins via middleware.
3. **Authentication Boundary**:
   - Student Google OAuth restricted strictly to `@mail.jiit.ac.in`.
   - Admin access restricted strictly to Gmail whitelist in `ADMIN_EMAILS`.
4. **Zero-Cost Storage Rule**:
   - 100% Free-Tier guaranteed (<260 MB total usage).
   - All uploads MUST undergo client-side compression (<100 KB WebP/JPEG) in-browser before reaching Supabase.
   - Slips follow a 14-day rolling window with automated cleanup.
5. **Design System & Palette**:
   - Matte Obsidian Background: `#0D1319`
   - Surface/Cards: `#141D26`
   - Border: `#202D3B`
   - Primary Mint-Teal: `#2DD4BF`
   - Text Primary: `#F8FAFC`, Muted: `#94A3B8`
   - Logo: [public/logo.png](file:///d:/Projects%20BTech/jiit-laundry/public/logo.png)

