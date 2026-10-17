import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";

export type BrainNode = { id: string; label: string; kind: "agent" | "document" | "tag" | "topic"; agentId?: string; file?: string; preview?: string; updatedAt?: string };
export type BrainEdge = { source: string; target: string; kind: "owns" | "reference" | "tag" | "topic" };
export type BrainGraph = { nodes: BrainNode[]; edges: BrainEdge[]; documents: number; agents: number; generatedAt: string; source: string };

const MAX_DOCS = 180, MAX_BYTES = 80_000;
const clean = (s: string) => s.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\.md$/i, "").toLowerCase();
export function extractTags(md: string) {
  return [...new Set([...md.matchAll(/(?:^|[^\p{L}\p{N}])#([\p{L}\p{N}_-]{2,35})/gmu)].map(x => x[1].toLocaleLowerCase("pt-BR")))].slice(0, 10);
}
export function extractReferences(md: string) {
  const refs = new Set<string>();
  for (const m of md.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g)) refs.add(clean(m[1].trim()));
  for (const m of md.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    const ref = m[1].trim();
    if (!/^(?:https?:|data:|mailto:|\/)/i.test(ref) && /\.md$/i.test(ref)) refs.add(clean(ref));
  }
  return [...refs];
}
async function markdownFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  async function visit(current: string, depth: number) {
    if (depth > 3 || files.length >= MAX_DOCS) return;
    let entries;
    try { entries = await fs.readdir(current, { withFileTypes: true }); } catch { return; }
    entries.sort((a,b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      if (files.length >= MAX_DOCS || ent.name.startsWith(".")) continue;
      const item = path.join(current, ent.name);
      if (ent.isDirectory()) await visit(item, depth + 1);
      else if (ent.isFile() && /\.md$/i.test(ent.name)) files.push(item);
    }
  }
  await visit(dir, 0);
  return files;
}

export async function loadBrainGraph(): Promise<BrainGraph> {
  const base = path.resolve(process.env.OPENCLAW_STATE_DIR || path.join(process.env.HOME || "/root", ".openclaw"));
  const workspaces = [{ id: "main", dir: path.join(base, "workspace"), title: "Agente principal" }];
  try {
    const entries = await fs.readdir(path.join(base, "workspaces"), { withFileTypes: true });
    for (const e of entries) if (e.isDirectory() && /^[a-z0-9_-]{1,48}$/i.test(e.name))
      workspaces.push({ id: e.name, dir: path.join(base, "workspaces", e.name), title: e.name[0].toUpperCase() + e.name.slice(1) });
  } catch { /* Additional workspaces are optional. */ }
  const nodes: BrainNode[] = [], edges: BrainEdge[] = [];
  const docs: { node: BrainNode; relative: string; references: string[]; tags: string[] }[] = [];
  const edgeSet = new Set<string>();
  const addEdge = (source: string, target: string, kind: BrainEdge["kind"]) => {
    const key = kind + ":" + source + ">" + target;
    if (source !== target && !edgeSet.has(key)) { edgeSet.add(key); edges.push({ source, target, kind }); }
  };
  for (const ws of workspaces) {
    if (docs.length >= MAX_DOCS) break;
    const files = await markdownFiles(ws.dir);
    if (!files.length) continue;
    const agentId = "agent:" + ws.id;
    nodes.push({ id: agentId, kind: "agent", agentId: ws.id, label: ws.title });
    for (const f of files) {
      if (docs.length >= MAX_DOCS) break;
      try {
        const stat = await fs.lstat(f);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_BYTES) continue;
        const markdown = await fs.readFile(f, "utf8");
        const relative = path.relative(ws.dir, f).replace(/\\/g, "/");
        if (relative.startsWith("..")) continue;
        const id = "doc:" + ws.id + ":" + relative;
        const heading = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || path.basename(f, ".md");
        const node: BrainNode = { id, kind: "document", agentId: ws.id, label: heading.slice(0, 90), file: relative, preview: markdown.slice(0, 3000), updatedAt: stat.mtime.toISOString() };
        nodes.push(node);
        docs.push({ node, relative, references: extractReferences(markdown), tags: extractTags(markdown) });
        addEdge(agentId, id, "owns");
      } catch { /* A file can change while a workspace is being read. */ }
    }
  }
  const grouped = new Map<string, typeof docs>();
  for (const doc of docs) grouped.set(doc.node.agentId!, [...(grouped.get(doc.node.agentId!) || []), doc]);
  for (const doc of docs) {
    const siblings = grouped.get(doc.node.agentId!) || [];
    for (const ref of doc.references) {
      const target = siblings.find(s => clean(s.relative) === ref || path.posix.basename(clean(s.relative)) === path.posix.basename(ref));
      if (target) addEdge(doc.node.id, target.node.id, "reference");
    }
  }
  const tags = new Map<string, string[]>();
  for (const doc of docs) for (const tag of doc.tags) tags.set(tag, [...(tags.get(tag) || []), doc.node.id]);
  for (const [name, ids] of [...tags.entries()].sort((a,b) => b[1].length - a[1].length).slice(0, 28)) {
    const id = "tag:" + name;
    nodes.push({ id, kind: "tag", label: "#" + name });
    for (const source of ids) addEdge(source, id, "tag");
  }
  // A grounded cross-agent relation: several agents own documents with the same basename.
  // These are file-type relationships, NOT inferred memories or semantic similarities.
  const documentTypes = new Map<string, string[]>();
  for (const doc of docs) {
    const basename = path.posix.basename(doc.relative).toLowerCase();
    documentTypes.set(basename, [...(documentTypes.get(basename) || []), doc.node.id]);
  }
  for (const [name, ids] of [...documentTypes.entries()].filter(([, ids]) => ids.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 16)) {
    const id = "topic:" + name;
    nodes.push({ id, kind: "topic", label: name });
    for (const source of ids) addEdge(source, id, "topic");
  }
  return { nodes, edges, documents: docs.length, agents: grouped.size, generatedAt: new Date().toISOString(), source: "Workspaces OpenClaw · somente leitura" };
}