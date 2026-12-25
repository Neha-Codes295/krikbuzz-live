# Decisions
- One service: Express serves the API, WebSocket and built web app.
- Over numbers are 1-based in ball data and predictions. TODO: confirm with the brief.
- GET /api/matches returns { "matches": [...] }. TODO: confirm with the brief.
- Ask does not require login; predictions and chat do. TODO: confirm with the brief.
- Schema is idempotent SQL run at startup.
- Express 5, so errors in async routes reach the error handler.
- Render build command: npm install --include=dev && npm run build (plain install skips build tools when NODE_ENV=production).
