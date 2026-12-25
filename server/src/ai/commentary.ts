// One line per ball. Runs after the ball is broadcast, so it never delays the feed.
import { pool } from "../db";
import type { Ball } from "../shared/scoreboard";
import { llm } from "./llm";

export function templateLine(b: Ball): string {
  const who = `${b.bowler} to ${b.batter}`;
  if (b.wicket) return `${who}: OUT, ${b.dismissal}!`;
  if (b.extraType) return `${who}: ${b.extraType}, ${b.runsBat + b.extras} added.`;
  if (b.runsBat === 6) return `${who}: SIX, high over the rope!`;
  if (b.runsBat === 4) return `${who}: FOUR, races to the boundary!`;
  return b.runsBat === 0 ? `${who}: dot ball.` : `${who}: ${b.runsBat} taken.`;
}

// Rejects a line that states something this ball's data does not support.
export function isFaithful(line: string, b: Ball): boolean {
  const known = [b.runsBat, b.extras, b.runsBat + b.extras, b.totalRuns, b.totalWickets, b.over, b.ballInOver];
  const numbersOk = (line.match(/\d+/g) ?? []).every((n) => known.includes(Number(n)));
  if (/\bsix\b/i.test(line) && b.runsBat !== 6) return false;
  if (/\bfour\b/i.test(line) && b.runsBat !== 4) return false;
  if (/\b(wicket|bowled|caught|lbw)\b/i.test(line) && !b.wicket) return false;
  return numbersOk && line.length <= 160;
}

let calls: number[] = []; // keeps commentary inside the free quota

export async function comment(b: Ball, hasFans: boolean, publish: (data: object) => void) {
  let text = templateLine(b);
  let source = "template";
  calls = calls.filter((t) => Date.now() - t < 60_000);
  if (hasFans && calls.length < 8) {
    calls.push(Date.now());
    const data = { bowler: b.bowler, batter: b.batter, runsBat: b.runsBat, extras: b.extras,
      extraType: b.extraType, wicket: b.wicket, dismissal: b.dismissal, score: b.totalRuns, wickets: b.totalWickets };
    const line = await llm(
      `Write one short, lively cricket commentary line (under 20 words) for this ball. Use only this data, add no other facts: ${JSON.stringify(data)}`, 3000);
    if (line && isFaithful(line, b)) [text, source] = [line, "ai"];
  }
  await pool.query(
    "UPDATE balls SET commentary = $1, commentary_source = $2 WHERE match_id = $3 AND seq = $4",
    [text, source, b.matchId, b.seq]);
  publish({ type: "commentary", seq: b.seq, text, source });
}
