import { extractPdfPages, chunkWords, detectImagePages } from "./pdf-extract.js";

const file = process.argv[2];

if (!file) {
  console.log("Usage: node pdf-test.js file.pdf");
  process.exit(1);
}

console.log(`Reading PDF: ${file}\n`);

const pages = await extractPdfPages(file);

console.log(`--- TOTAL PAGES: ${pages.length} ---\n`);

if (pages.length === 0) {
  console.log("No pages extracted.");
  process.exit(0);
}

// Show preview of first page
console.log("--- FIRST PAGE PREVIEW ---\n");
console.log(pages[0].text.substring(0, 1000));

console.log("\n--- CHUNKING TEST ---\n");

const chunks = [];

for (const page of pages) {
  const pageChunks = chunkWords(page.text, 220, 40);

  pageChunks.forEach((chunk, index) => {
    chunks.push({
      page: page.page,
      chunk_index: index,
      text: chunk
    });
  });
}

console.log(`Total chunks created: ${chunks.length}\n`);

console.log("--- FIRST 3 CHUNKS ---\n");

console.log(
  chunks.slice(0, chunks.length).map(c => ({
    page: c.page,
    chunk_index: c.chunk_index,
    text_preview: c.text.substring(0, 200)
  }))
);

console.log("\n--- IMAGE DETECTION ---\n");

const imageInfo = await detectImagePages(file);

let anyImages = false;
for (const { page, hasImage } of imageInfo) {
  if (hasImage) {
    anyImages = true;
    console.log(`Page ${page}: contains images`);
  }
}

if (!anyImages) {
  console.log("No images detected in any page.");
}