# AI Psychological Assessment Platform

A full-stack capstone project that enables parents and children to independently complete a psychological survey, then uses AI (Google Gemini) with **RAG (Retrieval-Augmented Generation)** backed by a **pgvector knowledge base** to generate a professional, evidence-based psychological report.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Recharts |
| Backend | Node.js, Express 5, TypeScript |
| Database | Supabase (PostgreSQL + pgvector + Realtime) |
| AI | Google Gemini 2.5 Flash (report generation) |
| Embeddings | Google Gemini Embedding (gemini-embedding-2-preview, 3072-dim) |
| Real-time | Supabase Realtime (WebSocket, replaces polling) |

---

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Frontend (Vite)                    │
│  React + Supabase Realtime (live status updates)     │
└───────────────────┬─────────────────────────────────┘
                    │ REST API (via Vite proxy /api)
┌───────────────────▼─────────────────────────────────┐
│            Backend (Express + TypeScript)            │
│                                                      │
│  survey.service.ts    → session & participant logic  │
│  report.service.ts    → RAG + AI report generation   │
│  embedding.service.ts → text to vector conversion    │
│  gemini.service.ts    → Gemini API calls             │
└───────────────────┬─────────────────────────────────┘
                    │ service_role key (bypasses RLS)
┌───────────────────▼─────────────────────────────────┐
│                 Supabase (Cloud)                     │
│                                                      │
│  survey_sessions  participants  answers  reports     │
│  knowledge_chunks (pgvector 3072-dim, RAG)           │
│  match_knowledge() — cosine similarity search        │
│  Realtime publication on survey_sessions             │
└─────────────────────────────────────────────────────┘
```

---

## How RAG Works

When both participants complete the survey, before calling Gemini:

1. All survey answers are combined into a single query string
2. The query is converted to a **3072-dimensional vector** using `gemini-embedding-2-preview`
3. pgvector's **cosine similarity search** (`<=>`) finds the 5 most relevant chunks from the psychological knowledge base (18 entries covering DSM-5, attachment theory, parenting styles, and more)
4. Those 5 knowledge chunks are injected into the Gemini prompt as `RELEVANT PSYCHOLOGICAL KNOWLEDGE`
5. Gemini generates a structured JSON report grounded in evidence-based psychology

This ensures the AI report is anchored to real clinical frameworks (DSM-5, Baumrind, Bowlby) rather than free-form generation.

---

## Project Structure

```
ai-psychological/
├── front-end/                    # React frontend (Vite)
│   ├── src/
│   │   ├── pages/                # ParentPage, ChildPage, ReportPage, etc.
│   │   ├── services/api.ts       # REST API calls to backend
│   │   ├── lib/supabase.ts       # Supabase client (anon key, Realtime only)
│   │   └── hooks/                # useSurveySession
│   └── .env.local                # VITE_API_BASE_URL, VITE_SUPABASE_*
│
├── mcp-service/                  # Express backend
│   ├── src/
│   │   ├── api/                  # Routes & controllers
│   │   ├── services/
│   │   │   ├── survey.service.ts      # Session & answer logic
│   │   │   ├── report.service.ts      # RAG + report generation
│   │   │   ├── embedding.service.ts   # Gemini embedding
│   │   │   └── gemini.service.ts      # Gemini AI analysis
│   │   ├── config/supabase.ts    # Supabase admin client (service_role key)
│   │   ├── types/database.ts     # TypeScript types for all tables & RPCs
│   │   └── middleware/
│   ├── scripts/
│   │   └── seed-knowledge.ts     # One-time script to seed knowledge base
│   └── .env                      # SUPABASE_*, GEMINI_API_KEY
│
├── supabase_migration.sql        # Complete DB schema — single source of truth
├── docker-compose.yml            # PostgreSQL replaced by Supabase (kept for reference)
└── README.md                     # This file
```

---

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) account and project
- A [Google AI Studio](https://aistudio.google.com) API key (Gemini)

---

## Setup

### 1. Supabase — Database Setup

In your Supabase project, go to **SQL Editor** and run the entire contents of `supabase_migration.sql`.

This will:
- Enable the `pgvector` extension
- Create all tables (`survey_sessions`, `participants`, `answers`, `reports`, `knowledge_chunks`)
- Create the `match_knowledge()` cosine similarity search function
- Disable RLS on all 5 tables (required — see note in Key Design Decisions)
- Enable Realtime on `survey_sessions`

Go to **Project Settings → API** and note down:
- Project URL
- `anon public` key
- `service_role` key *(click Reveal)*

### 2. Backend — Environment Variables

Create `mcp-service/.env`:

```env
GEMINI_API_KEY=your_gemini_api_key

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

> The backend uses `SUPABASE_SERVICE_ROLE_KEY` to bypass Row Level Security.
> **Never expose this key to the frontend.**

### 3. Frontend — Environment Variables

Create `front-end/.env.local`:

```env
VITE_API_BASE_URL=/api
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
```

> The frontend uses only the `anon` key — safe for browser use.

### 4. Seed the Knowledge Base (one-time only)

```bash
cd mcp-service
npm install
npm run seed
```

Embeds 18 psychological knowledge entries (DSM-5, Baumrind, Bowlby, etc.) into `knowledge_chunks` using `gemini-embedding-2-preview`.

---

## Running the App

**Terminal 1 — Backend:**
```bash
cd mcp-service
npm run dev
# Running on http://localhost:3000
```

**Terminal 2 — Frontend:**
```bash
cd front-end
npm install
npm run dev
# Running on http://localhost:5173
```

---

## User Flow

```
1. Child opens app → starts a new session → receives a 6-digit Join Code
2. Parent enters the Join Code → joins the same session
3. Both independently complete their questionnaires
4. When both submit → backend triggers report generation:
      PENDING → PROCESSING → COMPLETED
5. Frontend receives live status via Supabase Realtime (no polling)
6. Report page displays the AI-generated psychological analysis with radar chart
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/survey-sessions/initiate` | Start a new session (first participant) |
| `POST` | `/api/survey-sessions/join` | Join an existing session via join code |
| `POST` | `/api/survey-sessions/:id/participants/:pid/answers` | Submit answers |
| `GET`  | `/api/survey-sessions/:id/report` | Get report status and content |
| `GET`  | `/health` | Health check |

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Supabase instead of self-hosted PostgreSQL | Built-in pgvector, Realtime, and hosted DB — no Docker needed |
| service_role key in backend only | Bypasses RLS server-side; anon key is safe for the browser |
| Separate queries instead of JOIN for reports | Avoids PostgREST schema cache issues with nested relations |
| RAG before AI generation | Anchors the report to curated clinical knowledge, improving quality |
| Supabase Realtime instead of polling | Instant status updates without repeated HTTP requests |
| RLS disabled on all tables | This app has no authentication system — `auth.uid()` is always null for anon users, making RLS policies impossible to enforce. A production version should integrate Supabase Auth and re-enable RLS with per-user policies. |
