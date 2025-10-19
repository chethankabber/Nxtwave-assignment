import { ImapClient } from "./client";
import { config } from "../config";
import { log } from "../utils/logger";
import { indexEmail } from "../elastic/indexer";
import { categorizeAndUpdate } from "../ai/categorize";

let client: ImapClient | null = null;
let restartTimer: NodeJS.Timeout | null = null;
let reconnectBackoff = 1000; // ms

export async function startImapSync() {
  client = new ImapClient();
  client.on("ready", async () => {
    log.info("IMAP client ready - opening inbox");
    try {
      await client!.openMailbox("INBOX");
      setupIdleWatchdog();
      reconnectBackoff = 1000; // reset backoff on success
    } catch (err) {
      log.error("Failed to open mailbox", err);
    }
  });

  client.on("mail", async (numNew: number) => {
    log.info(`New mail event — ${numNew}; fetching latest message(s) metadata`);
    try {
      // Fetch last N messages = seq range - here fetch last numNew messages using seq
      // A simple approach: fetch seq (last - numNew +1):*
      // For simplicity we fetch the last numNew messages using "LAST:num"
      const fetchRange = `${Math.max(1, `1`)}:*`; // safe fallback, or implement tracking of highest UID
      // For better accuracy, track highest UID processed and fetch UID > lastUid
      const metas = await client!.fetchMetaBySeq("1:*"); // caution: small mailboxes only; replace with UID tracking
      for (const m of metas) {
        const doc = {
          id: String(m.uid),
          accountId: config.imap.user,
          folder: "INBOX",
          subject: m.subject || "",
          body: "", // we intentionally do not fetch full body here, only meta; if needed fetch body separately
          date: m.date || new Date().toISOString(),
          flags: m.flags || []
        };
        await indexEmail(doc);
        // optionally run classification and update
        try {
          const category = await categorizeAndUpdate(doc);
          log.info("Categorized email", doc.id, category);
        } catch (e) {
          log.error("AI categorize/update failed", e);
        }
      }
    } catch (err) {
      log.error("Error fetching new mail metadata", err);
    }
  });

  client.on("error", (err) => {
    log.error("IMAP error event:", err);
    scheduleReconnect();
  });

  client.on("close", (hadErr) => {
    log.warn("IMAP closed event, reconnecting", hadErr);
    scheduleReconnect();
  });

  try {
    await client.connect();
  } catch (err) {
    log.error("Initial IMAP connect failed", err);
    scheduleReconnect();
  }
}

function setupIdleWatchdog() {
  if (restartTimer) {
    clearTimeout(restartTimer);
  }
  // restart IDLE every (config.imap.idleRestartMs) to avoid server cutoff (29 minutes)
  restartTimer = setTimeout(async () => {
    log.info("Restarting IMAP IDLE to avoid server timeout (watchdog)");
    try {
      // Close and reconnect the connection gracefully:
      client?.end();
      // wait then reconnect
      await wait(1000);
      await startImapSync(); // recursively start new client
    } catch (err) {
      log.error("Error while restarting IMAP connection", err);
      scheduleReconnect();
    }
  }, config.imap.idleRestartMs);
}

function scheduleReconnect() {
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }
  if (client) {
    try {
      client.end();
    } catch {}
    client = null;
  }
  setTimeout(async () => {
    try {
      reconnectBackoff = Math.min(300000, reconnectBackoff * 2);
      await startImapSync();
    } catch (err) {
      log.error("Reconnect attempt failed", err);
      scheduleReconnect();
    }
  }, reconnectBackoff);
}

function wait(ms: number) {
  return new Promise((res) => setTimeout(res, ms));
}
