import { NextResponse } from "next/server";
import { loadBrainGraph } from "@/lib/brain/graph.server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const graph = await loadBrainGraph();
    return NextResponse.json(graph, {
      headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    // Never expose local filesystem details or stack traces to the client.
    return NextResponse.json({ error: "Não foi possível ler a memória do OpenClaw." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
