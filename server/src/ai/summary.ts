// End-of-innings summary. Code finds 3 highlights; the AI may only rephrase them.
import { pool } from "../db";
import { latestBalls } from "../live/store";
import type { Ball } from "../shared/scoreboard";
import { llm } from "./llm";

const best = (balls: Ball[], name: (b: Ball) => string, value: (b: Ball) => number) => {
  const sums = new Map<string, number>();
  for (const b of balls) sums.set(name(b), (sums.get(name(b)) ?? 0) + value(b));
  return [...sums].sort((a, b) => b[1] - a[1])[0];
};

export function highlights(balls: Ball[]) {
  const [batter, runs] = best(balls, (b) => b.batter, (b) => b.runsBat);
  const [bowler, wickets] = best(balls, (b) => b.bowler, (b) => (b.wicket ? 1 : 0));
  const [over, overRuns] = best(balls, (b) => String(b.over), (b) => b.runsBat + b.extras);
  return {
    names: [batter, bowler],
    text: `Top scorer: ${batter} with ${runs}. Best bowler: ${bowler}, wickets: ${wickets}. Biggest over: over ${over} with ${overRuns} runs.`,
  };
}

// The AI version must keep both names and use no new numbers.
export function keepsFacts(line: string, facts: { names: string[]; text: string }): boolean {
  const known: string[] = facts.text.match(/\d+/g) ?? [];
  return facts.names.every((n) => line.includes(n)) && known.every((n) => line.includes(n)) && (line.match(/\d+/g) ?? []).every((n) => known.includes(n));
}

export async function summarise(last: Ball, publish: (data: object) => void) {
  const balls = (await latestBalls(last.matchId, 600)).filter((b) => b.game === last.game && b.innings === last.innings);
  const facts = highlights(balls);
  const line = await llm(`Rewrite these cricket innings highlights as 3 short lively sentences. Add no facts or numbers: ${facts.text}`, 4000);
  const text = `Innings ${last.innings}: ${line && keepsFacts(line, facts) ? line : facts.text}`;
  await pool.query("UPDATE matches SET summary = $1 WHERE id = $2", [text, last.matchId]);
  publish({ type: "summary", text });
}
