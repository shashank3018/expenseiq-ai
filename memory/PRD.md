# ExpenseIQ AI – PRD

## Problem Statement
Build a production-ready AI-powered personal-finance dashboard (expense tracking, budgets, savings goals, investments, AI insights, OCR receipts, voice expense entry, AI chatbot).

## Architecture
- Backend: FastAPI + MongoDB (motor)
- Frontend: React + Tailwind + shadcn/ui + Recharts + Framer Motion
- Auth: JWT (email/password) + Emergent-managed Google OAuth
- AI: OpenAI GPT-5.2 (insights/chat/voice parsing) + gpt-4o-mini (receipt OCR vision) via Emergent Universal LLM Key

## Implemented (2026-02-04)
- Email/password signup + login with bcrypt + JWT
- Emergent Google Auth (session cookie + DB session_token)
- Expenses CRUD (add/edit/delete/list)
- Monthly budgets (global + per-category) with 70/90/100 warning levels
- Savings goals CRUD with progress tracking
- Stock module: search, watchlist, 30-day history, SIP calculator (MOCKED price feed — no Alpha Vantage key)
- Analytics endpoints: summary, categories pie, daily trend, monthly income vs expense
- AI insights engine (overspend prediction, trend analysis, category alerts, goal updates)
- AI chatbot with user financial context
- Voice expense parser (browser SpeechRecognition + LLM JSON parse)
- Receipt OCR (image upload → LLM vision → structured expense)
- CSV export
- Dark/light mode, responsive sidebar + bottom nav, premium fintech UI

## MOCKED / Limitations
- Stock prices are mocked (deterministic per-minute drift) — user did not provide Alpha Vantage key
- Email notifications not implemented (in-app only via insights/toast)
- PDF/Excel export not implemented; CSV implemented
- Browser SpeechRecognition only (no Whisper STT yet)

## Database Collections
- users, user_sessions, expenses, budgets, goals, watchlists

## Backlog / Next
- P1: Real stock API (Alpha Vantage / Finnhub) when key available
- P1: Email reports via Resend/SendGrid
- P2: PDF/Excel export
- P2: Recurring expense automation cron
- P2: Gamification badges UI
