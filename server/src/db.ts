// One shared Postgres connection pool, plus the schema created at startup.
import { Pool } from "pg";
import { config } from "./config";

export const pool = new Pool({ connectionString: config.databaseUrl });

// Every statement is safe to run again, so the app works from an empty database.
const schema = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  team_a TEXT NOT NULL,
  team_b TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS balls (
  match_id TEXT NOT NULL REFERENCES matches(id),
  seq INTEGER NOT NULL,
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  ball_in_over INTEGER NOT NULL,
  legal BOOLEAN NOT NULL,
  batter TEXT NOT NULL,
  bowler TEXT NOT NULL,
  runs_bat INTEGER NOT NULL DEFAULT 0,
  extras INTEGER NOT NULL DEFAULT 0,
  extra_type TEXT CHECK (extra_type IN ('wide', 'noball', 'bye', 'legbye')),
  wicket BOOLEAN NOT NULL DEFAULT false,
  dismissal TEXT,
  total_runs INTEGER NOT NULL,
  total_wickets INTEGER NOT NULL,
  legal_balls INTEGER NOT NULL,
  commentary TEXT,
  commentary_source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, seq)
);
CREATE TABLE IF NOT EXISTS predictions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  match_id TEXT NOT NULL REFERENCES matches(id),
  innings INTEGER NOT NULL,
  over_no INTEGER NOT NULL,
  bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
  points INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, match_id, innings, over_no)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  match_id TEXT NOT NULL REFERENCES matches(id),
  text TEXT NOT NULL,
  blocked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Phase 2: the demo loops forever, so predictions must be unique per game too.
ALTER TABLE balls ADD COLUMN IF NOT EXISTS game INTEGER NOT NULL DEFAULT 1;
ALTER TABLE balls ADD COLUMN IF NOT EXISTS non_striker TEXT NOT NULL DEFAULT '';
ALTER TABLE balls ADD COLUMN IF NOT EXISTS target INTEGER;
ALTER TABLE predictions ADD COLUMN IF NOT EXISTS game INTEGER NOT NULL DEFAULT 1;
ALTER TABLE predictions DROP CONSTRAINT IF EXISTS predictions_user_id_match_id_innings_over_no_key;
CREATE UNIQUE INDEX IF NOT EXISTS predictions_one_per_over
  ON predictions (user_id, match_id, game, innings, over_no);
ALTER TABLE matches ADD COLUMN IF NOT EXISTS summary TEXT;
INSERT INTO matches (id, team_a, team_b)
VALUES ('demo', 'Hyderabad Hawks', 'Delhi Dynamos')
ON CONFLICT (id) DO NOTHING;
`;

export async function migrate(): Promise<void> {
  await pool.query(schema);
}
