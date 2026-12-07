<div align="center">

# IntentOS

### Say what you want. The app does the clicking.

Intent-based navigation for a payments dashboard: type a goal, and IntentOS validates it, checks permissions, and operates the **real application**, instead of answering in a chat box.

[![Live demo](https://img.shields.io/badge/Live_demo-intentos--six.vercel.app-2f7d5b?style=for-the-badge)](https://intentos-six.vercel.app)
[![Demo video](https://img.shields.io/badge/Demo_video-watch-e0607f?style=for-the-badge)]([ADD_VIDEO_LINK_HERE](https://drive.google.com/file/d/1ImDRMk2UlfDtZ9ULRvWKsoDp6PvwN28C/view?usp=sharing))

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Neon_PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Groq](https://img.shields.io/badge/Groq_LLM-F55036)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

**SpectoV National Hackathon (SNH'26) · Track 2: Web Development · Challenge SNH-WD-05 "WebIntentOS" · Solo submission**

</div>

---

## Screenshots

**One sentence in, a visible plan out.** The command panel shows each step (understand, validate, permission, apply, verify) and the app navigates to the filtered page.

![Intent-driven navigation with step list](docs/screenshots/navigation.png)

| Matching results, filters set in the URL | Dashboard insights |
|---|---|
| ![Results](docs/screenshots/results.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| Simulated Viewer / Admin roles | Admin CSV export |
|---|---|
| ![Roles](docs/screenshots/roles.png) | ![Export](docs/screenshots/export.png) |

| Transaction root-cause view | Audit trail |
|---|---|
| ![Detail](docs/screenshots/transaction-detail.png) | ![Audit logs](docs/screenshots/audit-logs.png) |

---

## The problem

Websites expect people to know the site's structure: open a menu, open a page, search, filter, export. People think in **goals** instead:

> *"Show me failed payments from November."*

## The idea

IntentOS turns a sentence into real actions in the app. The language model only **suggests** what to do. The server validates the suggestion, checks permissions, and only then does the app change, with every step recorded.

```text
 "Analyze these failures"
        │
        ▼
 ┌──────────────┐   ┌───────────────┐   ┌────────────────┐   ┌────────────────────┐
 │ Understand   │ → │ Validate AI   │ → │ Check          │ → │ Operate the real   │
 │ (LLM → JSON) │   │ output        │   │ permission     │   │ app (URL, queries) │
 └──────────────┘   └───────────────┘   └────────────────┘   └────────────────────┘
                                                                        │
                                              Verify result ← Audit log ┘
```

### Try these commands

| You type | What happens |
|---|---|
| `Show me failed payments from November` | The app **navigates** to `/transactions` with `status`, `from` and `to` filters applied in the URL |
| `Analyze these failures` | Uses the filters of the page you are on, then opens the **Failure Analysis** view (totals, breakdown by reason, most common reason) |
| `Export this` | **Admin:** confirmation dialog, then a CSV of exactly those rows. **Viewer:** denied and logged |
| `Refund payment REF-001` | **Refused.** No database query runs. The app offers **clarification buttons** to recover |
| `Show pending payments` | Ignores old filters, because the command doesn't refer to "these" |

---

## How it maps to the challenge

| Challenge requirement | In IntentOS |
|---|---|
| Understand user intent | Groq LLM (`openai/gpt-oss-120b`) returns structured JSON from natural language |
| Convert intent into executable actions | Validated intents set the real page state: URL filters, analysis view, export |
| Validate permissions | Server-side Viewer/Admin checks in the AI and CSV export routes (simulated roles) |
| Construct a workflow | Each command runs a visible step list: understand, validate, permission, apply or analyse, verify |
| Execute permitted actions | Search, failure analysis and CSV export, on the live database |
| Detect failures | Invalid or unsupported AI output, bad dates, denied actions and server errors are caught and reported |
| Recover or request clarification | An unclear command returns a question with one-click options (Admin also sees Export) |
| Provide an auditable action trail | Activity Logs: command, role, requested action, permission decision, outcome and the steps taken |

---

## Architecture

```mermaid
flowchart LR
  U([User command]) --> P[AI command panel]
  P -->|"POST /api/ai<br/>role header + page filters"| A["/api/ai route"]
  A --> G["Groq LLM<br/>intent as JSON"]
  G --> V{"Validator<br/>intents, statuses,<br/>real dates"}
  V -- "invalid / unknown" --> C["Clarification options<br/>(422) + audit log"]
  V -- valid --> R{"Role check"}
  R -- "Viewer exports" --> D["403 denied<br/>+ audit log"]
  R -- allowed --> X["Execute"]
  X -- "search / analysis" --> N["navigation URL"]
  X -- export --> E["CSV (Admin + confirm)"]
  N --> T["Transactions page<br/>reads filters from URL"]
  T --> DB[("Neon PostgreSQL<br/>via Prisma")]
  A --> L[("ActivityLog<br/>audit trail")]
```

### One follow-up command, step by step

```mermaid
sequenceDiagram
  actor U as User
  participant UI as Transactions page + AI panel
  participant API as /api/ai
  participant LLM as Groq
  participant DB as PostgreSQL

  U->>UI: "Show failed payments from November"
  UI->>API: command + role
  API->>LLM: interpret
  LLM-->>API: JSON intent
  API->>API: validate + permission check
  API-->>UI: navigation URL + steps
  UI->>UI: router.push(?status=FAILED&from=…&to=…)
  UI->>DB: page query with URL filters
  U->>UI: "Analyze these failures"
  UI->>API: command + current page filters as context
  API-->>UI: navigation URL with analyze=1
  UI->>DB: failure totals grouped in SQL
```

**Key design decision:** the model never writes SQL and never touches the database. Everything it returns goes through `src/lib/intent/validate.ts` first. Context from the page is validated the same way, because the client is not trusted either.

---

## Features

- **Intent-driven navigation:** commands change the real page through URL filters (`status`, `q`, `from`, `to`)
- **Follow-up commands:** "these" and "this" reuse the current page's filters
- **Failure analysis in SQL:** count, total amount, grouped by reason, ties handled, percentages that add up to 100
- **Validation layer:** allowlisted intents and statuses, real calendar dates, `from` ≤ `to`, length limits
- **Safe refusal:** unsupported commands never reach the database
- **Clarification options:** one-click recovery after a refused command
- **Simulated roles:** Viewer can search and analyse, Admin can also export, after confirmation
- **Step-by-step plan view:** each command shows what was understood, validated, permitted, applied and verified
- **Audit trail:** every command, denial and export is logged with role, decision and outcome
- **CSV export** with the same filters, plus a dashboard with totals and charts
- **Dark theme** with a Playfair Display / DM Sans type pairing

---

## Important: roles are simulated

The Viewer/Admin switcher exists to **demonstrate permission validation logic**. It is **not authentication**. The role travels in a request header, the server falls back to Viewer when it is missing, and a determined client could forge it. A production system would put real authentication (sessions or OAuth) in front of the same policy layer. The app shows a banner that says so.

## Data

All data is **fake sample data** created by `prisma/seed.ts`: 8 hand-written transactions plus 120 generated ones (128 in total, 27 failed, spread over October to early December 2026). Nothing is connected to a real bank or payment gateway. In production, transactions would arrive from a payment gateway through webhooks.

---

## Run locally

```bash
git clone https://github.com/gyantik/intentos.git
cd intentos
npm install
```

Create a `.env` file:

```bash
DATABASE_URL="postgresql://..."   # Neon connection string
GROQ_API_KEY="..."                # from console.groq.com
```

```bash
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

Open http://localhost:3000.

## Demo script (3 minutes)

1. **Viewer:** `Show me failed payments from November`. The page navigates with filters applied.
2. `Analyze these failures`. The Failure Analysis view opens for the same filters.
3. `Export this`. Denied, with the steps showing the failed permission check.
4. `Refund payment REF-001`. Refused, with clarification buttons. Click one to recover.
5. **Switch to Admin**, `Export this`, confirm, and the CSV downloads.
6. Open **Activity Logs** to see every command, role, decision and outcome.

---

## Known limitations and roadmap

- The step list uses a fixed template, not a plan composed per request.
- Context across commands is limited to the filters on the current page. There is no conversation memory.
- Verification checks the result count. It does not re-read the page state after navigation.
- Every action is read-only. There is no write action yet (for example an Admin-only "add transaction" with confirmation).
- Roles are simulated, as described above.
- One domain (payments) and sample data only.

**Next steps:** Admin-only write actions with confirmation, real authentication, a plan composed per request, and webhook ingestion of real transactions.

---

## Third-party tools and AI disclosure

- **Groq API** with the `openai/gpt-oss-120b` model interprets user intents. It only produces structured JSON, which is validated before anything uses it.

- **Dataset:** fake transactions generated for this project. No real personal or payment data is used.

<div align="center">

Built solo for SNH'26 by **Gyanti** · [GitHub](https://github.com/gyantik/intentos)

</div>