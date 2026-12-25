// Keeps the ball list live: connect, remember the last seq, reconnect, replay.
import { useEffect, useState } from "react";
import type { Ball } from "../../server/src/shared/scoreboard";

export interface Match { id: string; teamA: string; teamB: string; lastSeq: number }

export function useLiveMatch() {
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chat, setChat] = useState<{ id: number; name: string; text: string }[]>([]);
  const [board, setBoard] = useState<{ rank: number; userId: number; name: string; points: number }[]>([]);
  const [lines, setLines] = useState<Record<number, string>>({});
  const [online, setOnline] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ws: WebSocket | undefined;
    let timer: number;
    let lastSeq = 0;
    let retries = 0;
    let stopped = false;

    function connect() {
      const scheme = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=demo&since=${lastSeq}`);
      ws.onopen = () => {
        retries = 0;
        setOnline(true);
        fetch(`/api/matches/demo/balls?since=${Math.max(lastSeq - 40, 0)}`).then((r) => r.json()).then((d) =>
          setLines((old) => ({ ...old, ...Object.fromEntries(d.balls.filter((b: Ball) => b.commentary).map((b: Ball) => [b.seq, b.commentary])) }))).catch(() => {});
        // Reload these on every connect, so nothing sent while offline is lost.
        fetch("/api/matches/demo/chat").then((r) => r.json()).then((d) => setChat(d.messages)).catch(() => {});
        fetch("/api/matches/demo/leaderboard").then((r) => r.json()).then((d) => setBoard(d.leaderboard)).catch(() => {});
      };
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "commentary") return setLines((old) => ({ ...old, [msg.seq]: msg.text }));
        if (msg.type === "chat") return setChat((old) => [...old.slice(-29), msg.message]);
        if (msg.type === "leaderboard") return setBoard(msg.leaderboard);
        if (msg.type !== "ball" || msg.seq <= lastSeq) return; // ignore duplicates
        lastSeq = msg.seq;
        setBalls((old) => [...old.slice(-199), msg]);
      };
      ws.onclose = () => {
        if (stopped) return;
        setOnline(false);
        // Wait longer each time, with randomness so fans do not all return at once.
        const delay = Math.min(500 * 2 ** retries++, 10_000) * (0.5 + Math.random());
        timer = window.setTimeout(connect, delay);
      };
    }

    setFailed(false);
    fetch("/api/matches")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(({ matches }) => {
        if (stopped) return;
        const demo: Match = matches.find((m: Match) => m.id === "demo");
        setMatch(demo);
        lastSeq = Math.max(demo.lastSeq - 40, 0); // show the last few overs at once
        connect();
      })
      .catch(() => setFailed(true));

    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [attempt]);

  return { match, balls, lines, chat, board, online, failed, retry: () => setAttempt((n) => n + 1) };
}
