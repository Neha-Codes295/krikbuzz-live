# Krikbuzz Live
A real-time cricket match centre for phones, running an endless simulated T20 match.

Live: https://krikbuzz-live-bi95.onrender.com

## Test logins
| Role | Email | Password |
|---|---|---|
| Fan | fan@krikbuzz.test | KrikDemo-Fan-2026 |
| Admin | admin@krikbuzz.test | KrikDemo-Admin-2026 |

## Setup
Node 22 and a Postgres database.

    npm install
    cp server/.env.example server/.env   # then fill it in
    npm run build
    cd server && node --env-file=.env dist/index.js

## Tests
- `npm test` (use a test database: set DATABASE_URL, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD)
- `npm run contract -w server -- <url>` checks the API contract (admin login read from server/.env)
- `npm run loadtest -w server -- <url>` runs 50 WebSocket clients and a reconnect check

## Feature status
| Item | Status |
|---|---|
| M1 Auth and roles | Done |
| M2 Ball storage and scoreboard | Done |
| M3 Realtime and replay | Done |
| M4 Predictions and leaderboard | Done |
| M5 Chat, rate limit, moderation | Done |
| M6 Commentary and Ask the match | Done. Most commentary uses templates to stay within the free AI quota |
| M7 Product quality | Done: mobile layout, loading, empty and error states, labels and live regions |
| G1 Redis pub/sub | Not built |
| G2 Innings summary | Done |
| PWA offline scorecard | Done |
| Wicket notifications | Done while the app is open (not server push) |
| Voice Ask | Done in browsers with speech recognition |

## AI usage log
- Claude (chat): wrote the code, tests and documents in phases from my plan.
- Me: planned the project, ran and deployed it (Codespaces, Neon, Render), and tested on a phone.
- Gemini (at runtime): commentary lines, question classification and chat moderation.
