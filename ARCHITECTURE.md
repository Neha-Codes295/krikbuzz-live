# Architecture

```mermaid
flowchart LR
  Phone[React app] -- REST --> S[Node: Express + ws]
  S -- WebSocket --> Phone
  Sim[Simulator] --> S
  S --> DB[(Neon Postgres)]
  S --> AI[Gemini]
```
One Render service serves the API, WebSocket and web app, so there is one URL.

## Data model
- users (email unique, bcrypt hash, role fan or admin)
- matches, balls (primary key match_id + seq)
- predictions (unique per user, match, game, innings, over)
- chat_messages (blocked messages are kept, never shown)

The demo repeats under one match id, so `game` counts the loops.

## Life of a ball
The next ball is derived from the last one, saved, then broadcast. Commentary runs afterwards and is not awaited.

## Replay
The client reconnects with `since=<last seq>`. The server holds new balls, sends the missed ones (memory buffer of 500, else the database), then the held ones without duplicates.

## Predictions
The server decides which over is open. Saving a prediction runs in the same queue as ball delivery. Exact bucket 10, adjacent 3, else 0.

## AI grounding
- Ask: the AI only returns an intent and player name (keywords if it is down). Code reads the balls and writes the answer.
- Commentary: the prompt holds one ball's data; lines with unsupported numbers or events are replaced by a template.
- Moderation: word rules first, then an AI yes/no with a 2 s timeout.

## At 100,000 fans
One process breaks first (sockets, memory, send CPU). Next step: several instances behind a load balancer with Redis pub/sub, and shared rate limits.

## Trade-offs
| Choice | Why | Cost |
|---|---|---|
| One service | One URL, WebSockets work without a proxy | Web and API scale together |
| Native ws, no Redis | Less to run for one instance | Cannot scale out yet |
| Save, then broadcast | No fan sees a ball that could be lost | A small database delay per ball |
| Templates behind the AI | Feed works when the quota runs out | Plainer commentary |
| Code writes Ask answers | No invented numbers | Only fixed kinds of question |
| Hand-written service worker | Small and easy to explain | Caches only the app and last scorecard |

## Known limits
- During a deploy, old and new instances briefly overlap; a duplicate seq is rejected and the new one reloads.
- A restart at the moment an over ends can leave its predictions unscored.
- Rate limits are held in memory.
- Only the latest 10 games of balls are kept.
- Constant writes may exceed Neon's free compute hours within a month.
