# ResolveDesk

> A small IT helpdesk web app for tracking support tickets and SLA compliance.

**All data in this application is synthetic. No real organisations, people, devices or network details are used.**

## Status

🚧 Under construction — Milestone M0 (project setup) complete.

## Tech Stack

- Next.js (App Router) with TypeScript (strict mode)
- PostgreSQL on Neon
- Drizzle ORM
- Better Auth (email + password)
- Zod (server-side validation)
- Tailwind CSS + shadcn/ui
- Recharts
- Vitest + Playwright
- GitHub Actions CI
- Vercel deployment

## Local Setup

```bash
git clone <repo-url>
cd resolvedesk
npm install
cp .env.example .env.local
# Fill in your Neon connection strings and secrets
npm run dev
```

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | TypeScript type check |
| `npm run test` | Run unit tests (watch mode) |
| `npm run test:ci` | Run unit tests (single run) |
| `npm run test:e2e` | Run Playwright E2E tests |

## AI Assistance

This project was built with AI assistance using Google Antigravity (Gemini). All code, architecture decisions, and tests were reviewed and approved by the repository owner.

## License

MIT
