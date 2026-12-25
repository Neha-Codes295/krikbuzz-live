// Next-over prediction, leaderboard and chat.
import { useState, type FormEvent } from "react";
import { BUCKETS, openOver, type Ball } from "../../server/src/shared/scoreboard";
import { saved } from "./Account";
import type { useLiveMatch } from "./useLiveMatch";

type Live = ReturnType<typeof useLiveMatch>;

export function Fans({ last, chat, board }: { last: Ball | null; chat: Live["chat"]; board: Live["board"] }) {
  const session = saved();
  const open = openOver(last);
  const key = open ? `${open.game}.${open.innings}.${open.over}` : "";
  const [picked, setPicked] = useState({ key: "", note: "" });
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  async function post(path: string, body: object) {
    try {
      const res = await fetch(`/api/matches/demo/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.token}` },
        body: JSON.stringify(body),
      });
      return res.ok ? "" : ((await res.json()).error as string);
    } catch {
      return "Could not reach the server. Try again.";
    }
  }

  async function predict(bucket: string) {
    const problem = await post("predictions", { innings: open!.innings, over: open!.over, bucket });
    setPicked({ key, note: problem || `Saved: ${bucket} runs` });
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const problem = await post("chat", { text });
    setError(problem);
    if (!problem) setText("");
  }

  return (
    <>
      <h2>Predict over {open?.over ?? "(innings closing)"}</h2>
      {!session ? <p>Log in to predict and chat.</p> : open && (
        <p>{BUCKETS.map((b) => <button key={b} disabled={picked.key === key} onClick={() => predict(b)}>{b} runs</button>)}</p>
      )}
      <p role="status">{picked.key === key ? picked.note : ""}</p>

      <h2>Leaderboard</h2>
      {board.length === 0 ? <p>No points yet. Predict an over to get on the board.</p> : (
        <ol>{board.slice(0, 10).map((row) => (
          <li key={row.userId}>{row.userId === session?.user.id ? <strong>{row.name} (you)</strong> : row.name}: {row.points}</li>
        ))}</ol>
      )}

      <h2>Fan chat</h2>
      {chat.length === 0 && <p>No messages yet.</p>}
      <ul className="chat" aria-live="polite">{chat.slice(-8).map((m) => <li key={m.id}><strong>{m.name}:</strong> {m.text}</li>)}</ul>
      {session && (
        <form onSubmit={send}>
          <label>Message<input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} required /></label>
          <button type="submit">Send message</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </>
  );
}
