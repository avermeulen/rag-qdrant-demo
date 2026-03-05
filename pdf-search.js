import "dotenv/config";
import OpenAI from "openai";
import { QdrantClient } from "@qdrant/js-client-rest";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || "http://localhost:6333" });

const COLLECTION = process.env.PDF_COLLECTION || "rag_pdf_bess";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "text-embedding-3-small";

async function embedOne(text) {
  const res = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
    encoding_format: "float",
  });
  return res.data[0].embedding;
}

async function main() {
  const query = process.argv.slice(2).join(" ").trim();
  if (!query) {
    console.error('Usage: node pdf-search.js "your query"');
    process.exit(1);
  }

  const vector = await embedOne(query);

  const hits = await qdrant.search(COLLECTION, {
    vector,
    limit: 5,
    with_payload: true,
  });

  console.log("QUERY:", query);
  hits.forEach((h, i) => {
    const p = h.payload || {};
    console.log(
      `${i + 1}. score=${h.score.toFixed(4)} page=${p.page} chunk=${p.chunk_index} :: ${p.text}`
    );
  });
}

main().catch((e) => {
  console.error("ERROR:", e?.message || e);
  process.exit(1);
});