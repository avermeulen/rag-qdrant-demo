import "dotenv/config";
import crypto from "crypto";
import OpenAI from "openai";
import { QdrantClient } from "@qdrant/js-client-rest";
import { extractPdfPages, chunkWords } from "./pdf-extract.js";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const qdrant = new QdrantClient({ url: process.env.QDRANT_URL || "http://localhost:6333" });

const COLLECTION = process.env.PDF_COLLECTION || "rag_pdf_bess";
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "text-embedding-3-small";

function hashId(input) {
  // Qdrant point IDs must be uint or UUID.
  // Create a stable UUID from the content (idempotent re-ingest).
  const hex = crypto.createHash("md5").update(input).digest("hex"); // 32 hex chars
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function embedBatch(texts) {
  const res = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
    encoding_format: "float",
  });
  return res.data.map((d) => d.embedding);
}

async function ensureCollection(vectorSize) {
  // Create if not exists; recreate if you want repeatable workshops
  const recreate = (process.env.RECREATE_COLLECTION || "false").toLowerCase() === "true";

  if (recreate) {
    await qdrant.recreateCollection(COLLECTION, {
      vectors: { size: vectorSize, distance: "Cosine" },
    });
    return;
  }

  // Try create; ignore if already exists
  try {
    await qdrant.createCollection(COLLECTION, {
      vectors: { size: vectorSize, distance: "Cosine" },
    });
  } catch (e) {
    // likely already exists
  }
}

async function main() {
  const pdfPath = process.argv[2];
  if (!pdfPath) {
    console.error("Usage: node ingest-pdf.js /path/to/file.pdf");
    process.exit(1);
  }
  if (!process.env.OPENAI_API_KEY) {
    console.error("Missing OPENAI_API_KEY (set in .env)");
    process.exit(1);
  }

  console.log("Reading PDF:", pdfPath);
  const pages = await extractPdfPages(pdfPath);

  // Build chunks with metadata
  const chunks = [];
  for (const p of pages) {
    const pageChunks = chunkWords(p.text, 220, 40);
    pageChunks.forEach((chunk, idx) => {
      chunks.push({
        page: p.page,
        chunk_index: idx,
        text: chunk,
      });
    });
  }

  console.log(`Prepared ${chunks.length} chunks from ${pages.length} pages`);

  // Embed in batches
  const BATCH = Number(process.env.EMBED_BATCH || 64);
  let allVectors = [];
  for (let i = 0; i < chunks.length; i += BATCH) {
    const slice = chunks.slice(i, i + BATCH);
    const vectors = await embedBatch(slice.map((c) => c.text));
    allVectors = allVectors.concat(vectors);
    console.log(`Embedded ${Math.min(i + BATCH, chunks.length)}/${chunks.length}`);
  }

  const vectorSize = allVectors[0]?.length;
  if (!vectorSize) throw new Error("No embeddings returned.");

  await ensureCollection(vectorSize);

  // Upsert points
  const filename = pdfPath.split("/").pop();
  const points = chunks.map((c, i) => {
    const id = hashId(`${filename}|p${c.page}|c${c.chunk_index}|${c.text}`);
    return {
      id,
      vector: allVectors[i],
      payload: {
        source_type: "pdf",
        source_file: filename,
        page: c.page,
        chunk_index: c.chunk_index,
        text: c.text,
      },
    };
  });

  const UPSERT_BATCH = Number(process.env.UPSERT_BATCH || 256);
  for (let i = 0; i < points.length; i += UPSERT_BATCH) {
    const slice = points.slice(i, i + UPSERT_BATCH);
    await qdrant.upsert(COLLECTION, { wait: true, points: slice });
    console.log(`Upserted ${Math.min(i + UPSERT_BATCH, points.length)}/${points.length}`);
  }

  console.log(`✅ Done. Collection: ${COLLECTION}`);
  console.log(`Try: node pdf-search.js "grid-forming inverter"`);
}

main().catch((e) => {
  console.error("ERROR:", e);
  process.exit(1);
});