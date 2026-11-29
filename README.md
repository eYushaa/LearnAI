# LinguaPath

AI-powered personalized language learning & translation platform built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (PostgreSQL + Auth + RLS)**, **React Flow**, **Recharts**, and a **provider-agnostic OpenAI-compatible AI layer**.

- **UI Languages:** Turkish (`tr`, default) and English (`en`), switchable anytime from any header or Settings.
- **Themes:** Light mode and deep-charcoal Dark mode (`next-themes`).
- **Demo Mode:** If AI or Supabase credentials are missing, LinguaPath automatically enters a clearly labeled **DEMO MODE** so you can test onboarding, branching curriculum trees, lessons, translator, tutor, spaced repetition, and analytics without external keys.

---

## Core Architecture

```
app/
  (marketing)/        Landing page, Privacy Policy, Terms of Service
  (auth)/             Login, Registration (+ one-click Demo Mode when Supabase is unset)
  (app)/              Dashboard, Onboarding, My Learning Path, Dynamic Lesson Player,
                      AI Translator, AI Tutor, Vocabulary Notebook, Progress & Analytics,
                      Profile & Preferences, AI & Learning Settings
  api/                Zod-validated, rate-limited Route Handlers
lib/
  ai/                 OpenAI-compatible client, config, JSON extractor, Zod schemas, prompts,
                      curriculum-generator, lesson-generator, feedback, translation, tutor, recommendations
  db/                 Dual repository layer (Supabase RLS client + local DEMO MODE store)
  services/           Server-authoritative progression & DAG layout, SM-2 SRS, grading, analytics
  translate/          LibreTranslate REST integration
  i18n/               Typed Turkish + English dictionaries
supabase/migrations/  PostgreSQL schema, triggers, RLS policies, and rate-limit RPCs
```

---

## Configuring an OpenAI-Compatible AI Provider

All AI calls run exclusively on the server via `POST {AI_BASE_URL}/chat/completions` (`lib/ai/client.ts`). API keys are never sent to the browser.

Set these environment variables in `.env.local` (or your Vercel project settings):

```env
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=your_api_key
AI_MODEL=gpt-4o-mini
AI_TEMPERATURE=0.7
AI_MAX_TOKENS=4096
```

### Provider Examples

| Provider | `AI_BASE_URL` | Example `AI_MODEL` |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| OpenRouter | `https://openrouter.ai/api/v1` | `anthropic/claude-3.5-sonnet` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` |
| Together AI | `https://api.together.xyz/v1` | `meta-llama/Llama-3.3-70B-Instruct-Turbo` |
| Ollama (local) | `http://localhost:11434/v1` | `llama3.1:8b` |

> If your provider does not support `response_format: { type: "json_object" }`, the client detects the 400 rejection automatically and falls back to prompt-enforced JSON + `lib/ai/json.ts` extraction + Zod repair retry, or you can set `AI_JSON_MODE=false`.

---

## Configuring Supabase (PostgreSQL + Auth + RLS)

1. Create a Supabase project.
2. Run the SQL migration in `supabase/migrations/20261130000000_init.sql` via the Supabase SQL Editor (or `supabase db push`).
3. Set in `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
   ```
4. In Supabase Auth → URL Configuration, add `http://localhost:3000/auth/callback` (and your production URL `https://your-domain.vercel.app/auth/callback`) to **Redirect URLs**.

Every user-owned table enables Row Level Security (`auth.uid() = user_id`), and progression (`node_progress`, `lesson_attempts`, `curriculum_versions`) is computed and enforced on the server.

---

## Configuring LibreTranslate (Optional)

Set `LIBRETRANSLATE_URL` (and `LIBRETRANSLATE_API_KEY` if required by your instance):

```env
LIBRETRANSLATE_URL=https://libretranslate.example.com
LIBRETRANSLATE_API_KEY=
```

When configured, LibreTranslate produces the baseline translation and the AI model adds tone variants, grammar breakdowns, alternatives, and vocabulary extraction. If LibreTranslate is unavailable or does not support a language pair, the backend falls back cleanly to the configured AI provider and reports the actual translation source (`LibreTranslate`, `AI`, or `Demo`) accurately in the UI.

---

## Spaced Repetition Algorithm (SM-2 Variant)

Implemented in `lib/services/srs.ts`:

- **Grades:** `0` (Again), `1` (Hard), `2` (Good), `3` (Easy).
- **Ease factor:** Starts at `2.5`, bounded to `[1.3, 3.0]`.
- **Intervals:** `Good` advances `1d → 6d → interval * easeFactor`; `Again` resets repetitions to `0` and sets a `0.5d` interval.
- **Statuses:** `new` → `learning` → `review` (`repetitions >= 2`) → `mastered` (`repetitions >= 3 && intervalDays >= 21`).

---

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Checks & Tests

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Deploying to Vercel

1. Push the repository to GitHub / GitLab / Bitbucket.
2. Import the project in **Vercel**.
3. Add all environment variables from `.env.example` in **Project Settings → Environment Variables** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TEMPERATURE`, `AI_MAX_TOKENS`, `LIBRETRANSLATE_URL`, `LIBRETRANSLATE_API_KEY`, `NEXT_PUBLIC_SITE_URL`).
4. Deploy. The Next.js App Router build outputs optimized server routes and static/dynamic pages automatically.

---

## İleri Web Tasarım — Ders Kriterleri & Sunum Rehberi

| Kriter | Uygulama Karşılığı |
|---|---|
| **Güncel JS Framework / Kütüphanesi** | **Next.js 15 (App Router)**, **React 19**, **TypeScript** ve **Tailwind CSS v4** |
| **%100 Duyarlı CSS Grid / Flexbox Mimarisi** | Mobil, tablet ve masaüstü için `grid` / `flex` düzeni; masaüstünde React Flow ağacı (`hidden md:block`), mobilde taşmasız dikey öğrenme yolu (`md:hidden`) |
| **Açık Kaynaklı RESTful API Entegrasyonu** | Anahtarsız çalışan **Free Dictionary API** (`GET /api/open/dictionary`) ve **Open Library REST API** (`GET /api/open/books`) `/explore` sayfasında canlı olarak listelenir; ek olarak **LibreTranslate** REST desteği (`LIBRETRANSLATE_URL`) bulunur |
| **Performans, HTML5 Semantik & SEO** | `next/dynamic` ile React Flow ve Recharts tembel yükleme, `next/image` uzaktan görsel optimizasyonu, `<header>`/`<nav>`/`<main>`/`<section>`/`<article>`/`<footer>` semantik yapısı, `generateMetadata`, JSON-LD (`application/ld+json`), `sitemap.xml`, `robots.txt` ve `opengraph-image` |
| **Canlıya Alma (Vercel)** | `vercel.json` / Next.js App Router uyumlu üretim derlemesi (`npm run build`); Supabase/AI anahtarları olmadan da **Demo Modu** ile canlı önizleme verir |

### Önerilen 10–15 Dakikalık Sunum Akışı
1. **Açılış & Mimari (2 dk):** Ana sayfa (`/`), `TR / EN` dil değiştirici ve Açık/Koyu tema.
2. **Canlı Açık Kaynak REST API Gösterimi (3 dk):** `/explore` sayfasında Free Dictionary API ile kelime/telaffuz sorgulama ve Open Library REST API ile kitap arama.
3. **Kişiselleştirilmiş Öğrenme Akışı (5 dk):** Demo girişi → 5 adımlı Onboarding → `/path` etkileşimli öğrenme ağacı (masaüstü + mobil görünüm) → Ders çözümü ve kilit açma.
4. **Çevirmen, Eğitmen, Kelime Defteri & Analiz (3 dk):** `/translator`, `/tutor`, SM-2 aralıklı tekrar (`/vocabulary`) ve Recharts analizleri (`/progress`).
