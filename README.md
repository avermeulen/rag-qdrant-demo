# RAG + Qdrant Demo

This project is a minimal Retrieval-Augmented Generation (RAG) demo using:

- **OpenAI** for embeddings and answer generation
- **Qdrant** as a vector database
- **Node.js (ESM)** scripts to ingest data, search, and run RAG queries

You can try two main flows:

- Create embeddings from a **small in-memory text corpus** (code snippet "docs")
- Create embeddings from a **PDF document** and query it

---

## Prerequisites

- Node.js 20+ (ESM enabled; you are using Node 22)
- A running Qdrant instance (e.g. via Docker at `http://localhost:6333`)
- An OpenAI API key

Create a `.env` file in the project root:

```bash
echo "OPENAI_API_KEY=sk-..." > .env
# Optional overrides
# QDRANT_URL=http://localhost:6333
# COLLECTION=rag_demo
# PDF_COLLECTION=rag_pdf_bess
# EMBEDDING_MODEL=text-embedding-3-small
# GEN_MODEL=gpt-5.2
```

---

## 1. Text demo (simple in-memory docs)

This flow uses the small `docs` array in [docs.js](docs.js), builds embeddings, stores them in Qdrant, and lets you run keyword-style and RAG-style queries over them.

### Step 1: Ingest text docs into Qdrant

Run:

```bash
node index.js
```

What this does (see [index.js](index.js)):

- Uses `docs` from [docs.js](docs.js)
- Calls OpenAI embeddings (`text-embedding-3-small`) on each string
- Recreates a Qdrant collection named `rag_demo`
- Upserts one point per doc with payload `{ text: <doc text> }`

### Step 2: Search / RAG over the text docs

Use [search.js](search.js):

```bash
# Plain vector search
node search.js search "python snake enclosure"

# RAG-style answer using retrieved docs as context
node search.js rag "How do I use Python for backend APIs?"
```

Under the hood:

- [retrieve.js](retrieve.js) embeds your query with OpenAI and searches Qdrant
- [generate.js](generate.js) builds a short context block from retrieved docs and asks the OpenAI model to answer, constrained to that context

---

## 2. PDF demo (chunk + embed a PDF)

This flow extracts text from a PDF, chunks it into overlapping segments, embeds the chunks, stores them in a separate Qdrant collection, and then lets you query that collection.

### Step 1: Ingest a PDF

Run:

```bash
node ingest-pdf.js "./Industrial BESS 7.5MW-15MWh.pdf"
```

(Replace the path with your own PDF as needed.)

What this does (see [ingest-pdf.js](ingest-pdf.js)):

- Uses [pdf-extract.js](pdf-extract.js) + `pdfjs-dist` to:
  - Read the PDF as pages (`extractPdfPages`)
  - Clean text and build overlapping word chunks (`chunkWords`)
- Embeds each chunk with OpenAI embeddings (`EMBEDDING_MODEL`, default `text-embedding-3-small`)
- Ensures a Qdrant collection exists (default `rag_pdf_bess` via `PDF_COLLECTION`)
- Upserts points into Qdrant with payload:
  - `source_type: "pdf"`
  - `source_file`: original PDF filename
  - `page`: page number
  - `chunk_index`: chunk index within the page
  - `text`: the chunk text

Chunking parameters (in [pdf-extract.js](pdf-extract.js)) are tuned for retrieval:

- `chunkSize` ≈ 220 words
- `overlap` ≈ 40 words

### Step 2: Query the PDF collection

Use [pdf-search.js](pdf-search.js) (or another script you wire up) to query the PDF collection. A typical pattern is:

```bash
node pdf-search.js "grid-forming inverter"
```

A typical PDF search script would:

- Use the same embedding model as ingestion
- Search Qdrant in the `PDF_COLLECTION` (default `rag_pdf_bess`)
- Print top-matching chunks (with page numbers and source file) and/or feed them into the RAG answer generator in [generate.js](generate.js)

---

## What is RAG?

Retrieval-Augmented Generation (RAG) is a pattern where a language model does **not** answer questions from its own training data alone; instead, it first **retrieves** relevant information from an external knowledge base and then **generates** an answer grounded in that retrieved context.

Typical RAG steps are:

1. **Ingest**
   - Prepare your data (docs, PDFs, etc.) and convert it into vector embeddings.
   - Store those embeddings and metadata in a vector database (Qdrant here).

2. **Retrieve**
   - Embed the user’s query with the same embedding model.
   - Use vector search (cosine similarity) to find the most relevant stored chunks.

3. **Generate**
   - Build a context block from the retrieved chunks.
   - Ask an LLM to answer the question **using only that context**.

## How RAG works here (high level)

1. **Ingest**
   - Convert text (docs or PDF chunks) into embeddings with OpenAI
   - Store them in Qdrant along with helpful metadata (page, source, etc.)

2. **Retrieve**
   - Embed a user query
   - Vector-search Qdrant for nearest neighbors

3. **Generate**
   - Build a context string from the top-k retrieved texts
   - Ask an OpenAI model to answer **only using that context**

This makes it easy to swap in different data sources (text arrays, PDFs, etc.) while keeping the same retrieval and answer-generation pipeline.

### Cosine-based embedding queries in Qdrant

- Both ingestion scripts store vectors in Qdrant collections configured with `distance: "Cosine"`.
- At query time (see [retrieve.js](retrieve.js)), the query text is embedded with the same model and sent to `qdrant.search`.
- Qdrant computes cosine similarity between the query vector and stored vectors, returning the closest points with a `score` (higher score ≈ more similar).
- The payloads of these top matches (their `text`, `page`, etc.) become the context used by the RAG answer generator in [generate.js](generate.js).

---

## Useful scripts

- `index.js` – ingest simple text docs from [docs.js](docs.js) into Qdrant
- `search.js` – run search or RAG over the text collection
- `ingest-pdf.js` – ingest a PDF file into a Qdrant collection as chunks
- `pdf-extract.js` – PDF page extraction, cleaning, and chunking utilities
- `retrieve.js` – shared query→embedding→Qdrant search helper
- `generate.js` – shared RAG-style answer generator
- `manage-qdrant.js` – inspect and clean up Qdrant collections (see below)

You can copy or extend these scripts to plug in your own domain data or tweak chunking, models, and Qdrant collection settings for your use case.

---

## Managing Qdrant data

Use [manage-qdrant.js](manage-qdrant.js) to inspect and reset collections in your Qdrant instance. It uses `QDRANT_URL` from `.env` (default `http://localhost:6333`).

**List all collections**

```bash
node manage-qdrant.js list
```

**Show collection info and a sample of points**

```bash
node manage-qdrant.js show rag_demo       # default 10 points
node manage-qdrant.js show rag_pdf_bess 5 # custom limit
```

This prints collection metadata and the IDs/payloads of the first few points, which is useful to verify what has been ingested.

**Delete a collection and all its records**

```bash
node manage-qdrant.js delete rag_pdf_bess --force
```

The `--force` flag is required to avoid accidental deletes. This is handy when you want to start from scratch with a clean collection during experiments or workshops.