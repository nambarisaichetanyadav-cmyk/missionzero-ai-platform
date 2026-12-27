# MissionZero

> **From Intention to Execution.**
> A private, multi-user multilingual AI task-execution & anti-procrastination workspace powered by **Sarvam AI**, **Google Gemini**, and **Tavily Live Web**, built on **Next.js 16**, **Clerk Auth**, and **Neon PostgreSQL (Drizzle ORM)**.

- **Live App:** https://missionzero-platform-build.vercel.app
- **AI Assistant:** https://missionzero-platform-build.vercel.app/chat
- **Create Documents:** https://missionzero-platform-build.vercel.app/documents
- **Create Presentations:** https://missionzero-platform-build.vercel.app/presentations
- **Focus Mode:** https://missionzero-platform-build.vercel.app/focus
- **AI Workspace:** https://missionzero-platform-build.vercel.app/workspace

---

## Why MissionZero Stands Out

Most hackathon submissions are single-turn chat wrappers. **MissionZero** is a complete, multi-user AI execution workspace with zero fake demo data:

- **Three real Sarvam AI models integrated end-to-end:**
  - **`sarvam-105b`** — Conversational chat + review partner in the Gemini × Sarvam **Duet** pipeline
  - **`saaras:v4`** — Multilingual Speech-to-Text (`POST /api/chat/stt`) with detected language badge
  - **`bulbul:v3`** — Fast chunked MP3 Text-to-Speech (`POST /api/chat/tts`) with **8 selectable Indian voices** (`Shubh`, `Priya`, `Kavya`, `Aditya`, `Shreya`, `Rohan`, `Kavitha`, `Anand`) and Indic script auto-detection
- **Live Tavily Web Grounding (Persisted):** Time-sensitive queries automatically search the live web, ground the AI answer against today's date, and **save clickable source chips + response latency** inside PostgreSQL so saved chats keep their citations on reload.
- **2026 Animated Document Engine (Full Indic Support):**
  - **PPTX** — 4 auto-matched 2026 themes (`Carbon`, `Obsidian`, `Emerald`, `Editorial`), 6 modern layouts (`Hero Cover`, `Bento Grid`, `Timeline`, `Asymmetric Split`, `Two-Column`, `Closing Summary`), native OOXML slide transitions (`Fade`, `Push`, `Wipe`, `Cover`), staggered auto-playing entrance animations, and `Nirmala UI` Indic typography.
  - **DOCX** — Complex-script OOXML (`w:cs`, `w:szCs`, `w:bCs`) with `Nirmala UI` across Telugu, Hindi, Marathi, Tamil, Bengali, Kannada, Malayalam, Gujarati, Punjabi, and Odia (zero tofu boxes).
  - **PDF** — Dominant-script detection with bundled Indic TTFs across 9 scripts (`Hind`, `Hind Guntur`, `Hind Madurai`, `Hind Siliguri`, plus Google `Noto Sans` for Kannada, Malayalam, Gujarati, Gurmukhi/Punjabi, and Odia) with automatic `Helvetica` Latin fallback and tuned line height for vowel diacritics.
- **Anti-Procrastination Execution Flow:** Dedicated **Focus Mode** (`5m`, `25m`, `50m`) linked to Missions and Tasks with persistent Neon sprint history, streaks, optional result notes, and post-sprint break suggestions (never auto-completing tasks). One-click execution actions on **AI Assistant** replies (`Execute as Mission`, `Add to My Missions`, `Create Document`, `Create Presentation`, `Start Step`). Persistent human-in-the-loop **Approval Centre** (`/approvals`).
- **Private Multi-User Security:** Every mission, task, chat thread, message, and generated file is scoped by Clerk `user_id` in Neon PostgreSQL. File downloads enforce owner checks with `Cache-Control: private, no-store`. All API keys stay strictly server-side.
- **Linear / Vercel Carbon UI + Custom GLSL 3D:** Matte `#09090B` Carbon interface with emerald/cyan accents, a custom GLSL Fresnel **Intelligence Core**, and an interactive **3D Live Agent Network**.

---

## Architecture

```mermaid
flowchart LR
  User["User Browser (Clerk Auth)"] --> Next["Next.js 16 App Router (Vercel)"]
  Next --> Chat["/api/chat · /api/chat/stt · /api/chat/tts"]
  Next --> Missions["/api/missions · /api/files · /api/tasks"]
  Chat --> SarvamChat["Sarvam AI (sarvam-105b)"]
  Chat --> SarvamVoice["Sarvam Voice (saaras:v4 · bulbul:v3)"]
  Chat --> Gemini["Google Gemini"]
  Chat --> Tavily["Tavily Live Web Search"]
  Missions --> Orch["Orchestrator → Research → Creation → Verification"]
  Orch --> Tavily
  Orch --> Gemini
  Orch --> SarvamChat
  Orch --> Render["PDF · DOCX · Animated 2026 PPTX"]
  Chat --> Neon["Neon PostgreSQL (Drizzle ORM, user_id isolated)"]
  Missions --> Neon
```

---

## 90-Second Live Demo Script

1. **Private Workspace (`/sign-in` → `/`):** Sign in and show the clean Carbon dashboard with the custom GLSL **Intelligence Core** and **3D Agent Network** (zero fake demo data).
2. **Multilingual Voice Chat (`/chat`):** Tap the mic, speak in **Telugu or Hindi** (`saaras:v4` transcribes and displays the detected language tag), watch **Tavily** fetch live sources and persist them with response latency, switch voices (`Shubh` / `Priya` / `Kavya`), and click **Listen** (`bulbul:v3` chunked MP3 playback).
3. **Model Switching (`/chat`):** Toggle **Sarvam → Gemini → Duet** (Gemini drafts, Sarvam reviews and polishes).
4. **Autonomous Deliverables (`/workspace`):** Click the **Telugu 5-slide animated PPTX** live mission preset (or **Hindi Live Web PDF**), watch the Orchestrator, Research, Creation, and Verification agents collaborate, then download the `.pptx` and press **`F5` Slide Show** to showcase the 2026 layouts, Telugu typography, transitions, and staggered entrance animations.
5. **History & Vault (`/vault`, `/history`):** Reload to show persisted files, sources, and private per-user isolation.

---

## Environment Variables (Names Only)

Configure these in `.env.local` (local) and Vercel Environment Variables (never commit secret values):

- `DATABASE_URL` — Neon PostgreSQL connection string
- `Sarvamapikey` — Sarvam AI API key *(exact casing)*
- `GEMINI_API_KEY` — Google Gemini API key
- `GEMINI_MODEL` — Optional Gemini model override
- `TAVILY_API_KEY` — Tavily web search API key
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — Clerk publishable key
- `CLERK_SECRET_KEY` — Clerk secret key
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`
- `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/`
- `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/`

---

## Local Development

```bash
npm install
npm run dev
```

Build and typecheck:

```bash
npx tsc --noEmit
npm run build
```

Database migrations live in `lib/db/migrations/` (`0000` through `0004`). `chat_threads` and `chat_messages` (including `sources` and `latency_ms`) also self-heal idempotently on first use.
