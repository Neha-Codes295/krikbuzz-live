// Entry point: prepare the database, then start listening.
import { app } from "./app";
import { seedAdmin } from "./auth";
import { config } from "./config";
import { migrate } from "./db";
import { engine } from "./live/engine";
import { attachHub } from "./live/hub";

async function main() {
  await migrate();
  await seedAdmin();
  await engine.load();
  const server = app.listen(config.port, () => console.log(`Listening on ${config.port}`));
  attachHub(server);
  engine.start();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
