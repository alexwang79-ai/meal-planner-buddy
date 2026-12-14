<div align="center">

# 🍱 Meal Planner Buddy

**Tap-to-plan meals · Built-in AI Sous-Chef · Singapore Receipt Scanner · Zero-Login Helper Portal**
*100% self-hosted. 100% your own data.*

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![Prisma + SQLite](https://img.shields.io/badge/SQLite-Self--Custody-38BDF8?style=for-the-badge&logo=sqlite&logoColor=04131C)](./prisma/schema.prisma)
[![Gemini AI](https://img.shields.io/badge/Gemini-AI_Powered-10B981?style=for-the-badge&logo=googlegemini&logoColor=white)](https://aistudio.google.com/apikey)
[![Singapore SGD](https://img.shields.io/badge/Singapore-SGD_Ready-F59E0B?style=for-the-badge)](#)
[![MIT License](https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge)](./LICENSE)

<br/>

[![✨ Interactive Live Showcase](https://img.shields.io/badge/✨_Try_Interactive_Showcase-38BDF8?style=for-the-badge&logoColor=04131C)](https://alexwang79-ai.github.io/meal-planner-buddy/)
&nbsp;&nbsp;
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/alexwang79-ai/meal-planner-buddy)
&nbsp;&nbsp;
[![Setup Guide](https://img.shields.io/badge/📖_Setup_Guide-0284C7?style=for-the-badge)](./SETUP_GUIDE.md)
&nbsp;&nbsp;
[![AI Agent SKILL.md](https://img.shields.io/badge/🤖_AI_Agent_SKILL.md-10B981?style=for-the-badge)](./skills/meal-planner-buddy-setup/SKILL.md)

<br/>

<img src="./public/screenshots/hero-showcase.jpg" alt="Meal Planner Buddy — Owner Calendar & Helper Portal" width="92%" style="border-radius: 16px;" />

</div>

---

## ✨ Features at a Glance

<p align="center">
  <img src="./public/screenshots/feature-bento.svg" alt="Meal Planner Buddy 4 Core Workflows" width="100%" />
</p>

| | Owner App (5 Tabs · Dark & Light Mode) | Dedicated Helper Portal (`EN · TL · ID`) |
| :--- | :--- | :--- |
| **Access** | Add to Home Screen (PWA) | Zero-login private **Magic Link / QR Code** |
| **Planning** | Mobile 7-day strip / Desktop monthly grid + `Calendar \| Schedule` toggle | Full **Meal Schedule** (newest/future date first) + scaled weights & videos |
| **Recipes** | **AI Sous-Chef** (Prompt, YouTube, Web URL) + `Main`/`Side` & `Asian`/`Western` | **Cached Tagalog & Bahasa Indonesia** Cooking SOP translations |
| **Groceries** | Date-window **Grocery Engine** + `$0.00` Leftover/Reheat exclusion | Live **Shopping List** with big thumb-friendly check-offs |
| **Budget** | **Needs Review** queue, Learned SKUs, **Price Drift**, **Cash Top-Ups**, **Pantry Inflow** | Live **Cash Float Balance** + **Snap 1–3 Receipt Photos** or Wet Market Cash |

---

## 🔄 How Your Household Runs on Autopilot

```mermaid
flowchart LR
    A["📅 You tap a Calendar slot\nor ask Sous-Chef AI"] --> B["🛒 Generate Grocery List\n(Leftovers = $0.00)"]
    B --> C["👩‍🍳 Helper Portal (EN/TL/ID)\nCook SOPs + Check Off Groceries"]
    C --> D["🧾 Helper snaps FairPrice /\nWet Market receipt"]
    D --> E["💰 Instant Cash Float update +\nLearned SKUs + Price Drift + Pantry"]
```

---

## 🚀 Launch Your Private Copy in 3 Steps (~5 Min)

> 🤖 **Using Antigravity, Cursor, Claude Code, Gemini, or ChatGPT?**
> Hand your agent **[`skills/meal-planner-buddy-setup/SKILL.md`](./skills/meal-planner-buddy-setup/SKILL.md)** and say *"Help me deploy Meal Planner Buddy for my family!"*

1. **Grab a free Gemini API Key** *(60 sec)* → **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)**
2. **Pick your host:**
   - **No coding (Recommended):** Click **[Deploy to Render](https://render.com/deploy?repo=https://github.com/alexwang79-ai/meal-planner-buddy)** *(pre-configured for Singapore + persistent disk)* or follow the Railway steps in **[SETUP_GUIDE.md](./SETUP_GUIDE.md)**.
   - **Own VPS / Docker:**
     ```bash
     git clone https://github.com/alexwang79-ai/meal-planner-buddy.git
     cd meal-planner-buddy && cp .env.example .env
     docker compose up -d --build
     ```
3. **Finish the 2-minute Welcome Wizard:** Set your macro goals, paste your Gemini key, toggle the **6-recipe Singapore Starter Pack** *(removable in 1 click)*, and scan the **Helper Portal QR Code** onto your helper’s phone!

---

<div align="center">

📖 **[Full Setup Guide](./SETUP_GUIDE.md)** &nbsp;·&nbsp; 🤖 **[AI Agent `SKILL.md`](./skills/meal-planner-buddy-setup/SKILL.md)** &nbsp;·&nbsp; 🔒 **100% Local SQLite + 1-Click JSON Backup**

</div>
