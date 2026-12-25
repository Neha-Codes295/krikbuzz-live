// "Ask the match". The AI only picks WHAT is being asked. Code reads the data and
// writes the answer, so the AI cannot invent a number.
import { z } from "zod";
import { pool } from "../db";
import { latestBalls } from "../live/store";
import { computeScoreboard, type Ball } from "../shared/scoreboard";
import { llm } from "./llm";

const INTENTS = ["top_scorer", "top_wicket_taker", "current_score", "run_rate", "required_rate",
  "last_over", "boundaries_count", "player_runs", "player_wickets", "fall_of_wickets", "unsupported"] as const;
type Intent = (typeof INTENTS)[number];
const choice = z.object({ intent: z.enum(INTENTS), player: z.string().nullish() });
export const REFUSAL = "I can only answer from this match's recorded balls, such as the score, top scorer or wickets.";

// Used when the AI is unavailable.
function byKeywords(q: string, players: string[]): { intent: Intent; player?: string } {
  const player = players.find((p) => new RegExp(`\\b${p}\\b`, "i").test(q));
  const rules: [RegExp, Intent][] = [
    [/\b(will|predict|career|yesterday|last (match|game|year))\b/i, "unsupported"],
    [/top|most|highest/i, /wicket|bowler/i.test(q) ? "top_wicket_taker" : "top_scorer"],
    [/required|need/i, "required_rate"],
    [/run ?rate/i, "run_rate"],
    [/last over/i, "last_over"],
    [/boundar|fours|sixes/i, "boundaries_count"],
    [/wickets? (fell|fallen)|fall of|who (is|got) out/i, "fall_of_wickets"],
  ];
  const hit = rules.find(([rule]) => rule.test(q));
  if (hit) return { intent: hit[1], player };
  if (player) return { intent: /wicket/i.test(q) ? "player_wickets" : "player_runs", player };
  return { intent: /score/i.test(q) ? "current_score" : "unsupported" };
}

const total = (balls: Ball[], name: (b: Ball) => string, value: (b: Ball) => number) => {
  const sums = new Map<string, number>();
  for (const b of balls) sums.set(name(b), (sums.get(name(b)) ?? 0) + value(b));
  return [...sums].sort((a, b) => b[1] - a[1]);
};

export function answerFrom(balls: Ball[], intent: Intent, player?: string | null): string {
  const s = computeScoreboard(balls);
  if (!s) return REFUSAL;
  const scorers = total(balls, (b) => b.batter, (b) => b.runsBat);
  const takers = total(balls, (b) => b.bowler, (b) => (b.wicket ? 1 : 0));
  const inningsBalls = balls.filter((b) => b.innings === s.innings);
  switch (intent) {
    case "top_scorer": return `${scorers[0][0]} is the top scorer with ${scorers[0][1]} runs.`;
    case "top_wicket_taker": return takers[0][1] ? `${takers[0][0]} has the most wickets: ${takers[0][1]}.` : "No wickets yet in this match.";
    case "current_score": return `The score is ${s.runs}/${s.wickets} after ${s.overs} overs.`;
    case "run_rate": return `The run rate is ${s.runRate}.`;
    case "required_rate": return s.requiredRate === null ? "There is no required rate right now." : `The required rate is ${s.requiredRate}.`;
    case "last_over": {
      const last = balls[balls.length - 1];
      const overNo = last.legal && last.legalBalls % 6 === 0 ? last.over : last.over - 1;
      const over = inningsBalls.filter((b) => b.over === overNo);
      return over.length ? `Over ${overNo} went for ${over.reduce((n, b) => n + b.runsBat + b.extras, 0)} runs.` : "No over has been completed in this innings.";
    }
    case "boundaries_count": return `This match has ${balls.filter((b) => b.runsBat === 4).length} fours and ${balls.filter((b) => b.runsBat === 6).length} sixes.`;
    case "player_runs": {
      const row = scorers.find(([name]) => name === player);
      return row ? `${row[0]} has scored ${row[1]} runs.` : REFUSAL;
    }
    case "player_wickets": {
      const row = takers.find(([name]) => name === player);
      return row ? `${row[0]} has taken ${row[1]} wickets.` : REFUSAL;
    }
    case "fall_of_wickets": {
      const out = inningsBalls.filter((b) => b.wicket).map((b) => `${b.batter} at ${b.totalRuns}`);
      return out.length ? `Wickets this innings: ${out.join(", ")}.` : "No wickets have fallen this innings.";
    }
    default: return REFUSAL;
  }
}

export async function askMatch(matchId: string, question: string): Promise<string> {
  const { rows } = await pool.query("SELECT COALESCE(max(game), 0) AS game FROM balls WHERE match_id = $1", [matchId]);
  const balls = (await latestBalls(matchId, 600)).filter((b) => b.game === rows[0].game);
  const players = [...new Set(balls.flatMap((b) => [b.batter, b.nonStriker, b.bowler]))];
  const reply = await llm(
    `Classify a question about the current cricket match. Reply with JSON only: {"intent": one of ${JSON.stringify(INTENTS)}, "player": name or null}. ` +
    `Use "unsupported" for anything about the future, other matches or non-match topics. Players: ${players.join(", ")}. Question: ${JSON.stringify(question)}`, 3000);
  let picked: z.infer<typeof choice> | undefined;
  try {
    picked = choice.parse(JSON.parse(reply!.replace(/```json|```/g, "")));
  } catch {
    picked = byKeywords(question, players);
  }
  return answerFrom(balls, picked.intent, picked.player);
}
