
import dotenv from "dotenv";
dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3000),
  imap: {
    host: process.env.IMAP_HOST!,
    port: Number(process.env.IMAP_PORT || 993),
    tls: process.env.IMAP_TLS === "true",
    user: process.env.IMAP_USER,
    password: process.env.IMAP_PASSWORD,
    idleRestartMs: Number(process.env.IMAP_IDLE_RESTART_MS || 29 * 60 * 1000)
  },
  elastic: {
    url: process.env.ELASTIC_URL || "http://localhost:9200",
    username: process.env.ELASTIC_USERNAME || undefined,
    password: process.env.ELASTIC_PASSWORD || undefined
  },
  qdrant: {
    url: process.env.QDRANT_URL || "http://localhost:6333"
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || "gemini-1.5-pro"
  }
};
