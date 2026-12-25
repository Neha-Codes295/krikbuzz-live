// The heart of the live feed: makes balls, saves them, then tells subscribers.
import { pool } from "../db";
import { inningsOver, openOver, type Ball } from "../shared/scoreboard";
import { leaderboard, scoreOver } from "./scoring";
import { summarise } from "../ai/summary";
import { comment } from "../ai/commentary";
import { nextBall } from "./simulator";
import { ballsSince, deleteOldGames, latestBalls, saveBall } from "./store";

const MATCH_ID = "demo";
const BUFFER_SIZE = 500;
export const BALL_EVERY_MS = 2500;

export interface Message {
  seq: number;
  json: string; // serialised once, sent to every socket
}
type Listener = (message: Message) => void;

const toMessage = (ball: Ball, emittedAt: number): Message => ({
  seq: ball.seq,
  json: JSON.stringify({ type: "ball", ...ball, emittedAt }),
});

export class Engine {
  private last: Ball | null = null;
  private recent: Message[] = []; // ring buffer used for fast replay
  private listeners = new Set<Listener>();
  private queue: Promise<unknown> = Promise.resolve();
  private timer?: NodeJS.Timeout;
  private restartGame = false;
  paused = false;

  // Rebuild memory from the database after a restart.
  async load(): Promise<void> {
    const balls = await latestBalls(MATCH_ID, BUFFER_SIZE);
    this.last = balls[balls.length - 1] ?? null;
    this.recent = balls.map((b) => toMessage(b, Date.parse(b.createdAt)));
    const { rows } = await pool.query("SELECT status FROM matches WHERE id = $1", [MATCH_ID]);
    this.paused = rows[0]?.status === "paused";
  }

  // One ball at a time: the timer and the admin button can never clash.
  deliver(): Promise<Ball> {
    const result = this.queue.then(async () => {
      const ball = nextBall(MATCH_ID, this.last, Math.random, this.restartGame);
      try {
        await saveBall(ball); // save BEFORE broadcast
      } catch (err) {
        await this.load(); // memory may be stale, so read the truth again
        throw err;
      }
      const newGame = this.last !== null && ball.game !== this.last.game;
      this.last = ball;
      this.restartGame = false;
      const message = toMessage(ball, Date.now());
      this.recent.push(message);
      if (this.recent.length > BUFFER_SIZE) this.recent.shift();
      this.listeners.forEach((send) => send(message));
      // Not awaited: commentary must never slow the next ball down.
      comment(ball, this.listeners.size > 0, (data) => this.publish(data)).catch(console.error);
      if (inningsOver(ball)) summarise(ball, (data) => this.publish(data)).catch(console.error);
      if (newGame) deleteOldGames(MATCH_ID, ball.game).catch(console.error);
      if ((ball.legal && ball.legalBalls % 6 === 0) || inningsOver(ball)) {
        try {
          if (await scoreOver(ball)) this.publish({ type: "leaderboard", leaderboard: await leaderboard(MATCH_ID) });
        } catch (err) {
          console.error(err); // a scoring problem must not stop the feed
        }
      }
      return ball;
    });
    this.queue = result.catch(() => {});
    return result;
  }

  // Runs between balls, so an over cannot start while a prediction is being saved.
  exclusive<T>(task: (open: ReturnType<typeof openOver>) => Promise<T>): Promise<T> {
    const result = this.queue.then(() => task(openOver(this.last)));
    this.queue = result.catch(() => {});
    return result;
  }

  // Chat and leaderboard messages have no seq, so replay never filters them out.
  publish(data: object): void {
    const message = { seq: Number.MAX_SAFE_INTEGER, json: JSON.stringify(data) };
    this.listeners.forEach((send) => send(message));
  }

  async since(seq: number): Promise<Message[]> {
    const oldest = this.recent[0]?.seq;
    if (oldest !== undefined && seq >= oldest - 1) {
      return this.recent.filter((m) => m.seq > seq);
    }
    const balls = await ballsSince(MATCH_ID, seq);
    return balls.map((b) => toMessage(b, Date.parse(b.createdAt)));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async setPaused(paused: boolean): Promise<void> {
    this.paused = paused;
    await pool.query("UPDATE matches SET status = $1 WHERE id = $2", [paused ? "paused" : "live", MATCH_ID]);
  }

  reset(): void {
    this.restartGame = true; // the next ball opens a new game; seq keeps rising
  }

  start(): void {
    this.timer = setInterval(() => {
      if (!this.paused) this.deliver().catch(console.error);
    }, BALL_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }
}

export const engine = new Engine();
