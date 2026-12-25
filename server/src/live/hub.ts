// WebSocket fan-out: /ws?matchId=demo&since=<seq>
import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { engine, type Message } from "./engine";

const MAX_BACKLOG_BYTES = 5_000_000; // drop a client that cannot keep up

export function attachHub(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
  const alive = new WeakSet<WebSocket>();

  wss.on("connection", async (ws, req) => {
    const params = new URL(req.url ?? "", "http://localhost").searchParams;
    if (params.get("matchId") !== "demo") return ws.close(1008, "Unknown match");
    const sinceText = params.get("since");
    const since = Number(sinceText);
    if (sinceText !== null && (!Number.isInteger(since) || since < 0 || since > 2_147_483_647)) {
      return ws.close(1008, "Bad since");
    }

    alive.add(ws);
    ws.on("pong", () => alive.add(ws));
    ws.on("error", () => ws.terminate());

    const send = (m: Message) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > MAX_BACKLOG_BYTES) return ws.terminate();
      ws.send(m.json);
    };

    // 1. Start holding live balls. 2. Send the missed ones. 3. Send the held
    // ones that were not already sent. 4. Go live. So: in order, no gaps.
    let held: Message[] | null = [];
    const unsubscribe = engine.subscribe((m) => (held ? held.push(m) : send(m)));
    ws.on("close", unsubscribe);

    try {
      let lastSent = 0;
      if (sinceText !== null) {
        for (const m of await engine.since(since)) {
          send(m);
          lastSent = m.seq;
        }
      }
      held.filter((m) => m.seq > lastSent).forEach(send);
      held = null;
    } catch (err) {
      console.error(err);
      ws.close(1011, "Replay failed");
    }
  });

  // Ping every 30s and remove connections that stopped answering.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, 30_000);
  wss.on("close", () => clearInterval(heartbeat));
  return wss;
}
