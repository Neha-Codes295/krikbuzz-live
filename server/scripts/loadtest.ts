// Usage: npm run loadtest -- https://your-app.onrender.com
// 50 clients listen for 2 minutes, then one client drops for 20s and returns.
import { WebSocket } from "ws";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/^http/, "ws").replace(/\/$/, "");
const url = `${base}/ws?matchId=demo`;
const seconds = Number(process.env.SECONDS ?? 120);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function client(query: string, onBall: (b: { seq: number; emittedAt: number }) => void) {
  const ws = new WebSocket(url + query);
  ws.on("message", (d) => {
    const msg = JSON.parse(d.toString());
    if (msg.type === "ball") onBall(msg);
  });
  ws.on("error", (e) => console.error(e.message));
  return ws;
}

async function main() {
  const latencies: number[] = [];
  const clients = Array.from({ length: 50 }, () =>
    client("", (b) => latencies.push(Date.now() - b.emittedAt)));
  await sleep(seconds * 1000);
  clients.forEach((c) => c.close());
  latencies.sort((a, b) => a - b);
  const at = (p: number) => latencies[Math.floor((latencies.length - 1) * p)];
  // Uses this machine's clock against the server's, so small offsets are normal.
  console.log(`messages=${latencies.length} p50=${at(0.5)}ms p95=${at(0.95)}ms max=${at(1)}ms`);

  let lastSeq = 0;
  const first = client("", (b) => (lastSeq = b.seq));
  await sleep(8000);
  first.close();
  await sleep(20000);
  const got: number[] = [];
  const second = client(`&since=${lastSeq}`, (b) => got.push(b.seq));
  await sleep(5000);
  second.close();
  const inOrder = got.every((seq, i) => seq === lastSeq + 1 + i);
  console.log(`replayed ${got.length} balls after seq ${lastSeq}, in order with no gaps: ${inOrder}`);

  const passed = latencies.length > 0 && at(1) <= 1000 && lastSeq > 0 && got.length >= 8 && inOrder;
  console.log(passed ? "PASS" : "FAIL");
  process.exit(passed ? 0 : 1);
}

main();
