import OpenAI from "openai";
import { QdrantClient } from "@qdrant/js-client-rest";
import { docs } from "./docs.js";
import 'dotenv/config'

const collection = "rag_demo";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const qdrant = new QdrantClient({
  url: "http://localhost:6333"
});

async function embed(texts){

  const res = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts
  });

  return res.data.map(d => d.embedding);
}

async function main(){

  console.log("Creating embeddings...");

  const vectors = await embed(docs);

  const vectorSize = vectors[0].length;

  console.log("Creating Qdrant collection");

  await qdrant.recreateCollection(collection,{
    vectors:{
      size: vectorSize,
      distance:"Cosine"
    }
  });

  console.log("Uploading vectors");

  const points = docs.map((doc,i)=>({
    id:i,
    vector:vectors[i],
    payload:{
      text:doc
    }
  }));

  await qdrant.upsert(collection,{
    wait:true,
    points
  });

  console.log("Index complete");

}

main();