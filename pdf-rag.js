import "dotenv/config";
import { retrieve } from "./retrieve.js";
import { generateAnswer } from "./generate.js";

const COLLECTION = process.env.PDF_COLLECTION || "rag_pdf_bess";

function usage() {
  console.log(`
Usage:
  node pdf-rag.js search "your query"
  node pdf-rag.js rag "your query"

Examples:
  node pdf-rag.js search "grid forming inverter"
  node pdf-rag.js rag "What cooling system does the BESS use?"
`.trim());
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const query = rest.join(" ").trim();

  if (!mode || !query || !["search", "rag"].includes(mode)) {
    usage();
    process.exit(1);
  }

  const retrieved = await retrieve(query, {
    limit: 5,
    collection: COLLECTION
  });

  console.log("\nRetrieved:\n");

  retrieved.forEach((r, i) => {
    const page = r.payload?.page ?? "?";
    const file = r.payload?.source_file ?? "";

    console.log(
      `${i + 1}. score=${r.score.toFixed(4)} page=${page} ${file}\n${r.text}\n`
    );
  });

  if (mode === "rag") {
    const { answer } = await generateAnswer(query, retrieved);

    console.log("\nAnswer:\n");
    console.log(answer);
  }
}

main().catch((e) => {
  console.error("\nERROR:", e.message || e);
  process.exit(1);
});