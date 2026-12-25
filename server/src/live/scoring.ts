// Scores predictions when an over ends, and reads the leaderboard.
import { pool } from "../db";
import { BUCKETS, bucketPoints, type Ball } from "../shared/scoreboard";

export async function scoreOver(b: Ball): Promise<number> {
  const key = [b.matchId, b.game, b.innings, b.over];
  const { rows } = await pool.query(
    `SELECT COALESCE(sum(runs_bat + extras), 0)::int AS runs FROM balls
     WHERE match_id = $1 AND game = $2 AND innings = $3 AND over_no = $4`, key);
  // One UPDATE statement, so either every prediction is scored or none is.
  const result = await pool.query(
    `UPDATE predictions SET points = CASE bucket WHEN '0-5' THEN $5::int WHEN '6-10' THEN $6::int ELSE $7::int END
     WHERE match_id = $1 AND game = $2 AND innings = $3 AND over_no = $4 AND points IS NULL`,
    [...key, ...BUCKETS.map((bucket) => bucketPoints(bucket, rows[0].runs))]);
  return result.rowCount ?? 0;
}

export async function leaderboard(matchId: string) {
  const { rows } = await pool.query(
    `SELECT u.id AS "userId", u.name, sum(p.points)::int AS points
     FROM predictions p JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1 AND p.points IS NOT NULL
     GROUP BY u.id ORDER BY points DESC, min(p.created_at) LIMIT 50`, [matchId]);
  return rows.map((row, i) => ({ rank: i + 1, ...row }));
}
