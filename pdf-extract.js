import fs from "fs";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

export async function extractPdfPages(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = getDocument({ data });
  const pdf = await loadingTask.promise;

  const pages = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const strings = content.items.map((item) => item.str);

    const text = cleanText(strings.join(" "));
    pages.push({ page: pageNum, text });
  }

  return pages;
}

export async function detectImagePages(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const loadingTask = getDocument({ data });
  const pdf = await loadingTask.promise;

  const result = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const opList = await page.getOperatorList();

    const hasImage = opList.fnArray.some((fn) =>
      fn === OPS.paintImageXObject ||
      fn === OPS.paintImageXObjectRepeat ||
      fn === OPS.paintJpegXObject
    );

    result.push({ page: pageNum, hasImage });
  }

  return result;
}

export function cleanText(text) {
  return text
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Chunk a page of text into overlapping chunks (better retrieval).
 * chunkSize and overlap are word counts.
 */
export function chunkWords(text, chunkSize = 220, overlap = 40) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];

  let i = 0;
  while (i < words.length) {
    const slice = words.slice(i, i + chunkSize).join(" ");
    if (slice.length > 0) chunks.push(slice);
    i += Math.max(1, chunkSize - overlap);
  }

  return chunks;
}