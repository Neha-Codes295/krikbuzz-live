// Password hashing, JWT creation, role checks and the admin seed.
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config";
import { pool } from "./db";

export type Role = "fan" | "admin";
export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

export function signToken(user: AuthUser): string {
  return jwt.sign(user, config.jwtSecret, { expiresIn: "7d" });
}

// 401 = we do not know who you are.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Login required" });
  }
  try {
    const { id, email, name, role } = jwt.verify(token, config.jwtSecret, {
      algorithms: ["HS256"],
    }) as AuthUser;
    res.locals.user = { id, email, name, role };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// 403 = we know who you are, but you are not allowed. Use after requireAuth.
export function requireRole(role: Role) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (res.locals.user?.role !== role) {
      return res.status(403).json({ error: "Not allowed" });
    }
    next();
  };
}

// Creates the admin from env vars. Running it twice does no harm.
export async function seedAdmin(): Promise<void> {
  if (!config.adminEmail || !config.adminPassword) return;
  await pool.query(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, 'Admin', $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'admin'`,
    [config.adminEmail.toLowerCase(), await hashPassword(config.adminPassword)],
  );
}
