// The match page: sticky scoreboard, this over, and the ball-by-ball feed.
import { createRoot } from "react-dom/client";
import { oversText, type Ball } from "../../server/src/shared/scoreboard";
import { Account } from "./Account";
import { Ask } from "./Ask";
import { Fans } from "./Fans";
import { useLiveMatch } from "./useLiveMatch";
import "./style.css";

// Short label for a ball, so meaning never depends on colour alone.
function label(b: Ball) {
  if (b.wicket) return "W";
  const extra = { wide: "wd", noball: "nb", bye: "b", legbye: "lb" };
  return b.extraType ? `${b.runsBat + b.extras}${extra[b.extraType]}` : String(b.runsBat);
}
const kind = (b: Ball) => (b.wicket ? "out" : b.runsBat >= 4 ? "four" : "");
const describe = (b: Ball) =>
  b.wicket ? `Out, ${b.dismissal}` : b.extraType ? `${b.extras + b.runsBat} runs (${b.extraType})` : `${b.runsBat} ${b.runsBat === 1 ? "run" : "runs"}`;

function App() {
  const { match, balls, lines, chat, board, online, failed, retry } = useLiveMatch();
  const last = balls[balls.length - 1];

  if (failed && !last) {
    return <main><p role="alert">Could not load the match.</p><button onClick={retry}>Try again</button></main>;
  }
  const team = last && match ? (last.innings === 1 ? match.teamA : match.teamB) : "";
  const thisOver = balls.filter((b) => b.game === last?.game && b.innings === last.innings && b.over === last.over);
  const rate = last?.legalBalls ? (last.totalRuns / (last.legalBalls / 6)).toFixed(2) : "0.00";
  const needed = last?.target ? Math.max(last.target - last.totalRuns, 0) : null;

  return (
    <main>
      <h1>Krikbuzz Live</h1>
      <p>{match ? `${match.teamA} v ${match.teamB}` : "Loading match"}</p>
      <p role="status" className="status">{online ? "Live" : failed ? "Offline: showing the last saved score" : "Reconnecting…"}</p>
      {"Notification" in window && Notification.permission === "default" && (
        <button onClick={(e) => { const button = e.currentTarget; Notification.requestPermission().then(() => button.remove()); }}>
          Notify me of wickets
        </button>
      )}

      <section className="board" aria-live="polite" aria-label="Score">
        {!last ? <div className="skeleton" role="status">Loading score…</div> : (
          <>
            <h2>{team}</h2>
            <p className="score">{last.totalRuns}/{last.totalWickets}</p>
            <p>{oversText(last.legalBalls)} overs, run rate {rate}</p>
            {needed !== null && (
              <p>Target {last.target}: {needed} needed from {120 - last.legalBalls} balls</p>
            )}
            <ol className="over" aria-label="This over">
              {thisOver.map((b) => <li key={b.seq} className={kind(b)}>{label(b)}</li>)}
            </ol>
          </>
        )}
      </section>

      {match?.summary && <p><strong>Innings summary.</strong> {match.summary}</p>}
      <Account />
      <Ask />
      <Fans last={last ?? null} chat={chat} board={board} />

      <h2>Ball by ball</h2>
      <ul className="feed">
        {[...balls].reverse().slice(0, 60).map((b) => (
          <li key={b.seq}>
            <span className={`chip ${kind(b)}`}>{label(b)}</span>
            <span><strong>{b.over - 1}.{b.ballInOver}</strong> {lines[b.seq] ?? `${b.bowler} to ${b.batter}. ${describe(b)}`}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

navigator.serviceWorker?.register("/sw.js").catch(() => {});
createRoot(document.getElementById("root")!).render(<App />);
