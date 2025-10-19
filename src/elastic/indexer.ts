import { esClient } from "./client";
import { log } from "../utils/logger";

export type EmailDoc = {
  id: string;
  accountId: string;
  folder?: string;
  subject?: string;
  body?: string;
  date?: string;
  aiCategory?: string;
  flags?: string[];
};

const INDEX = "emails";

export async function indexEmail(doc: EmailDoc) {
  await esClient.index({
    index: INDEX,
    id: doc.id,
    refresh: "wait_for",
    document: doc
  });
  log.info("Indexed email", doc.id);
}

export async function updateEmailCategory(id: string, category: string) {
  await esClient.update({
    index: INDEX,
    id,
    doc: { aiCategory: category },
    refresh: "wait_for"
  });
}

export async function searchEmails({
  q,
  accountId,
  folder,
  page = 1,
  size = 20
}: {
  q: string;
  accountId?: string;
  folder?: string;
  page?: number;
  size?: number;
}) {
  const must: any[] = [];
  if (q && q.trim()) {
    must.push({
      multi_match: {
        query: q,
        fields: ["subject^2", "body"]
      }
    });
  } else {
    // no query -> match all
    must.push({ match_all: {} });
  }
  if (accountId) must.push({ term: { accountId } });
  if (folder) must.push({ term: { folder } });

  const body = {
    query: {
      bool: {
        must
      }
    },
    sort: [{ date: { order: "desc" } }],
    from: (page - 1) * size,
    size
  };

  const resp = await esClient.search({
    index: INDEX,
    body
  });

  const hits = resp.hits.hits.map((h: any) => ({ id: h._id, ...h._source }));
  return { total: resp.hits.total, results: hits };
}
