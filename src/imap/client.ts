import Imap from "node-imap";
import { config } from "../config";
import { log } from "../utils/logger";
import { EventEmitter } from "events";

export type MailMeta = {
  uid: number;
  subject?: string;
  from?: string;
  to?: string;
  date?: string;
  mailbox?: string;
  flags?: string[];
  bodyStructure?: any;
};

export class ImapClient extends EventEmitter {
  private imap: Imap;
  private closed = false;

  constructor(private accountUser?: string) {
    super();
    this.imap = new Imap({
      user: config.imap.user,
      password: config.imap.password,
      host: config.imap.host,
      port: config.imap.port,
      tls: config.imap.tls
    });

    this.imap.once("ready", () => {
      log.info("IMAP ready");
      this.emit("ready");
    });

    this.imap.on("error", (err) => {
      log.error("IMAP error", err);
      this.emit("error", err);
    });

    this.imap.on("close", (hadErr) => {
      log.warn("IMAP connection closed", hadErr);
      this.emit("close", hadErr);
    });

    // 'mail' event occurs when new messages arrive
    this.imap.on("mail", (numNewMsgs: number) => {
      log.info("IMAP mail event: new messages:", numNewMsgs);
      this.emit("mail", numNewMsgs);
    });
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.imap.connect();
      const onReady = () => {
        this.imap.removeListener("error", onError);
        resolve();
      };
      const onError = (err: any) => {
        this.imap.removeListener("ready", onReady);
        reject(err);
      };
      this.imap.once("ready", onReady);
      this.imap.once("error", onError);
    });
  }

  end() {
    this.closed = true;
    try {
      this.imap.end();
    } catch (e) {
      // ignore
    }
  }

  /**
   * Open mailbox (e.g. INBOX)
   */
  openMailbox(mailbox = "INBOX"): Promise<any> {
    return new Promise((resolve, reject) => {
      this.imap.openBox(mailbox, true, (err, box) => {
        if (err) return reject(err);
        resolve(box);
      });
    });
  }

  /**
   * Fetch envelope and bodystructure for a given sequence or UID set.
   * We request only headers/envelope and STRUCTURE (no bodies)
   */
  async fetchMetaBySeq(seqRange: string): Promise<MailMeta[]> {
    return new Promise((resolve, reject) => {
      const messages: MailMeta[] = [];
      const fetch = this.imap.seq.fetch(seqRange, {
        bodies: [], // no body fetch
        struct: true,
        envelope: true
      });

      fetch.on("message", (msg, seqno) => {
        const meta: any = { seqno };
        msg.on("attributes", (attrs) => {
          meta.uid = attrs.uid;
          meta.flags = attrs.flags;
          meta.bodyStructure = attrs.struct;
          // envelope is also on attrs.envelope
          if (attrs.envelope) {
            meta.subject = attrs.envelope.subject;
            meta.from = (attrs.envelope.from || []).map((f: any) => f && f.address).join(", ");
            meta.to = (attrs.envelope.to || []).map((t: any) => t && t.address).join(", ");
            meta.date = attrs.envelope.date;
          }
        });

        msg.once("end", () => {
          messages.push(meta);
        });
      });

      fetch.once("error", (err) => reject(err));
      fetch.once("end", () => resolve(messages));
    });
  }

  /**
   * Force IDLE. node-imap handles IDLE automatically when connection is idle
   * but we expose a method to ensure IDLE is active (no-op here)
   */
  startIdle(): void {
    // node-imap automatically runs IDLE when possible; leaving a placeholder
    // to make intent explicit. Real watchdog will call openBox and maintain connection.
    log.info("IMAP startIdle called");
  }

  /**
   * Expose the underlying imap for advanced operations if needed.
   */
  getRaw() {
    return this.imap;
  }
}