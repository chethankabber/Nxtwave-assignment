import express from "express";
import bodyParser from "body-parser";
import { config } from "./config";
import emailsRouter from "./api/emails";
import accountsRouter from "./api/accounts";
import { startImapSync } from "./imap/syncService";
import { initElastic } from "./elastic/client";

const app = express();
app.use(bodyParser.json());

app.use("/api/emails", emailsRouter);
app.use("/api/accounts", accountsRouter);

app.get("/", (_req, res) => res.json({ ok: true }));

async function bootstrap() {
  await initElastic(); // create index if missing
  // launch IMAP watcher in background (it manages its own lifecycle)
  startImapSync().catch((err) => {
    console.error("IMAP sync failed on startup", err);
  });

  app.listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to start", err);
  process.exit(1);
});
