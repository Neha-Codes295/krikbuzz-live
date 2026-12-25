// Pure scoreboard maths, used by the server now and the web app later.
export type ExtraType = "wide" | "noball" | "bye" | "legbye";

export interface Ball {
  seq: number;
  matchId: string;
  game: number; // the demo loops, so each new match gets the next game number
  innings: number; // 1 or 2
  over: number; // 1-based
  ballInOver: number; // 1-6; a wide or no-ball repeats the number
  legal: boolean;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBat: number;
  extras: number;
  extraType: ExtraType | null;
  wicket: boolean;
  dismissal: string | null;
  totalRuns: number; // innings totals AFTER this ball
  totalWickets: number;
  legalBalls: number;
  target: number | null; // runs needed to win, innings 2 only
  createdAt: string;
  commentary?: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const oversText = (legalBalls: number) =>
  `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

/** Scoreboard of the latest innings. `balls` must be in seq order. */
export function computeScoreboard(balls: Ball[]) {
  const last = balls[balls.length - 1];
  if (!last) return null;
  const innings = balls.filter((b) => b.game === last.game && b.innings === last.innings);
  const runs = innings.reduce((sum, b) => sum + b.runsBat + b.extras, 0);
  const wickets = innings.filter((b) => b.wicket).length;
  const legalBalls = innings.filter((b) => b.legal).length;
  const ballsLeft = 120 - legalBalls;
  const needed = last.target === null ? null : Math.max(last.target - runs, 0);
  return {
    game: last.game,
    innings: last.innings,
    runs,
    wickets,
    legalBalls,
    overs: oversText(legalBalls),
    runRate: legalBalls ? round2(runs / (legalBalls / 6)) : 0,
    target: last.target,
    requiredRate: needed === null || ballsLeft === 0 ? null : round2(needed / (ballsLeft / 6)),
    thisOver: innings.filter((b) => b.over === last.over),
  };
}

export type Bucket = "0-5" | "6-10" | "11+";
export const BUCKETS: Bucket[] = ["0-5", "6-10", "11+"];

export const inningsOver = (b: Ball) =>
  b.legalBalls >= 120 || b.totalWickets >= 10 || (b.target !== null && b.totalRuns >= b.target);

/** The only over fans may predict: the one that has not started yet. */
export function openOver(last: Ball | null) {
  if (!last) return { game: 1, innings: 1, over: 1 };
  if (inningsOver(last)) {
    return last.innings === 1 ? { game: last.game, innings: 2, over: 1 } : { game: last.game + 1, innings: 1, over: 1 };
  }
  const betweenOvers = last.legal && last.legalBalls % 6 === 0;
  const over = Math.floor(last.legalBalls / 6) + (betweenOvers ? 1 : 2);
  return over > 20 ? null : { game: last.game, innings: last.innings, over };
}

/** 10 for the right bucket, 3 for the one next to it, else 0. */
export function bucketPoints(guess: Bucket, runs: number): number {
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  const gap = Math.abs(BUCKETS.indexOf(guess) - actual);
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
}
