# 🛠️ Step-by-Step Setup Guide — Meal Planner Buddy

Welcome! Pick **Option A** (easiest, zero coding/terminal!) if you don’t own a server, or **Option B** if you already have a VPS (like Hostinger, DigitalOcean, or a home NAS).

> 💡 **Pro Tip — Use Your Own AI Agent!**
> If you use Antigravity, Cursor, Claude Code, Gemini, or ChatGPT, hand it [`skills/meal-planner-buddy-setup/SKILL.md`](./skills/meal-planner-buddy-setup/SKILL.md) and ask it to walk you through every step interactively.

---

## Before You Start: Grab a Free Gemini API Key (60 Seconds)
This single key powers the **AI Sous-Chef Buddy**, **Receipt Photo Scanner**, and **Tagalog / Bahasa Helper Translations**.

1. Go to **[Google AI Studio](https://aistudio.google.com/apikey)** and sign in with any Google account.
2. Click **Create API key** → copy the key starting with `AIza...`.
3. Keep it handy — you’ll paste it right inside the app’s Welcome Wizard!

---

## Option A: Non-Technical 1-Click Cloud Deploy (~5 Minutes)

### Path A1 — Deploy on Render (Singapore Server, Recommended)
This repo includes `render.yaml` pre-configured for Render’s **Singapore** data center with a persistent 1 GB disk for your database and receipt photos.

1. Click the 1-Click Render Deploy link (or fork `https://github.com/alexwang79-ai/meal-planner-buddy`):
   **https://render.com/deploy?repo=https://github.com/alexwang79-ai/meal-planner-buddy**
2. Sign in with GitHub → Render detects `render.yaml` automatically → click **Connect / Apply**.
3. When Render prompts for `GEMINI_API_KEY`, paste your `AIza...` key (or leave blank and paste inside the app later).
4. Render builds the app (~3 minutes) and gives you a private HTTPS URL like `https://meal-planner-buddy-xxxx.onrender.com`!

### Path A2 — Deploy on Railway
1. Fork **[github.com/alexwang79-ai/meal-planner-buddy](https://github.com/alexwang79-ai/meal-planner-buddy)** to your own GitHub account (1 click).
2. Go to **[railway.com](https://railway.com)** → Sign in with GitHub → **New Project → Deploy from GitHub repo** → choose your forked `meal-planner-buddy`.
2. **Important — Add Persistent Storage so your data survives restarts:**
   - Click your new service → **Volumes → + Add Volume** → Mount Path: **`/app/data`**.
3. Open **Variables** and add:
   - `DATABASE_URL` = `file:/app/data/mealplanner.db`
   - `UPLOAD_DIR` = `/app/data/uploads`
   - `GEMINI_API_KEY` = *(your `AIza...` key)*
4. Open **Settings → Networking → Generate Domain** to get your live HTTPS URL!

---

## Option B: Self-Host on Your Own VPS with Docker (~5 Minutes)

### Simple Local / Port 3000 Launch
```bash
git clone https://github.com/alexwang79-ai/meal-planner-buddy.git
cd meal-planner-buddy
cp .env.example .env
# (Optional) Edit .env to add GEMINI_API_KEY or SMTP credentials
docker compose up -d --build
```
Open `http://YOUR_SERVER_IP:3000`!

### With Traefik HTTPS (e.g., Hostinger VPS)
1. Point an `A` record (`meals.yourdomain.com`) to your VPS IP.
2. Check your Traefik network name (`docker ps --format "table {{.Names}}\t{{.Networks}}"`) and certresolver name (`docker inspect $(docker ps -qf "name=traefik") --format '{{json .Config.Cmd}}'`).
3. Edit `docker-compose.traefik.yml` with your real domain, certresolver, and network name.
4. Launch:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d --build
   ```

---

## Step 2: Complete the 2-Minute In-App Setup Wizard
Open your new HTTPS URL in your browser. On first visit, you’ll automatically see the **Welcome Wizard**:
1. Enter your **Household Name** and daily **Macro Targets** (`kcal`, `Protein`, `Carbs`, `Fat`) + any family preferences (e.g., *kid-friendly, no spicy food, low sugar*).
2. Paste your **Gemini API Key** (`AIza...`).
3. Keep **"Load Singapore Starter Pack"** checked so you immediately get 6 sample Asian/Western recipes + 25 FairPrice/CS Fresh staple ingredients (you can remove all sample data in 1 click from **Settings** anytime!).
4. Click **Launch Meal Planner Buddy**!

---

## Step 3: Install on Your Phone & Your Helper’s Phone
1. **Your Phone (Owner App):** Open your URL in Safari (iPhone) or Chrome (Android) → tap **Share / Menu → Add to Home Screen**. It opens full-screen like a native app!
2. **Your Helper’s Phone (Dedicated Helper Portal):**
   - On your app, go to **Settings → Dedicated Helper Portal**.
   - Scan the **QR Code** with your helper’s phone camera (zero login or password needed!).
   - Tap **Add to Home Screen** on her phone.
   - She can switch languages anytime (`EN` | `TL` Tagalog | `ID` Bahasa Indonesia) at the top right!

---

## Step 4 (Optional): Enable Automatic Email Alerts
Want an email whenever your helper uploads a receipt that needs line-item review or her cash float drops below `\$50.00`?
1. Add your email(s) under **Settings → Alert Emails**.
2. Generate a free 16-character **Gmail App Password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Add these environment variables in Render / Railway / `.env`:
   - `SMTP_HOST` = `smtp.gmail.com`
   - `SMTP_PORT` = `465`
   - `SMTP_USER` = `yourname@gmail.com`
   - `SMTP_PASS` = `your-16-char-app-password`

---

## 🔒 Optional Privacy Tip & Backups
- **Backups:** Everything lives inside `/app/data/mealplanner.db` + `/app/data/uploads/`. You can also download a full backup anytime via **Settings → Export Full JSON Backup**.
- **Want a login wall on your Owner URL?** Put **Cloudflare Zero Trust Access** (free for up to 50 users!) or **Traefik Basic Auth** in front of your domain, and add an exclusion rule for `/helper/*` and `/api/helper/*` + `/api/receipts` so your helper’s Magic Link stays zero-login!
