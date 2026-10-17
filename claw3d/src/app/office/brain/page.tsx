"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BrainCircuit, FileText, RefreshCw, Search, ShieldCheck, Tag, Users, ZoomIn, ZoomOut, RotateCcw, Network, CalendarClock } from "lucide-react";
import type { BrainGraph, BrainNode } from "@/lib/brain/graph.server";

const WIDTH = 1320, HEIGHT = 780;
type Point = { x: number; y: number };
type Scope = "all" | string;

function layout(graph: BrainGraph) {
  const positions = new Map<string, Point>();
  const agents = graph.nodes.filter(n => n.kind === "agent");
  agents.forEach((agent, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(agents.length, 1);
    const cx = WIDTH / 2 + 345 * Math.cos(a);
    const cy = HEIGHT / 2 + 220 * Math.sin(a);
    positions.set(agent.id, { x: cx, y: cy });
    const documents = graph.nodes.filter(n => n.kind === "document" && n.agentId === agent.agentId);
    documents.forEach((doc, j) => {
      const angle = 2 * Math.PI * j / Math.max(documents.length, 1) - Math.PI / 2;
      const ring = 76 + Math.floor(j / 12) * 35;
      positions.set(doc.id, { x: cx + ring * Math.cos(angle), y: cy + ring * Math.sin(angle) });
    });
  });
  const tags = graph.nodes.filter(n => n.kind === "tag" || n.kind === "topic");
  tags.forEach((tag, i) => {
    const a = i * Math.PI * 2 / Math.max(tags.length, 1) - Math.PI / 2;
    positions.set(tag.id, { x: WIDTH / 2 + 575 * Math.cos(a), y: HEIGHT / 2 + 342 * Math.sin(a) });
  });
  return positions;
}

const colors = { agent: "#68e0ff", document: "#e1b877", tag: "#b99aff", topic: "#75e3b3" } as const;

export default function BrainPage() {
  const router = useRouter();
  const [graph, setGraph] = useState<BrainGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const dragging = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/brain", { cache: "no-store" });
      if (!response.ok) throw new Error("A memória não pôde ser carregada.");
      const data = await response.json() as BrainGraph;
      if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error("Resposta de memória inválida.");
      setGraph(data);
      setSelectedId(current => current && data.nodes.some(n => n.id === current) ? current : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao consultar a memória.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const positions = useMemo(() => graph ? layout(graph) : new Map<string, Point>(), [graph]);
  const agentNodes = graph?.nodes.filter(n => n.kind === "agent") || [];
  const selected = graph?.nodes.find(n => n.id === selectedId) || null;
  const normalized = search.trim().toLocaleLowerCase("pt-BR");
  const visible = useMemo(() => {
    if (!graph) return new Set<string>();
    const matched = new Set(graph.nodes.filter(n => {
      const inside = scope === "all" || n.agentId === scope;
      const hit = !normalized || (n.label + " " + (n.file || "") + " " + (n.preview || "").slice(0, 200)).toLocaleLowerCase("pt-BR").includes(normalized);
      return inside && hit && n.kind !== "tag";
    }).map(n => n.id));
    if (scope === "all" && !normalized) return new Set(graph.nodes.map(n => n.id));
    if (scope !== "all") matched.add("agent:" + scope);
    for (const e of graph.edges) if ((e.kind === "tag" || e.kind === "topic") && matched.has(e.source)) matched.add(e.target);
    return matched;
  }, [graph, normalized, scope]);
  const graphEdges = useMemo(() => graph?.edges.filter(e => visible.has(e.source) && visible.has(e.target)) || [], [graph, visible]);
  const visibleNodes = graph?.nodes.filter(n => visible.has(n.id)) || [];
  const relevant = graphEdges.filter(e => selectedId && (e.source === selectedId || e.target === selectedId))
    .map(e => graph?.nodes.find(n => n.id === (e.source === selectedId ? e.target : e.source))).filter((n): n is BrainNode => Boolean(n));

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#070d15] text-[#edf4fc]" style={{ backgroundImage: "radial-gradient(circle at 52% 25%, rgba(32,75,104,.25), transparent 44%), radial-gradient(circle at 9% 90%, rgba(93,54,112,.17), transparent 36%)" }}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#090f19]/95 px-5 py-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => router.push("/office")} aria-label="Voltar ao escritório" className="rounded-lg border border-white/10 p-2 text-slate-300 transition hover:border-cyan-400/50 hover:text-white"><ArrowLeft size={18}/></button>
          <span className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 p-2.5 text-cyan-300"><BrainCircuit size={22}/></span>
          <div><div className="text-lg font-semibold tracking-tight">Cérebro <span className="font-normal text-cyan-300">/ Memória</span></div><div className="text-xs text-slate-400">ClawStack · mapa de conhecimento dos agentes</div></div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 px-3 py-1.5 text-emerald-300 sm:inline-flex"><ShieldCheck size={13}/> Somente leitura</span>
          <button type="button" onClick={() => void reload()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-slate-200 hover:bg-white/10 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/> Atualizar</button>
        </div>
      </header>
      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)_300px]">
        <aside className="flex min-h-0 flex-col border-b border-white/10 bg-[#0b121e]/85 p-4 lg:border-b-0 lg:border-r">
          <div className="mb-4 text-[11px] font-semibold uppercase tracking-[.23em] text-cyan-300/85">Explorar memória</div>
          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#070d15] px-3 py-2 focus-within:border-cyan-400/50"><Search size={16} className="text-slate-400"/><input aria-label="Buscar na memória" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar assuntos, arquivos..." className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500"/></label>
          <div className="mt-6 mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><Users size={14}/> Agentes</div>
          <div className="flex min-h-0 flex-col gap-1 overflow-y-auto">
            <button onClick={() => setScope("all")} className={`rounded-lg px-3 py-2 text-left text-sm transition ${scope === "all" ? "bg-cyan-400/12 text-cyan-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}>Todos os agentes <span className="float-right text-xs opacity-60">{graph?.agents || 0}</span></button>
            {agentNodes.map(agent => <button key={agent.id} onClick={() => { setScope(agent.agentId!); setSelectedId(agent.id); }} className={`rounded-lg px-3 py-2 text-left text-sm transition ${scope === agent.agentId ? "bg-cyan-400/12 text-cyan-200" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><span className="mr-2 text-cyan-400">●</span>{agent.label}</button>)}
          </div>
          <div className="mt-auto hidden border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-500 lg:block">Os nós representam arquivos reais do OpenClaw. As relações mostram propriedade, referências Markdown, tags e tipos de arquivo compartilhados.</div>
        </aside>
        <section className="relative min-h-[340px] overflow-hidden" aria-label="Grafo interativo de memória">
          <div className="pointer-events-none absolute inset-0 opacity-35" style={{backgroundImage:"radial-gradient(#56728a 0.7px, transparent .7px)",backgroundSize:"25px 25px"}}/>
          {loading && !graph ? <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 text-slate-300"><RefreshCw className="animate-spin" size={18}/> Lendo memórias do OpenClaw...</div> : null}
          {error ? <div role="alert" className="absolute top-5 left-5 z-10 rounded-lg border border-rose-400/25 bg-rose-950/80 p-4 text-sm text-rose-200">{error}</div> : null}
          {!loading && graph && graph.documents === 0 ? <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-400">Nenhum documento Markdown foi encontrado nos workspaces do OpenClaw. Nenhuma memória fictícia foi criada.</div> : null}
          <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-white/10 bg-[#0b1523]/90 px-3 py-1.5"><span className="mr-2 text-cyan-300">●</span>Agentes</span>
            <span className="rounded-full border border-white/10 bg-[#0b1523]/90 px-3 py-1.5"><span className="mr-2 text-amber-300">●</span>Documentos</span>
            <span className="rounded-full border border-white/10 bg-[#0b1523]/90 px-3 py-1.5"><span className="mr-2 text-violet-300">●</span>Tags</span>
            <span className="rounded-full border border-white/10 bg-[#0b1523]/90 px-3 py-1.5"><span className="mr-2 text-emerald-300">●</span>Tipos de arquivo</span>
          </div>
          <svg className="h-full w-full touch-none cursor-grab active:cursor-grabbing" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Mapa com agentes, documentos e tags" onPointerDown={e => { if (e.target !== e.currentTarget) return; dragging.current = {x:e.clientX,y:e.clientY,ox:offset.x,oy:offset.y}; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (!dragging.current) return; const bounds=e.currentTarget.getBoundingClientRect(); setOffset({x:dragging.current.ox+(e.clientX-dragging.current.x)*WIDTH/bounds.width,y:dragging.current.oy+(e.clientY-dragging.current.y)*HEIGHT/bounds.height}); }} onPointerUp={e => {dragging.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}} onPointerCancel={() => {dragging.current=null;}}>
            <g transform={`translate(${offset.x} ${offset.y}) scale(${zoom})`}>
              {graphEdges.map((e,i) => {const a=positions.get(e.source),b=positions.get(e.target);return a&&b?<line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.kind==="reference"?"#b99aff":e.kind==="tag"?"#7a5ea0":e.kind==="topic"?"#75e3b3":"#5d849a"} strokeWidth={e.kind==="reference"?2:1.2} opacity={selectedId&&(e.source===selectedId||e.target===selectedId)?.85:.27}/>:null;})}
              {visibleNodes.map(n=>{const p=positions.get(n.id);if(!p)return null;const active=selectedId===n.id,rad=n.kind==="agent"?15:n.kind==="tag"?6:8;return <g key={n.id} onClick={()=>setSelectedId(n.id)} className="cursor-pointer" role="button" aria-label={n.label} tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" ")setSelectedId(n.id);}}>
                {active?<circle cx={p.x} cy={p.y} r={rad+12} stroke={colors[n.kind]} strokeWidth={1.7} fill="none" opacity={.7}/>:null}
                <circle cx={p.x} cy={p.y} r={rad+4} fill={colors[n.kind]} opacity={.11}/>
                <circle cx={p.x} cy={p.y} r={rad} fill={colors[n.kind]} stroke="#0b1522" strokeWidth={2}/>
                {n.kind!=="tag"||active?<text x={p.x} y={p.y+rad+17} fill={active?"#fff":"#b8c9d9"} textAnchor="middle" fontSize={n.kind==="agent"?17:12} fontWeight={n.kind==="agent"?700:400} paintOrder="stroke" stroke="#09101b" strokeWidth={3}>{n.label.length>24?n.label.slice(0,22)+"…":n.label}</text>:null}
                <title>{n.label}{n.file?" · "+n.file:""}</title>
              </g>;})}
            </g>
          </svg>
          <div className="absolute right-4 bottom-4 flex items-center gap-1 rounded-xl border border-white/10 bg-[#0c1522]/95 p-1">
            <button aria-label="Diminuir zoom" onClick={()=>setZoom(z=>Math.max(.5,+(z-.15).toFixed(2)))} className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><ZoomOut size={17}/></button>
            <span className="min-w-10 text-center text-xs text-slate-400">{Math.round(zoom*100)}%</span>
            <button aria-label="Aumentar zoom" onClick={()=>setZoom(z=>Math.min(2.5,+(z+.15).toFixed(2)))} className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><ZoomIn size={17}/></button>
            <button aria-label="Centralizar grafo" onClick={()=>{setZoom(1);setOffset({x:0,y:0});}} className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><RotateCcw size={17}/></button>
          </div>
          <div className="absolute bottom-5 left-5 text-[11px] text-slate-500">{visibleNodes.length} nós visíveis · arraste o fundo para mover</div>
        </section>
        <aside className="flex min-h-0 flex-col border-t border-white/10 bg-[#0b121e]/90 p-5 lg:border-t-0 lg:border-l">
          <div className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.2em] text-slate-400"><Network size={15}/> Detalhes do conhecimento</div>
          {selected ? <>
            <span className="mb-2 flex items-center gap-2 text-xs" style={{color:colors[selected.kind]}}>{selected.kind==="agent"?<Users size={14}/>:selected.kind==="tag"?<Tag size={14}/>:<FileText size={14}/>} {selected.kind==="agent"?"Agente":selected.kind==="tag"?"Tag":selected.kind==="topic"?"Tipo de arquivo":"Documento Markdown"}</span>
            <h2 className="mb-3 break-words text-xl font-semibold leading-snug">{selected.label}</h2>
            {selected.file?<div className="mb-4 break-all rounded-lg border border-white/10 bg-white/5 p-3 font-mono text-[11px] text-slate-400">{selected.agentId} / {selected.file}</div>:null}
            {selected.updatedAt?<div className="mb-4 flex items-center gap-2 text-xs text-slate-500"><CalendarClock size={13}/> Atualizado {new Date(selected.updatedAt).toLocaleDateString("pt-BR")}</div>:null}
            {selected.preview?<div className="mb-4 min-h-0 flex-1 overflow-auto rounded-xl border border-white/10 bg-[#080e18] p-3"><pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-300">{selected.preview}</pre></div>:<p className="mb-5 text-sm leading-relaxed text-slate-400">Selecione um documento relacionado para visualizar uma prévia de sua memória original.</p>}
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Conexões ({relevant.length})</div>
            <div className="max-h-48 space-y-1 overflow-auto">{relevant.slice(0,22).map((n,i)=><button key={n.id+"-"+i} onClick={()=>setSelectedId(n.id)} className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-xs text-slate-300 hover:bg-white/10">{n.label}</button>)}</div>
          </>:<div className="flex flex-1 flex-col items-center justify-center gap-3 text-center"><BrainCircuit size={48} className="text-cyan-400/50"/><p className="text-sm font-medium">Selecione um nó do Cérebro</p><p className="max-w-56 text-xs leading-relaxed text-slate-500">Explore agentes, documentos de memória, referências e tags. Nenhum dado é modificado.</p></div>}
          <div className="mt-auto border-t border-white/10 pt-4 text-[11px] leading-relaxed text-slate-500">{graph?.source||"OpenClaw"}{graph?<><div className="mt-1">{graph.agents} agentes · {graph.documents} documentos · {graph.edges.length} relações</div><div>Atualizado: {new Date(graph.generatedAt).toLocaleString("pt-BR")}</div></>:null}</div>
        </aside>
      </div>
    </div>
  );
}