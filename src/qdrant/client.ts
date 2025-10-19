// Example minimal Qdrant client using qdrant-client (or HTTP).
// For full vector pipeline, create embeddings (OpenAI/other), store in qdrant,
// and add pointers to ES docs. This is a placeholder to show separation.

import axios from "axios";
import { config } from "../config";

export async function upsertVector(collection: string, id: string, vector: number[], payload: any) {
  const url = `${config.qdrant.url}/collections/${collection}/points?wait=true`;
  await axios.put(url, {
    points: [{ id, vector, payload }]
  });
}
