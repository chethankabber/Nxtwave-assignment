import { Client } from "@elastic/elasticsearch";
import { config } from "../config";
import { log } from "../utils/logger";

export const esClient = new Client({
  node: config.elastic.url,
  auth:
    config.elastic.username && config.elastic.password
      ? { username: config.elastic.username, password: config.elastic.password }
      : undefined
});

export async function initElastic() {
  const index = "emails";
  const exists = await esClient.indices.exists({ index });
  if (!exists) {
    log.info("Creating emails index with mappings");
    await esClient.indices.create({
      index,
      body: {
        mappings: {
          properties: {
            subject: { type: "text" },
            body: { type: "text" },
            accountId: { type: "keyword" },
            folder: { type: "keyword" },
            date: { type: "date" },
            aiCategory: { type: "keyword" },
            flags: { type: "keyword" }
          }
        }
      }
    });
  } else {
    log.info("Elasticsearch index 'emails' exists.");
  }
}
