// POST /api/auth/signup and /api/auth/login
import bcrypt from "bcrypt";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { hashPassword, signToken } from "../auth";
import { pool } from "../db";

export const authRouter = Router();

const email = z.string().trim().toLowerCase().pipe(z.email());
const signupBody = z.object({
  email,
  password: z.string().min(6).max(72), // bcrypt ignores anything past 72 bytes
  name: z.string().trim().min(1).max(50),
});
const loginBody = z.object({ email, password: z.string().min(1).max(72) });

// Slows down password guessing. Successful logins are not counted.
const loginLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
});

authRouter.post("/signup", async (req, res) => {
  const body = signupBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Invalid input" });
  const { email, password, name } = body.data;

  // Role is never taken from the request: the column default makes a fan.
  const result = await pool.query(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, name, role`,
    [email, name, await hashPassword(password)],
  );
  const user = result.rows[0];
  if (!user) return res.status(409).json({ error: "Email already registered" });
  res.status(201).json({ token: signToken(user), user });
});

authRouter.post("/login", loginLimit, async (req, res) => {
  const body = loginBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Invalid input" });

  const result = await pool.query(
    "SELECT id, email, name, role, password_hash FROM users WHERE email = $1",
    [body.data.email],
  );
  const row = result.rows[0];
  const ok = row && (await bcrypt.compare(body.data.password, row.password_hash));
  if (!ok) return res.status(401).json({ error: "Wrong email or password" });

  const user = { id: row.id, email: row.email, name: row.name, role: row.role };
  res.json({ token: signToken(user), user });
});
