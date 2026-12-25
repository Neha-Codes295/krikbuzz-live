// Builds the Express app. Kept apart from index.ts so tests can import it.
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import path from "node:path";
import { authRouter } from "./routes/auth";
import { matchesRouter } from "./routes/matches";

export const app = express();

app.set("trust proxy", 1); // Render sits in front of us; needed for rate limits
app.use(helmet());
app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});
app.use("/api/auth", authRouter);
app.use("/api/matches", matchesRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// The built web app is served by this same server (one URL for everything).
const webDist = path.join(__dirname, "../../web/dist");
app.use(express.static(webDist));
app.use((req, res, next) => {
  if (req.method !== "GET") return next();
  res.sendFile(path.join(webDist, "index.html"), (err) => err && next());
});

// Last stop for errors: log them, never send a stack trace to the client.
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Server error" : "Bad request" });
});
