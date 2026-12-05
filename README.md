# IntentOS

**Intent-based navigation for a payments dashboard.** Type what you want, and IntentOS validates the request, checks permissions, and operates the real application, instead of answering in a chat box.

> SpectoV National Hackathon (SNH'26) · Track 2: Web Development · Challenge **SNH-WD-05: WebIntentOS** · Solo submission

- **Live demo:** `<https://intentos-six.vercel.app/>`
- **Demo video:** `<ADD YOUR VIDEO LINK>`

---

## The problem

Websites expect users to know the site's structure: open a menu, open a page, search, filter, export. People think in goals instead: *"Show me failed payments from November."*

## What IntentOS does

The user types a goal. The system:

1. **Interprets** the intent with an LLM and converts it into structured JSON.
2. **Validates** that JSON on the server (allowed intents, statuses, real calendar dates). Unsupported or unclear commands are **refused, not guessed**.
3. **Checks permissions** (simulated Viewer / Admin roles).
4. **Operates the real app.** For searches, it navigates to `/transactions` with the filters applied in the URL, the same state a person would set by hand.
5. **Records an audit trail** of the command, role, requested action, permission decision and outcome.

### Example

| Command | Result |
|---|---|
| `Show me failed payments from November` | Navigates to `/transactions?status=FAILED&from=2026-11-01&to=2026-11-30` |
| `Analyze failed payments from November` | Failure analysis (totals, breakdown by reason, most common reason) calculated in SQL |
| `Export failed payments from November` | Admin: confirmation dialog, then CSV download. Viewer: denied and logged |
| `Refund payment REF-001` | Refused. No database search runs, and the refusal is logged |

## How it maps to the challenge

| Challenge requirement | In IntentOS |
|---|---|
| Intent interpretation | Groq LLM returns structured JSON from natural language |
| Workflow generation | Validated intent and actions become a navigation or analysis workflow. *A visible step-by-step plan view is on the roadmap.* |
| Permission validation | Server-side role and confirmation checks in the AI and CSV export APIs |
| Application/API execution | Real navigation (`router.push` with URL filters), database queries, CSV export |
| State verification | Filters are validated before use; results are counted and shown. *Post-action verification is partial (see limitations).* |
| Failure handling | Invalid AI output, unsupported commands and denied actions return clear messages and are logged |
| Action history | Activity Logs page with command, role, requested action, decision and outcome |

## Architecture

```mermaid
flowchart LR
  U[User command] --> P[AI command panel]
  P -->|POST /api/ai + role header| A[/api/ai route/]
  A --> G[Groq LLM: intent JSON]
  G --> V{Validator}
  V -->|invalid / UNKNOWN| R[Refuse + log AI_COMMAND_REJECTED]
  V -->|valid| C{Role check}
  C -->|Viewer exports| D[Deny 403 + log]
  C -->|allowed| X[Execute]
  X -->|search| N[navigation.url]
  X -->|analysis / report| Q[(Neon PostgreSQL via Prisma)]
  N --> T[Router push to /transactions?filters]
  T --> Q
  A --> L[(ActivityLog audit trail)]
```

**Key design decision:** the LLM only *suggests*. It never writes SQL and never touches the database. Everything it returns passes through `src/lib/intent/validate.ts` before any query, URL or action is built.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · PostgreSQL on Neon · Prisma 7 · Groq API (`openai/gpt-oss-120b`) · Vercel

## Features

- AI command box with intent interpretation and explanation
- Intent-driven navigation to the filtered Transactions page (status, customer/reference search, `from` and `to` dates)
- Server-side validation of AI output (allowlisted intents/statuses, real dates, `from` ≤ `to`)
- Unsupported commands are blocked before any database query
- Failure analysis calculated with SQL aggregates (count, total, grouped by reason, ties handled)
- CSV export with the same filters
- Simulated Viewer / Admin roles with a global role switcher
  - Viewer: search, view, analyse. Cannot export.
  - Admin: can export, after a confirmation step
- Permission-denied attempts are logged
- Activity Logs with audit fields: original command, role, requested action, permission decision, outcome
- Dashboard with totals and charts, transaction detail page with failure information

## Important: roles are simulated

The Viewer / Admin switcher exists to **demonstrate permission validation logic**. It is **not authentication**. The role is sent in a request header, and the server defaults to Viewer when it is missing, but a determined client could forge it. A production system would use real authentication (sessions or OAuth) in front of the same policy layer. The app shows a banner stating this.

## Data

All data is **fake sample data** seeded by `prisma/seed.ts` (8 transactions). Nothing is connected to a real bank or payment gateway.

## Run locally

```bash
git clone https://github.com/gyantik/intentos.git
cd intentos
npm install
```

Create `.env`:

```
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

## Try it

1. Type `Show me failed payments from November`. The app navigates to the filtered Transactions page.
2. Type `Refund payment REF-001`. The command is refused and logged.
3. As **Viewer**, type `Export failed payments from November`. The export is denied.
4. Switch to **Admin** and export. Confirm the dialog and the CSV downloads.
5. Open **Activity Logs** to see the commands, roles and decisions.

## Known limitations and roadmap

- Only plain searches navigate. Analysis and report commands still show their results inside the command panel.
- No visible multi-step plan yet, and no follow-up questions for unclear commands (the app refuses and suggests an example).
- No context across commands ("analyse *these* failures") yet.
- Small seed dataset (8 records).
- Simulated roles only, as noted above.

Next steps: a step-by-step plan view with per-step verification, conversational follow-ups, and real authentication.

## Third-party tools and AI disclosure

- **Groq API** with the `openai/gpt-oss-120b` model interprets user intents. It is used only to produce structured JSON, which is validated before use.
- **Next.js, React, Tailwind CSS, Prisma, Neon PostgreSQL, Vercel** for the application, database and hosting.
- **AI-assisted development:** GitHub Copilot and Claude (Anthropic) were used for planning, code suggestions and review. The author reviewed and tested the code and can explain the implementation.
- **Dataset:** fake transactions created for this project. No real personal or payment data is used.

Built solo for SNH'26 by Gyanti.