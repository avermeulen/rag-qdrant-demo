import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function buildContextBlock(retrieved) {
  // Keep it small and readable for workshops
  return retrieved
    .map((r, i) => `(${i + 1}) ${r.text}`)
    .join("\n");
}

/**
 * Generate an answer using retrieved docs as context.
 * retrieved: output of retrieve()
 */
export async function generateAnswer(query, retrieved, { model } = {}) {
  if (!process.env.OPENAI_API_KEY) throw new Error("Missing OPENAI_API_KEY (set it in .env)");

  const context = buildContextBlock(retrieved);

  const resp = await openai.responses.create({
    model: model || process.env.GEN_MODEL || "gpt-5.2",
    input: [
      {
        role: "system",
        content:
          "You are a RAG demo assistant. Use ONLY the provided context. If the context does not contain the answer, say: 'I don't have enough context to answer that.'",
      },
      {
        role: "user",
        content:
          `Question: ${query}\n\n` +
          `Context:\n${context}\n\n` +
          `Answer in 2-5 sentences. Cite sources like [1], [2].`,
      },
    ],
  });

  return {
    answer: resp.output_text,
    used_context: retrieved,
  };
}