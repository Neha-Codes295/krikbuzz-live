// All SQL for balls lives here.
import { pool } from "../db";
import type { Ball } from "../shared/scoreboard";

const SELECT = `SELECT seq, match_id AS "matchId", game, innings, over_no AS "over",
  ball_in_over AS "ballInOver", legal, batter, non_striker AS "nonStriker", bowler,
  runs_bat AS "runsBat", extras, extra_type AS "extraType", wicket, dismissal,
  total_runs AS "totalRuns", total_wickets AS "totalWickets",
  legal_balls AS "legalBalls", target, commentary, created_at AS "createdAt" FROM balls`;

const toBall = (row: any): Ball => ({ ...row, createdAt: row.createdAt.toISOString() });

export async function ballsSince(matchId: string, since: number): Promise<Ball[]> {
  const { rows } = await pool.query(
    `${SELECT} WHERE match_id = $1 AND seq > $2 ORDER BY seq`, [matchId, since]);
  return rows.map(toBall);
}

export async function latestBalls(matchId: string, limit: number): Promise<Ball[]> {
  const { rows } = await pool.query(
    `${SELECT} WHERE match_id = $1 ORDER BY seq DESC LIMIT $2`, [matchId, limit]);
  return rows.map(toBall).reverse();
}

export async function saveBall(b: Ball): Promise<void> {
  await pool.query(
    `INSERT INTO balls (match_id, seq, game, innings, over_no, ball_in_over, legal,
       batter, non_striker, bowler, runs_bat, extras, extra_type, wicket, dismissal,
       total_runs, total_wickets, legal_balls, target, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [b.matchId, b.seq, b.game, b.innings, b.over, b.ballInOver, b.legal, b.batter,
     b.nonStriker, b.bowler, b.runsBat, b.extras, b.extraType, b.wicket, b.dismissal,
     b.totalRuns, b.totalWickets, b.legalBalls, b.target, b.createdAt]);
}

// The demo never ends, so old games are removed to stay inside the free database.
export async function deleteOldGames(matchId: string, currentGame: number): Promise<void> {
  await pool.query("DELETE FROM balls WHERE match_id = $1 AND game <= $2", [matchId, currentGame - 10]);
}
