import "dotenv/config";
import { retrieve } from "./retrieve.js";
import { generateAnswer } from "./generate.js";

function usage() {
  console.log(`
Usage:
  node search.js search "your query"
  node search.js rag "your query"

Examples:
  node search.js search "python snake enclosure"
  node search.js rag "How do I use Python for backend APIs?"
`.trim());
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const query = rest.join(" ").trim();

  if (!mode || !query || !["search", "rag"].includes(mode)) {
    usage();
    process.exit(1);
  }

  const retrieved = await retrieve(query, { limit: 5 });

  console.log("\nRetrieved:");
  retrieved.forEach((r, i) => {
    console.log(`${i + 1}. score=${r.score.toFixed(4)} -> ${r.text}`);
  });

  if (mode === "rag") {
    const { answer } = await generateAnswer(query, retrieved);
    console.log("\nAnswer:\n" + answer);
  }
}

main().catch((e) => {
  console.error("\nERROR:", e.message || e);
  process.exit(1);
});