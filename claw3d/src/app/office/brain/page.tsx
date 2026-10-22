"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ArrowLeft, BrainCircuit, Check, ChevronDown, ChevronUp, CircleHelp, Expand, FileText, Filter, Focus, Grip, Link2, Maximize2, Minus, Plus, RefreshCw, RotateCcw, Search, ShieldCheck, SlidersHorizontal, Tag, X } from "lucide-react";
import type { BrainGraph, BrainNode, BrainEdge } from "@/lib/brain/graph.server";

const BrainGraph3D = dynamic(() => import("./BrainGraph3D"), { ssr: false });

const WIDTH = 1440;
const HEIGHT = 900;
type Point = { x: number; y: number };
type View = { zoom: number; x: number; y: number };
type EdgeKind = BrainEdge["kind"];
type Drag = { mode: "pan" | "node"; originX: number; originY: number; start: View; nodeId?: string; startPoint?: Point; moved: boolean };

const palette = ["#33f569", "#f5e52c", "#ff646c", "#dc64e9", "#24dcd5", "#ff91c3", "#8cfc45"];
const edgeTitles: Record<EdgeKind, string> = {
  owns: "Arquivos dos agentes",
  reference: "Referências explícitas",
  tag: "Tags",
  topic: "Tipos de arquivo",
  similarity: "Similaridade textual (estimada)",
};
const allKinds: EdgeKind[] = ["owns", "reference", "tag", "topic", "similarity"];
const cap = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function nodeColor(node: BrainNode) {
  if (node.kind === "agent") return palette[hash(node.id) % 5];
  if (node.kind === "tag") return "#ff7379";
  if (node.kind === "topic") return palette[(hash(node.label) + 2) % palette.length];
  return palette[(hash(node.id) >>> 4) % palette.length];
}

function createLayout(graph: BrainGraph) {
  // Deterministic force-directed layout. No physics timers, randomness or
  // data writes; the same memory graph yields the same initial positions.
  const nodes = graph.nodes, count = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const degree = new Map(nodes.map(n => [n.id, 0]));
  for (const e of graph.edges) {
    degree.set(e.source, (degree.get(e.source) || 0) + 1);
    degree.set(e.target, (degree.get(e.target) || 0) + 1);
  }
  const agents = nodes.filter(n => n.kind === "agent");
  const positions = nodes.map(n => {
    const a = agents.findIndex(agent => agent.agentId === n.agentId);
    const angle = -Math.PI / 2 + (a >= 0 ? a : 0) * Math.PI * 2 / Math.max(agents.length, 1);
    const cx = WIDTH / 2 + Math.cos(angle) * 246;
    const cy = HEIGHT / 2 + Math.sin(angle) * 180;
    const jitter = hash(n.id);
    const localAngle = (jitter % 360) * Math.PI / 180;
    if (n.kind === "agent") return { x: cx, y: cy };
    if (n.kind === "topic") return { x: WIDTH / 2 + Math.cos(localAngle) * 128, y: HEIGHT / 2 + Math.sin(localAngle) * 128 };
    if (n.kind === "tag") return { x: WIDTH / 2 + Math.cos(localAngle) * 350, y: HEIGHT / 2 + Math.sin(localAngle) * 290 };
    const radius = 55 + ((jitter >>> 12) % 130);
    return { x: cx + Math.cos(localAngle) * radius, y: cy + Math.sin(localAngle) * radius };
  });
  const velocities = positions.map(() => ({ x: 0, y: 0 }));
  const links = graph.edges.map(edge => {
    const a = index.get(edge.source), b = index.get(edge.target);
    return a === undefined || b === undefined ? null : { a, b, kind: edge.kind };
  }).filter((link): link is { a: number; b: number; kind: EdgeKind } => link !== null);
  const iterations = Math.min(190, Math.max(100, Math.round(22000 / Math.max(count, 1))));
  for (let tick = 0; tick < iterations; tick++) {
    const forces = positions.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = positions[j].x - positions[i].x, dy = positions[j].y - positions[i].y;
        const dsq = dx * dx + dy * dy + 80;
        const mag = Math.min(10, 6400 / dsq) / Math.sqrt(dsq);
        forces[i].x -= dx * mag;
        forces[i].y -= dy * mag;
        forces[j].x += dx * mag;
        forces[j].y += dy * mag;
      }
    }
    for (const link of links) {
      const a = positions[link.a], b = positions[link.b];
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.max(1, Math.hypot(dx, dy));
      const target = link.kind === "owns" ? 102 : link.kind === "similarity" ? 92 : link.kind === "topic" ? 114 : 96;
      const force = (dist - target) * (link.kind === "owns" ? 0.016 : 0.011);
      forces[link.a].x += dx / dist * force;
      forces[link.a].y += dy / dist * force;
      forces[link.b].x -= dx / dist * force;
      forces[link.b].y -= dy / dist * force;
    }
    for (let i = 0; i < count; i++) {
      const pos = positions[i], v = velocities[i];
      const centerGravity = nodes[i].kind === "tag" ? 0.004 : 0.0065;
      const fx = forces[i].x + (WIDTH / 2 - pos.x) * centerGravity
        + (pos.x < 105 ? (105 - pos.x) * 0.045 : pos.x > WIDTH - 105 ? (WIDTH - 105 - pos.x) * 0.045 : 0);
      const fy = forces[i].y + (HEIGHT / 2 - pos.y) * centerGravity
        + (pos.y < 112 ? (112 - pos.y) * 0.045 : pos.y > HEIGHT - 112 ? (HEIGHT - 112 - pos.y) * 0.045 : 0);
      v.x = cap((v.x + fx) * 0.77, -11, 11);
      v.y = cap((v.y + fy) * 0.77, -11, 11);
      pos.x = cap(pos.x + v.x, 36, WIDTH - 36);
      pos.y = cap(pos.y + v.y, 36, HEIGHT - 36);
    }
  }
  return { positions: new Map(nodes.map((n, i) => [n.id, positions[i]])), degree };
}

function short(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

export default function BrainPage() {
  const router = useRouter();
  const [graph, setGraph] = useState<BrainGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [semanticResults, setSemanticResults] = useState<{ id: string; score: number }[] | null>(null);
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [semanticError, setSemanticError] = useState("");
  const [semanticModel, setSemanticModel] = useState("");
  const [scope, setScope] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [edgeKinds, setEdgeKinds] = useState<EdgeKind[]>(allKinds);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [movedNodes, setMovedNodes] = useState<Record<string, Point>>({});
  const [autoUpdate, setAutoUpdate] = useState(false);
  const [graphMode, setGraphMode] = useState<"3d" | "2d">("3d");
  const [elasticity, setElasticity] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [graphCommand, setGraphCommand] = useState<{ id: number; action: "closer" | "farther" | "center" | "reset" }>({ id: 0, action: "center" });
  const send3DCommand = (action: "closer" | "farther" | "center" | "reset") => setGraphCommand(prev => ({ id: prev.id + 1, action }));
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);

  const reload = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/brain", { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível consultar as memórias.");
      const data = await response.json() as BrainGraph;
      if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) throw new Error("Formato inesperado do grafo.");
      setGraph(data);
      setSelectedId(current => current && data.nodes.some(n => n.id === current) ? current : null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro na leitura de memórias.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    if (!canvas.getContext("webgl2") && !canvas.getContext("webgl")) setGraphMode("2d");
  }, []);
  useEffect(() => {
    if (!autoUpdate) return;
    const timer = window.setInterval(() => { void reload(); }, 30000);
    return () => window.clearInterval(timer);
  }, [autoUpdate, reload]);

  const searchSemantic = useCallback(async () => {
    if (query.trim().length < 3 || semanticBusy) return;
    setSemanticBusy(true);
    setSemanticError("");
    try {
      const response = await fetch("/api/brain/semantic", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim() }),
      });
      const data = await response.json() as { results?: { id: string; score: number }[]; model?: string; error?: string };
      if (!response.ok || !Array.isArray(data.results)) throw new Error(data.error || "Busca semântica indisponível.");
      setSemanticResults(data.results);
      setSemanticModel(data.model || "Ollama");
    } catch (error) {
      setSemanticError(error instanceof Error ? error.message : "Falha na busca semântica.");
      setSemanticResults(null);
    } finally {
      setSemanticBusy(false);
    }
  }, [query, semanticBusy]);

  const base = useMemo(() => graph ? createLayout(graph) : { positions: new Map<string, Point>(), degree: new Map<string, number>() }, [graph]);
  const getPoint = useCallback((id: string) => movedNodes[id] || base.positions.get(id), [movedNodes, base]);
  const agents = useMemo(() => graph?.nodes.filter(n => n.kind === "agent") || [], [graph]);
  const selected = graph?.nodes.find(n => n.id === selectedId) || null;
  const focus = hoverId || selectedId;

  const visibleIds = useMemo(() => {
    if (!graph) return new Set<string>();
    const text = semanticResults ? "" : query.trim().toLocaleLowerCase("pt-BR");
    if (semanticResults) {
      const ids = new Set(semanticResults.map(result => result.id));
      for (const edge of graph.edges) if (ids.has(edge.source) && (edge.kind === "tag" || edge.kind === "topic")) ids.add(edge.target);
      return ids;
    }
    if (scope === "all" && !text) return new Set(graph.nodes.map(n => n.id));
    const ids = new Set(graph.nodes.filter(n =>
      (scope === "all" || n.agentId === scope) &&
      (!text || (n.label + " " + (n.file || "") + " " + (n.preview || "").slice(0, 900)).toLocaleLowerCase("pt-BR").includes(text))
    ).map(n => n.id));
    if (scope !== "all") ids.add("agent:" + scope);
    // Keep connected categories visible, but never manufacture extra nodes.
    for (const edge of graph.edges) if (ids.has(edge.source) && ["topic", "tag"].includes(edge.kind)) ids.add(edge.target);
    return ids;
  }, [graph, query, scope, semanticResults]);

  const visibleNodes = useMemo(() => graph?.nodes.filter(n => visibleIds.has(n.id)) || [], [graph, visibleIds]);
  const edges = useMemo(() => graph?.edges.filter(e => visibleIds.has(e.source) && visibleIds.has(e.target) && edgeKinds.includes(e.kind)) || [], [graph, visibleIds, edgeKinds]);
  const adjacent = useMemo(() => {
    const ids = new Set<string>();
    if (focus) {
      ids.add(focus);
      for (const e of edges) if (e.source === focus || e.target === focus) { ids.add(e.source); ids.add(e.target); }
    }
    return ids;
  }, [edges, focus]);
  const relations = selected ? edges.filter(e => e.source === selected.id || e.target === selected.id)
    .map(e => ({ kind: e.kind, score: e.score, terms: e.sharedTerms, node: graph?.nodes.find(n => n.id === (e.source === selected.id ? e.target : e.source)) }))
    .filter((relation): relation is { kind: EdgeKind; score: number | undefined; terms: string[] | undefined; node: BrainNode } => Boolean(relation.node)) : [];

  function zoomTo(next: number, clientX?: number, clientY?: number) {
    const bounds = svgRef.current?.getBoundingClientRect();
    if (!bounds) { setView(v => ({ ...v, zoom: cap(next, 0.38, 3.4) })); return; }
    const cursorX = clientX === undefined ? WIDTH / 2 : (clientX - bounds.left) * WIDTH / bounds.width;
    const cursorY = clientY === undefined ? HEIGHT / 2 : (clientY - bounds.top) * HEIGHT / bounds.height;
    setView(v => {
      const scale = cap(next, 0.38, 3.4);
      return { zoom: scale, x: cursorX - ((cursorX - v.x) / v.zoom) * scale, y: cursorY - ((cursorY - v.y) / v.zoom) * scale };
    });
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const current = drag.current, svg = svgRef.current;
    if (!current || !svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = (e.clientX - current.originX) * WIDTH / rect.width;
    const dy = (e.clientY - current.originY) * HEIGHT / rect.height;
    if (Math.abs(dx) + Math.abs(dy) > 5) current.moved = true;
    if (current.mode === "pan") setView({ ...current.start, x: current.start.x + dx, y: current.start.y + dy });
    else if (current.nodeId && current.startPoint) setMovedNodes(v => ({
      ...v, [current.nodeId!]: { x: current.startPoint!.x + dx / current.start.zoom, y: current.startPoint!.y + dy / current.start.zoom }
    }));
  }

  function onUp(e: React.PointerEvent<SVGSVGElement>) {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  function beginNode(e: React.PointerEvent<SVGGElement>, node: BrainNode) {
    e.stopPropagation();
    setSelectedId(node.id);
    setDetailsOpen(true);
    const point = getPoint(node.id);
    if (!point) return;
    drag.current = { mode: "node", nodeId: node.id, startPoint: point, start: view, originX: e.clientX, originY: e.clientY, moved: false };
    svgRef.current?.setPointerCapture(e.pointerId);
  }

  function toggleKind(kind: EdgeKind) {
    setEdgeKinds(old => old.includes(kind) ? old.filter(v => v !== kind) : [...old, kind]);
  }

  const stats = graph ? graph.agents + " agentes · " + graph.documents + " memórias · " + graph.edges.length + " relações" : "Lendo memórias…";
  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#15141c] text-white"
      style={{ backgroundImage: "radial-gradient(ellipse at 6% 38%, rgba(105,48,100,.28) 0%, transparent 43%), radial-gradient(ellipse at 85% 42%, rgba(22,101,100,.22) 0%, transparent 50%), linear-gradient(118deg, #261a2a 0%, #151b27 50%, #102b29 100%)" }}>
      <header className="relative z-30 flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#111219]/90 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => router.push("/office")} aria-label="Voltar ao escritório" title="Voltar ao escritório 3D" className="rounded-lg p-2 text-slate-300 hover:bg-white/10"><ArrowLeft size={18}/></button>
          <span className="text-emerald-400"><BrainCircuit size={21}/></span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-bold tracking-wide">Cérebro <span className="text-slate-400 font-normal">· mapa de memória</span></h1>
            <div className="hidden text-[10px] tracking-wide text-slate-500 sm:block">ClawStack / OpenClaw</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-[11px] text-emerald-300 md:flex"><ShieldCheck size={13}/> Somente leitura</span>
          <button type="button" onClick={() => void reload()} title="Atualizar memórias" aria-label="Atualizar memórias" className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/></button>
          <button type="button" onClick={() => setFiltersOpen(v => !v)} aria-label="Abrir filtros do grafo" className={"inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition " + (filtersOpen ? "border-emerald-400/45 bg-emerald-300/10 text-emerald-200" : "border-white/15 text-slate-300 hover:bg-white/10")}><SlidersHorizontal size={15}/> Filtros</button>
        </div>
      </header>

      <section className="relative min-h-0 flex-1 overflow-hidden" aria-label="Mapa de conhecimento interativo">
        <div className="pointer-events-none absolute inset-0 opacity-[.18]" style={{ backgroundImage: "radial-gradient(#b1c3bb .65px, transparent .65px)", backgroundSize: "27px 27px" }}/>
        <div className="absolute left-3 top-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2 rounded-xl border border-white/10 bg-[#11151e]/90 p-2 shadow-lg backdrop-blur sm:left-5 sm:top-5">
          <Search size={16} className="mx-1 shrink-0 text-slate-400"/>
          <input type="search" aria-label="Buscar na memória" placeholder="Buscar memórias, agentes, projetos..." value={query} onChange={e => { setQuery(e.target.value); setSemanticResults(null); setSemanticError(""); }} className="w-48 min-w-0 bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500 sm:w-72"/>
          {query ? <button onClick={() => { setQuery(""); setSemanticResults(null); setSemanticError(""); }} aria-label="Limpar busca" className="p-1 text-slate-400 hover:text-white"><X size={14}/></button> : null}
        </div>
        <button type="button" onClick={() => void searchSemantic()} disabled={query.trim().length < 3 || semanticBusy} aria-label="Buscar por significado com embeddings locais" className="absolute left-3 top-[72px] z-20 rounded-lg border border-emerald-400/30 bg-[#12231f]/95 px-3 py-2 text-[11px] text-emerald-200 shadow-lg disabled:opacity-50 sm:left-5">{semanticBusy ? "Indexando memórias… aguarde" : "Buscar por significado (IA local)"}</button>
        {(semanticResults || semanticError) ? <aside className="absolute left-3 top-[113px] z-20 max-h-[45%] w-[min(330px,calc(100%-24px))] overflow-auto rounded-xl border border-white/15 bg-[#11151e]/95 p-3 text-xs shadow-2xl sm:left-5">
          {semanticError ? <p role="alert" className="text-amber-300">{semanticError}</p> : <><div className="mb-2 text-emerald-300">{semanticResults?.length || 0} resultados · {semanticModel}</div>{semanticResults?.map(result => {const n=graph?.nodes.find(node => node.id === result.id);return <button key={result.id} type="button" onClick={() => { setSelectedId(result.id); setDetailsOpen(true); }} className="block w-full rounded-lg px-2 py-2 text-left text-slate-200 hover:bg-white/10"><span className="block truncate">{n?.label || result.id}</span><span className="text-[10px] text-slate-400">Similaridade vetorial: {Math.round(result.score * 100)}%</span></button>;})}</>}
        </aside> : null}
        <div className="absolute right-3 top-4 z-20 flex flex-col items-end gap-2 sm:right-5">
          <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#11151e]/95 p-1 text-xs shadow-lg backdrop-blur">
            <button type="button" aria-label="Visualização espacial 3D" onClick={() => setGraphMode("3d")}
              className={"rounded-lg px-3 py-1.5 font-semibold " + (graphMode === "3d" ? "bg-emerald-500/20 text-emerald-200" : "text-slate-400 hover:bg-white/10")}>3D</button>
            <button type="button" aria-label="Visualização clássica 2D" onClick={() => setGraphMode("2d")}
              className={"rounded-lg px-3 py-1.5 font-semibold " + (graphMode === "2d" ? "bg-emerald-500/20 text-emerald-200" : "text-slate-400 hover:bg-white/10")}>2D</button>
          </div>
          {graphMode === "3d" ? <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#11151e]/90 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
            <label htmlFor="brain-elasticity">Elasticidade</label>
            <input id="brain-elasticity" aria-label="Elasticidade do grafo" type="range" min=".25" max="2" step=".05" value={elasticity}
              onChange={e => setElasticity(Number(e.target.value))} className="w-20 accent-emerald-400"/>
            <button type="button" onClick={() => setAutoRotate(value => !value)}
              aria-label={autoRotate ? "Parar rotação automática" : "Ativar rotação automática"}
              className={"rounded-md px-2 py-1 " + (autoRotate ? "bg-emerald-400/15 text-emerald-200" : "text-slate-400 hover:bg-white/10")}>
              {autoRotate ? "Pausar giro" : "Girar"}
            </button>
          </div> : null}
        </div>

        {loading && !graph ? <div role="status" className="absolute inset-0 z-30 flex items-center justify-center gap-3 bg-[#15141c]/70 text-sm text-slate-200"><RefreshCw className="animate-spin" size={21}/> Lendo os arquivos de memória reais...</div> : null}
        {error ? <div role="alert" className="absolute right-5 top-16 z-30 rounded-lg border border-rose-400/50 bg-[#341922] p-3 text-sm text-rose-200">{error}</div> : null}

        {graphMode === "3d" ? <BrainGraph3D nodes={visibleNodes} edges={edges} activeId={focus}
          onSelect={id => { setSelectedId(id); setDetailsOpen(true); }}
          onHover={setHoverId} command={graphCommand} elasticity={elasticity} rotate={autoRotate} /> : <svg ref={svgRef} viewBox={"0 0 " + WIDTH + " " + HEIGHT} preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 h-full w-full touch-none cursor-grab select-none active:cursor-grabbing"
          aria-label="Grafo de memória com nós coloridos e conexões" role="img"
          onPointerDown={e => {
            if ((e.target as Element).closest("[data-brain-node]")) return;
            drag.current = { mode: "pan", originX: e.clientX, originY: e.clientY, start: view, moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onWheel={e => {
            const factor = e.deltaY < 0 ? 1.11 : 0.90;
            zoomTo(view.zoom * factor, e.clientX, e.clientY);
          }}>
          <defs>
            <filter id="brain-node-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="4" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id="brain-line-glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="1.35" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>
          <rect x="0" y="0" width={WIDTH} height={HEIGHT} fill="transparent"/>
          <g transform={"translate(" + view.x + " " + view.y + ") scale(" + view.zoom + ")"}>
            {edges.map((edge, i) => {
              const a = getPoint(edge.source), b = getPoint(edge.target);
              if (!a || !b) return null;
              const related = !!focus && (edge.source === focus || edge.target === focus);
              const muted = !!focus && !related;
              const kind = edge.kind;
              const stroke = kind === "similarity" ? "#31bfc3" : kind === "reference" ? "#ad7bfe" : "#28e6d3";
              const opacity = muted ? 0.035 : related ? .95 : kind === "similarity" ? .24 : .36;
              const width = related ? 2.6 : kind === "similarity" ? 0.9 : 1.45;
              return <line key={kind + ":" + i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={stroke} strokeWidth={width} opacity={opacity}
                filter={related ? "url(#brain-line-glow)" : undefined} pointerEvents="none"/>;
            })}
            {visibleNodes.map(node => {
              const point = getPoint(node.id); if (!point) return null;
              const kind = node.kind, active = selectedId === node.id, hovered = hoverId === node.id;
              const neighbors = base.degree.get(node.id) || 0;
              const radius = kind === "agent" ? cap(8 + neighbors * .95, 12, 25)
                : kind === "topic" ? cap(8 + neighbors * .9, 10, 22)
                : kind === "tag" ? cap(6 + neighbors, 6, 11)
                : cap(5 + neighbors * 1.1, 6, 15);
              const color = nodeColor(node), dim = !!focus && !adjacent.has(node.id);
              const showLabel = view.zoom >= .63 || active || hovered || kind === "agent";
              return <g key={node.id} data-brain-node={node.id} role="button" tabIndex={0} aria-label={"Memória: " + node.label}
                className="cursor-pointer outline-none" opacity={dim ? .2 : 1}
                onPointerDown={e => beginNode(e, node)} onMouseEnter={() => setHoverId(node.id)} onMouseLeave={() => setHoverId(null)}
                onClick={() => { setSelectedId(node.id); setDetailsOpen(true); }}
                onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedId(node.id); setDetailsOpen(true); } }}>
                {active || hovered ? <circle cx={point.x} cy={point.y} r={radius + 11} fill="none" stroke={color} strokeWidth={2} opacity={.75}/> : null}
                <circle cx={point.x} cy={point.y} r={radius + 6} fill={color} opacity={active || hovered ? .24 : .13}/>
                <circle cx={point.x} cy={point.y} r={radius} fill={color} stroke={active ? "#f7fafc" : color} strokeWidth={active ? 2.5 : 1}
                  filter={radius >= 10 || active ? "url(#brain-node-glow)" : undefined}/>
                {showLabel ? <text x={point.x} y={point.y + radius + 17}
                  textAnchor="middle" dominantBaseline="central" fill={active || hovered ? "#fff" : "#dfe9ee"}
                  stroke="#111821" strokeWidth={2.8} paintOrder="stroke" fontSize={kind === "agent" || kind === "topic" ? 14 : 11.5}
                  fontWeight={kind === "agent" ? 700 : 500} letterSpacing=".1">{short(node.label, kind === "agent" ? 23 : 34)}</text> : null}
                <title>{node.label + (node.file ? " · " + node.file : "")}</title>
              </g>;
            })}
          </g>
        </svg>}

        {filtersOpen ? <div className="absolute bottom-20 left-3 top-16 z-20 flex w-[min(290px,calc(100%-24px))] flex-col overflow-auto rounded-xl border border-white/15 bg-[#11151e]/95 p-4 text-xs shadow-2xl shadow-black/30 backdrop-blur sm:left-5 sm:top-20">
          <div className="mb-4 flex items-center justify-between"><span className="flex items-center gap-2 font-semibold text-slate-100"><Filter size={15}/> Filtros do grafo</span><button aria-label="Fechar filtros" onClick={() => setFiltersOpen(false)}><X size={16}/></button></div>
          <label className="mb-2 font-medium text-slate-400">Área de memória</label>
          <select value={scope} onChange={e => setScope(e.target.value)} aria-label="Filtrar por agente" className="mb-5 rounded-lg border border-white/15 bg-[#202734] p-2.5 text-slate-100">
            <option value="all">Todos os agentes</option>
            {agents.map(a => <option key={a.id} value={a.agentId}>{a.label}</option>)}
          </select>
          <div className="mb-3 flex items-center justify-between font-medium text-slate-400"><span>Tipos de conexão</span><button onClick={() => setEdgeKinds(edgeKinds.length === allKinds.length ? [] : allKinds)} className="text-emerald-300 hover:text-emerald-100">{edgeKinds.length === allKinds.length ? "Ocultar" : "Mostrar todas"}</button></div>
          <div className="space-y-1">
            {allKinds.map(kind => <label key={kind} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
              <input type="checkbox" aria-label={edgeTitles[kind]} className="accent-emerald-400" checked={edgeKinds.includes(kind)} onChange={() => toggleKind(kind)}/>
              <span className="text-slate-200">{edgeTitles[kind]}</span>
            </label>)}
          </div>
          <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-5 text-slate-400">Linhas turquesa representam conexões documentais. As relações de similaridade textual são estimativas calculadas a partir das palavras presentes nos arquivos — não são memórias confirmadas por IA.</p>
          <label className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-4 text-slate-300"><span>Atualizar a cada 30 segundos</span><input type="checkbox" className="accent-emerald-400" checked={autoUpdate} onChange={e => setAutoUpdate(e.target.checked)}/></label>
        </div> : null}

        <div className="absolute bottom-4 left-4 z-10 flex max-w-[calc(100%-110px)] flex-wrap items-center gap-2 text-[10px] text-slate-300 sm:bottom-5 sm:left-5">
          <span className="rounded-full border border-white/10 bg-[#11151e]/85 px-3 py-1.5 backdrop-blur">{stats}</span>
          <span className="hidden items-center gap-1 rounded-full border border-white/10 bg-[#11151e]/85 px-3 py-1.5 backdrop-blur md:flex"><Grip size={12}/> {graphMode === "3d" ? "Arraste os nós · gire com o mouse · role para aproximar" : "Arraste para explorar · role para ampliar"}</span>
        </div>
        <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-[#11151e]/95 p-1 shadow-xl backdrop-blur sm:bottom-5 sm:right-5">
          <button aria-label="Diminuir zoom" title="Afastar câmera" className="rounded-lg p-2 text-slate-200 hover:bg-white/10" onClick={() => graphMode === "3d" ? send3DCommand("farther") : zoomTo(view.zoom / 1.18)}><Minus size={17}/></button>
          <span className="min-w-10 text-center text-[11px] tabular-nums text-slate-200">{graphMode === "3d" ? "3D" : Math.round(view.zoom * 100) + "%"}</span>
          <button aria-label="Aumentar zoom" title="Aproximar câmera" className="rounded-lg p-2 text-slate-200 hover:bg-white/10" onClick={() => graphMode === "3d" ? send3DCommand("closer") : zoomTo(view.zoom * 1.18)}><Plus size={17}/></button>
          <button aria-label="Centralizar grafo" title="Centralizar grafo" className="rounded-lg p-2 text-slate-200 hover:bg-white/10" onClick={() => graphMode === "3d" ? send3DCommand("center") : setView({ zoom: 1, x: 0, y: 0 })}><Focus size={17}/></button>
          <button aria-label="Restaurar posições" title="Reorganizar nós" className="rounded-lg p-2 text-slate-200 hover:bg-white/10" onClick={() => { if (graphMode === "3d") send3DCommand("reset"); else { setMovedNodes({}); setView({ zoom: 1, x: 0, y: 0 }); } }}><RotateCcw size={15}/></button>
        </div>

        {selected && detailsOpen ? <aside className="absolute bottom-[65px] right-3 top-[72px] z-20 flex w-[min(344px,calc(100%-24px))] flex-col overflow-hidden rounded-xl border border-white/15 bg-[#121822]/95 text-slate-100 shadow-2xl shadow-black/50 backdrop-blur sm:right-5">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300"><Link2 size={14}/> Detalhes da memória</span>
            <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Fechar detalhes" className="rounded-lg p-1 text-slate-400 hover:bg-white/10"><X size={17}/></button>
          </div>
          <div className="flex-1 overflow-auto p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide" style={{ color: nodeColor(selected) }}>{selected.kind === "agent" ? "Agente" : selected.kind === "document" ? "Documento original" : selected.kind === "tag" ? "Tag" : "Tipo de documento"}</div>
            <h2 className="mb-3 break-words text-lg font-semibold leading-tight">{selected.label}</h2>
            {selected.file ? <p className="mb-4 break-all rounded-lg border border-white/10 bg-white/5 p-2.5 font-mono text-[11px] text-slate-400">{selected.agentId + " / " + selected.file}</p> : null}
            {selected.updatedAt ? <p className="mb-3 text-[11px] text-slate-400">Atualizado: {new Date(selected.updatedAt).toLocaleString("pt-BR")}</p> : null}
            {selected.preview ? <pre className="max-h-[38vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-[#0c1119] p-3 font-sans text-xs leading-5 text-slate-300">{selected.preview}</pre> : <p className="rounded-lg bg-white/5 p-3 text-xs leading-5 text-slate-400">Este nó representa um agrupamento documentado. Selecione uma memória conectada para consultar seu conteúdo original.</p>}
            <div className="mb-2 mt-6 text-xs font-semibold text-slate-200">Conexões visíveis ({relations.length})</div>
            <div className="space-y-1">{relations.slice(0, 35).map((relation, i) => <button type="button" key={relation.node.id + i} onClick={() => setSelectedId(relation.node.id)} className="block w-full rounded-lg border border-transparent p-2 text-left hover:border-white/10 hover:bg-white/5">
              <span className="block truncate text-xs text-slate-100">{relation.node.label}</span>
              <span className="text-[10px] text-slate-500">{edgeTitles[relation.kind]}{relation.kind === "similarity" && relation.score !== undefined ? " · proximidade textual " + Math.round(relation.score * 100) + "%" : ""}</span>
              {relation.kind === "similarity" && relation.terms?.length ? <span className="mt-1 block truncate text-[10px] text-emerald-300/75" title={relation.terms.join(", ")}>Palavras em comum: {relation.terms.join(", ")}</span> : null}
            </button>)}</div>
          </div>
        </aside> : null}
        {!loading && graph && !graph.documents ? <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/15 bg-[#121822] p-6 text-sm text-slate-300">Nenhum arquivo Markdown encontrado. O Cérebro não cria memórias fictícias.</div> : null}
      </section>
    </div>
  );
}
