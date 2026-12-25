// Entry point: prepare the database, then start listening.
import { app } from "./app";
import { seedAdmin } from "./auth";
import { config } from "./config";
import { migrate } from "./db";

async function main() {
  await migrate();
  await seedAdmin();
  app.listen(config.port, () => console.log(`Listening on ${config.port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
