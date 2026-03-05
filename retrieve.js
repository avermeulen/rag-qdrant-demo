import OpenAI from "openai";
import { QdrantClient } from "@qdrant/js-client-rest";

const DEFAULT_COLLECTION = process.env.COLLECTION || "rag_demo";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || "http://localhost:6333" });

async function embedOne(text) {
  const res = await openai.embeddings.create({
    model: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
    input: text,
    encoding_format: "float",
  });
  return res.data[0].embedding;
}

export async function retrieve(query, { limit = 5, filter, collection = DEFAULT_COLLECTION } = {}) {
  const vector = await embedOne(query);

  const hits = await qdrant.search(collection, {
    vector,
    limit,
    with_payload: true,
    filter,
  });

  return hits.map((h) => ({
    id: h.id,
    score: h.score,
    payload: h.payload,
    text: h.payload?.text ?? "",
  }));
}