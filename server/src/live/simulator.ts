// Decides the next delivery using ONLY the previous one. That is why a restart
// can resume exactly: read the last ball from the database and carry on.
import type { Ball, ExtraType } from "../shared/scoreboard";

const TEAMS = [
  ["Arjun", "Vikram", "Rohan", "Kabir", "Ishaan", "Dev", "Farhan", "Nikhil", "Sameer", "Tarun", "Yash"],
  ["Aditya", "Karan", "Manav", "Pranav", "Rahul", "Siddharth", "Aman", "Harsh", "Imran", "Jatin", "Varun"],
];

// [chance out of 100, runs off the bat, extra runs, extra type, wicket]
type Outcome = [number, number, number, ExtraType | null, boolean];
const OUTCOMES: Outcome[] = [
  [32, 0, 0, null, false],
  [30, 1, 0, null, false],
  [8, 2, 0, null, false],
  [1, 3, 0, null, false],
  [12, 4, 0, null, false],
  [5, 6, 0, null, false],
  [5, 0, 0, null, true],
  [4, 0, 1, "wide", false],
  [1, 0, 1, "noball", false],
  [1, 0, 1, "bye", false],
  [1, 0, 1, "legbye", false],
];

function pick(random: () => number): Outcome {
  let roll = random() * 100;
  return OUTCOMES.find((o) => (roll -= o[0]) < 0) ?? OUTCOMES[0];
}

const inningsOver = (b: Ball) =>
  b.legalBalls >= 120 || b.totalWickets >= 10 || (b.target !== null && b.totalRuns >= b.target);

export function nextBall(
  matchId: string,
  last: Ball | null,
  random: () => number = Math.random,
  forceNewGame = false,
): Ball {
  const newGame = !last || forceNewGame || (last.innings === 2 && inningsOver(last));
  const newInnings = newGame || inningsOver(last!);

  const game = newGame ? (last?.game ?? 0) + 1 : last!.game;
  const innings = newGame ? 1 : newInnings ? 2 : last!.innings;
  const target = newInnings ? (innings === 2 ? last!.totalRuns + 1 : null) : last!.target;
  const runsBefore = newInnings ? 0 : last!.totalRuns;
  const wicketsBefore = newInnings ? 0 : last!.totalWickets;
  const ballsBefore = newInnings ? 0 : last!.legalBalls;

  const batting = TEAMS[innings - 1];
  const bowling = TEAMS[2 - innings];

  // Who is on strike? Start from the last ball and apply what happened on it.
  let batter = batting[0];
  let nonStriker = batting[1];
  if (!newInnings) {
    batter = last!.wicket ? batting[wicketsBefore + 1] : last!.batter;
    nonStriker = last!.nonStriker;
    const ran = last!.runsBat || (last!.extraType === "bye" || last!.extraType === "legbye" ? last!.extras : 0);
    const oddRun = ran % 2 === 1;
    const overEnded = last!.legal && ballsBefore % 6 === 0;
    if (oddRun !== overEnded) [batter, nonStriker] = [nonStriker, batter];
  }

  const [, runsBat, extras, extraType, wicket] = pick(random);
  const legal = extraType !== "wide" && extraType !== "noball";
  const over = Math.floor(ballsBefore / 6) + 1;

  return {
    seq: (last?.seq ?? 0) + 1,
    matchId,
    game,
    innings,
    over,
    ballInOver: (ballsBefore % 6) + 1,
    legal,
    batter,
    nonStriker,
    bowler: bowling[10 - ((over - 1) % 5)], // five bowlers take turns
    runsBat,
    extras,
    extraType,
    wicket,
    dismissal: wicket ? ["bowled", "caught", "lbw"][Math.floor(random() * 3)] : null,
    totalRuns: runsBefore + runsBat + extras,
    totalWickets: wicketsBefore + (wicket ? 1 : 0),
    legalBalls: ballsBefore + (legal ? 1 : 0),
    target,
    createdAt: new Date().toISOString(),
  };
}
