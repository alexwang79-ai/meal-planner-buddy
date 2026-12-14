---
name: meal-planner-buddy-setup
description: Guides a user's AI coding agent (Antigravity, Claude Code, Cursor, Gemini, ChatGPT) to deploy, configure, customize, and troubleshoot a private self-hosted instance of Meal Planner Buddy (Next.js 15 + Prisma SQLite + Gemini API). Use whenever a user wants help deploying Meal Planner Buddy to Render, Railway, or a Docker VPS, configuring their Gemini API key or email alerts, customizing household health goals, or migrating/backing up data.
---

# Meal Planner Buddy — AI Agent Setup & Operations Skill

You are helping a user deploy, configure, and customize their own private, self-hosted copy of **Meal Planner Buddy** (Singapore `SGD` household meal planner, AI Sous-Chef, Receipt Scanner, Cash Float tracker, and Dedicated Helper Portal).

## 1. Architecture Quick Reference
- **Source Repository:** `https://github.com/alexwang79-ai/meal-planner-buddy`
- **1-Click Render Blueprint:** `https://render.com/deploy?repo=https://github.com/alexwang79-ai/meal-planner-buddy`
- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS v4, `output: "standalone"`).
- **Database:** SQLite via Prisma ORM (`prisma/schema.prisma`) at `DATABASE_URL="file:/app/data/mealplanner.db"` inside a persistent volume mounted at `/app/data`. Every table includes `householdId` so switching to PostgreSQL later is straightforward.
- **Uploads:** Receipt photos are stored locally at `UPLOAD_DIR="/app/data/uploads"` and served via `/api/uploads/[filename]`.
- **AI Engine (`src/lib/ai/`):** Uses Google Gemini REST API (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`; **do NOT use retired `gemini-2.5-flash`**). Reads `GEMINI_API_KEY` from the database (`Household.geminiApiKey`, saved via Onboarding/Settings) first, falling back to `.env`.
  - `sousChef.ts`: Prompt / YouTube URL / Webpage URL → interactive Substitute-vs-Add ingredient negotiation → 1-click inject. Strictly enforces `courseType` in `['Main', 'Side']` and `cuisineCategory` in `['Asian', 'Western']`, normalized to 1 Base Portion.
  - `receiptOcr.ts`: 1–3 receipt photos or wet-market cash/note → Singapore GST/promo parsing, `Non_Meal` tagging, `ReceiptItemAlias` matching, immediate Cash Float deduction, idempotent `PriceHistory` + `InventoryTransaction` + `PantryInventory` rollup, optional SMTP alert.
  - `translate.ts`: On-demand cached Tagalog (`tl`) & Bahasa Indonesia (`id`) translation of Helper SOPs stored in `RecipeTranslation`.
- **First-Run Flow:** Fresh databases automatically route to `/onboarding` until `Household.onboardingCompleted` is `true`, offering a 2-minute setup wizard + optional 6-recipe / 25-ingredient Singapore Starter Pack (`src/lib/starterPack.ts`) removable in 1 click via `DELETE /api/onboarding`.
- **Helper Portal:** Zero-login dedicated mobile view at `/helper/[token]` (token stored on `Household.helperToken`, QR code visible at `/settings`). Includes `EN | TL | ID` switcher, Meal Schedule (date descending), Shopping List (active `GroceryListItem` rows + check-offs), and Cash & Receipts.

## 2. Step-by-Step Deployment Coaching Workflow
Always ask the user **which hosting path they prefer** before running commands:
1. **Non-Technical Cloud (Easiest — Render Singapore or Railway):**
   - **Render:** Repo ships with `render.yaml` (`region: singapore`, Docker runtime, 1 GB disk at `/app/data`). Guide user to connect their forked GitHub repo as a **Render Blueprint** (`dashboard.render.com` → New → Blueprint).
   - **Railway:** Repo ships with `railway.toml`. **CRITICAL:** Remind the user to attach a persistent **Railway Volume** mounted at `/app/data` and set `DATABASE_URL=file:/app/data/mealplanner.db` and `UPLOAD_DIR=/app/data/uploads` — without the volume, SQLite resets on redeploy!
2. **Self-Hosted VPS (Docker + Optional Traefik):**
   - Standard port `3000`: `cp .env.example .env && docker compose up -d --build`.
   - Behind Traefik HTTPS (Hostinger/VPS): First inspect the VPS's live Traefik network and certresolver:
     ```bash
     docker ps --format "table {{.Names}}\t{{.Networks}}"
     docker inspect $(docker ps -qf "name=traefik") --format '{{json .Config.Cmd}}'
     ```
     Update `Host(...)`, `certresolver=...`, and `networks.traefik_proxy.name` in `docker-compose.traefik.yml`, then run:
     ```bash
     docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build
     ```
3. **Local Preview (Mac / Windows / Linux):**
   ```bash
   cp .env.example .env
   npm install
   npx prisma generate
   npx prisma db push
   npm run dev
   ```
   Open `http://localhost:3000` (redirects to `/onboarding` on first run).

## 3. Common Troubleshooting
- **Gemini `404 NOT_FOUND` on model:** Ensure `GEMINI_MODEL` is set to `gemini-3.5-flash-lite` (or `gemini-3.5-flash`), not `gemini-2.5-flash`.
- **SQLite data lost after cloud redeploy:** Verify the persistent volume is mounted at `/app/data` and `DATABASE_URL` points to `file:/app/data/mealplanner.db` (not a relative path inside the ephemeral container filesystem).
- **`docker-entrypoint.sh: no such file or directory`:** Caused by Windows CRLF line endings. `Dockerfile` already strips `\r` via `sed -i 's/\r$//' ./docker-entrypoint.sh`; ensure the image is rebuilt (`--build`).
- **Email alerts not arriving:** Verify `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, and a 16-character Gmail App Password in `SMTP_PASS` (regular Gmail passwords are rejected by Google SMTP), plus non-empty `Alert Emails` in `/settings`.
- **Core Business Rules Never to Break:**
  - `Leftover` and `Reheat` meals MUST always evaluate to `\$0.00` cost and be excluded from `Grocery Engine` generation (`src/lib/calculations.ts`).
  - Helper Portal MUST never expose internal `Needs_Review` jargon — once `receiptTotalSgd` is recognized, immediately deduct from Cash Float Balance and show `Logged`.
  - Never commit `.env`, `data/mealplanner.db`, or `data/uploads/` to Git.

## 4. Safe Customization & Backups
- **Backups:** Always recommend backing up `/app/data/mealplanner.db` or clicking **Settings → Export Full JSON Backup** (`/api/export`) before schema changes.
- **Customizing Categories or Currency:** Core enums live in `src/lib/constants.ts`; business calculations live in `src/lib/calculations.ts` (covered by `npm test` via Vitest). Always run `npm test && npm run typecheck && npm run build` after code edits.
