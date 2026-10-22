import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { loadBrainGraph } from "@/lib/brain/graph.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.BRAIN_EMBEDDING_MODEL || "embeddinggemma";
const OLLAMA = process.env.BRAIN_OLLAMA_URL || "http://host.docker.internal:11434";
type CachedVector = { fingerprint: string; vector: number[] };
const vectors = new Map<string, CachedVector>();
let inflight: Promise<void> | null = null;
const MAX_DOCS = 140;

function normalized(vector: number[]) {
  const norm = Math.hypot(...vector);
  return norm > 0 ? vector.map(v => v / norm) : vector;
}
async function embed(input: string[]): Promise<number[][]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 100_000);
  try {
    const response = await fetch(OLLAMA + "/api/embed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, input, truncate: true, keep_alive: "3m" }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error("O modelo de embeddings local não está disponível.");
    const data = await response.json() as { embeddings?: number[][] };
    if (!Array.isArray(data.embeddings) || data.embeddings.length !== input.length)
      throw new Error("O modelo retornou vetores incompletos.");
    return data.embeddings.map(vector => {
      if (!Array.isArray(vector) || vector.length < 32 || vector.some(value => !Number.isFinite(value)))
        throw new Error("Vetor de memória inválido.");
      return normalized(vector);
    });
  } finally {
    clearTimeout(timer);
  }
}
async function prepare(docs: { id: string; input: string; fingerprint: string }[]) {
  for (let start = 0; start < docs.length; start += 8) {
    const batch = docs.slice(start, start + 8).filter(doc => vectors.get(doc.id)?.fingerprint !== doc.fingerprint);
    if (!batch.length) continue;
    const response = await embed(batch.map(doc => doc.input));
    batch.forEach((doc, index) => vectors.set(doc.id, { fingerprint: doc.fingerprint, vector: response[index] }));
  }
  const keep = new Set(docs.map(doc => doc.id));
  for (const id of vectors.keys()) if (!keep.has(id)) vectors.delete(id);
}

export async function POST(req: NextRequest) {
  try {
    const input = await req.json() as { query?: unknown };
    if (typeof input.query !== "string" || input.query.trim().length < 3 || input.query.length > 180)
      return NextResponse.json({ error: "Informe uma busca entre 3 e 180 caracteres." }, { status: 400 });
    const graph = await loadBrainGraph();
    const docs = graph.nodes.filter(n => n.kind === "document").slice(0, MAX_DOCS).map(node => {
      const input = (node.label + "\n" + (node.preview || "").slice(0, 1100)).trim();
      return { id: node.id, input, fingerprint: createHash("sha256").update(input).digest("hex") };
    });
    if (!inflight) inflight = prepare(docs).finally(() => { inflight = null; });
    await inflight;
    const [query] = await embed([input.query.trim()]);
    const results = docs.map(doc => {
      const vector = vectors.get(doc.id)?.vector;
      const score = vector?.length === query.length ? vector.reduce((sum, value, i) => sum + value * query[i], 0) : -1;
      return { id: doc.id, score: Math.max(-1, Math.min(1, score)) };
    }).filter(result => result.score > 0).sort((a, b) => b.score - a.score).slice(0, 12);
    return NextResponse.json({ model: MODEL, mode: "local-embeddings", results, indexed: docs.length }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error && /modelo|vetor|abort|fetch failed/i.test(error.message)
      ? "Busca semântica local indisponível. O Cérebro e a busca comum continuam funcionando."
      : "Não foi possível executar a busca semântica.";
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
