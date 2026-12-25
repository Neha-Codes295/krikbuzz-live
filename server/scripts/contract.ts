// Checks the brief's contract against a running server:
// npm run contract -w server -- https://your-app.onrender.com
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
let failed = 0;

async function check(name: string, want: number, path: string, body?: object, token?: string) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  if (res.status !== want) failed++;
  console.log(`${res.status === want ? "ok  " : "FAIL"} ${name} (${res.status})`);
  return data;
}

async function main() {
  const user = { email: `check${Date.now()}@test.com`, password: "secret123", name: "Check" };
  await check("health", 200, "/api/health");
  const { token } = await check("signup", 201, "/api/auth/signup", user);
  await check("login", 200, "/api/auth/login", user);
  await check("bad password", 401, "/api/auth/login", { ...user, password: "wrong" });
  await check("matches", 200, "/api/matches");
  await check("balls since", 200, "/api/matches/demo/balls?since=0");
  await check("leaderboard", 200, "/api/matches/demo/leaderboard");
  // Two different overs cannot both be open, so at least one of these is locked.
  const tries = await Promise.all([1, 10].map((over) => fetch(`${base}/api/matches/demo/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ innings: 1, over, bucket: "0-5" }),
  }).then((r) => r.status)));
  if (!tries.includes(423)) failed++;
  console.log(`${tries.includes(423) ? "ok  " : "FAIL"} locked prediction (${tries})`);
  await check("ask", 200, "/api/matches/demo/ask", { question: "Who is the top scorer?" });
  await check("chat", 201, "/api/matches/demo/chat", { text: "great match" }, token);
  await check("abuse blocked", 422, "/api/matches/demo/chat", { text: "you idiot" }, token);
  for (let i = 0; i < 3; i++) await check("chat", 201, "/api/matches/demo/chat", { text: `go ${i}` }, token);
  await check("rate limit", 429, "/api/matches/demo/chat", { text: "again" }, token);
  const sim = "/api/matches/demo/simulate";
  await check("simulate without token", 401, sim, { action: "start" });
  await check("simulate as fan", 403, sim, { action: "start" }, token);
  const admin = await check("admin login", 200, "/api/auth/login",
    { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  await check("simulate as admin", 200, sim, { action: "start" }, admin.token);
  console.log(failed ? `${failed} check(s) failed` : "ALL PASSED");
  process.exit(failed ? 1 : 0);
}
main();
