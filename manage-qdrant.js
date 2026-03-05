import "dotenv/config";
import { QdrantClient } from "@qdrant/js-client-rest";

const qdrant = new QdrantClient({
  url: process.env.QDRANT_URL || "http://localhost:6333",
});

function usage() {
  console.log(
    [
      "Usage:",
      "  node manage-qdrant.js list",
      "  node manage-qdrant.js show <collection> [limit]",
      "  node manage-qdrant.js delete <collection> [--force]",
      "",
      "Examples:",
      "  node manage-qdrant.js list",
      "  node manage-qdrant.js show rag_demo 5",
      "  node manage-qdrant.js delete rag_pdf_bess --force",
    ].join("\n")
  );
}

async function listCollections() {
  const res = await qdrant.getCollections();
  const collections = res.collections || res.result?.collections || [];

  if (!collections.length) {
    console.log("No collections found.");
    return;
  }

  console.log("Collections in Qdrant:\n");
  for (const c of collections) {
    console.log(`- ${c.name}`);
  }
}

async function showCollection(name, limit = 10) {
  console.log(`Collection: ${name}`);

  try {
    const info = await qdrant.getCollection(name);
    const result = info.result || info;
    console.log("\nInfo:");
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error("Failed to get collection info:", e.message || e);
    return;
  }

  try {
    const res = await qdrant.scroll(name, {
      limit,
      with_payload: true,
    });

    const points = res.points || res.result?.points || [];

    console.log(`\nShowing up to ${limit} points (payload only):\n`);
    if (!points.length) {
      console.log("(no points in this collection)");
      return;
    }

    points.forEach((p, i) => {
      console.log(`Point #${i + 1}`);
      console.log("id:", p.id);
      console.log("payload:", JSON.stringify(p.payload, null, 2));
      console.log("---");
    });
  } catch (e) {
    console.error("Failed to scroll collection:", e.message || e);
  }
}

async function deleteCollection(name, { force } = {}) {
  if (!force) {
    console.log(
      `Refusing to delete collection '${name}' without --force. Re-run with:`,
    );
    console.log(`  node manage-qdrant.js delete ${name} --force`);
    return;
  }

  try {
    await qdrant.deleteCollection(name);
    console.log(`Deleted collection '${name}'.`);
  } catch (e) {
    console.error("Failed to delete collection:", e.message || e);
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);

  if (!cmd) {
    usage();
    process.exit(1);
  }

  if (cmd === "list") {
    await listCollections();
    return;
  }

  if (cmd === "show") {
    const name = rest[0];
    const limit = rest[1] ? Number(rest[1]) : 10;
    if (!name) {
      usage();
      process.exit(1);
    }
    await showCollection(name, Number.isFinite(limit) && limit > 0 ? limit : 10);
    return;
  }

  if (cmd === "delete") {
    const name = rest[0];
    if (!name) {
      usage();
      process.exit(1);
    }
    const force = rest.includes("--force");
    await deleteCollection(name, { force });
    return;
  }

  usage();
  process.exit(1);
}

main().catch((e) => {
  console.error("ERROR:", e.message || e);
  process.exit(1);
});
