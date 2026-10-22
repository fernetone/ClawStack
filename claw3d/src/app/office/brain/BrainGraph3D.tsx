"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import type { BrainNode, BrainEdge } from "@/lib/brain/graph.server";

type Command = { id: number; action: "closer" | "farther" | "center" | "reset" };
type Props = {
  nodes: BrainNode[];
  edges: BrainEdge[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  command: Command;
  elasticity: number;
  rotate: boolean;
};
type Particle = {
  id: string;
  node: BrainNode;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  force: THREE.Vector3;
  size: number;
  connections: number;
};
type Connection = { a: Particle; b: Particle; kind: BrainEdge["kind"] };
type Engine = { points: Particle[]; byId: Map<string, Particle>; links: Connection[]; dragId: string | null };
const palette = ["#33f569", "#f5e52c", "#ff646c", "#dc64e9", "#24dcd5", "#ff91c3", "#8cfc45"];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b));
function hash(id: string) {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  return n >>> 0;
}
function colorOf(node: BrainNode) {
  if (node.kind === "tag") return "#ff7379";
  return palette[(hash(node.id) >>> 4) % palette.length];
}
function buildEngine(nodes: BrainNode[], edges: BrainEdge[]): Engine {
  const agents = nodes.filter(n => n.kind === "agent");
  const degrees = new Map(nodes.map(n => [n.id, 0]));
  for (const e of edges) {
    degrees.set(e.source, (degrees.get(e.source) || 0) + 1);
    degrees.set(e.target, (degrees.get(e.target) || 0) + 1);
  }
  const points = nodes.map(node => {
    const code = hash(node.id), agentIndex = agents.findIndex(agent => agent.agentId === node.agentId);
    const sector = Math.PI * 2 * Math.max(0, agentIndex) / Math.max(1, agents.length);
    const orbit = 3.2;
    const angle = (code % 360) * Math.PI / 180;
    const latitude = (((code >>> 13) % 180) - 90) * Math.PI / 180;
    const radius = node.kind === "agent" ? orbit : node.kind === "topic" ? 2 : 2.2 + ((code >>> 9) % 270) / 100;
    const offset = node.kind === "agent" ? 0 : 1;
    const pos = new THREE.Vector3(
      Math.cos(sector) * orbit + Math.cos(angle) * Math.cos(latitude) * radius * offset,
      Math.sin(sector) * orbit * .63 + Math.sin(angle) * Math.cos(latitude) * radius * offset,
      Math.sin(latitude) * radius * offset + Math.sin(sector * 1.5) * 1.5
    );
    if (node.kind === "topic") pos.multiplyScalar(.6);
    const degree = degrees.get(node.id) || 0;
    const size = node.kind === "agent" ? clamp(.16 + degree * .012, .18, .40)
      : node.kind === "topic" ? clamp(.16 + degree * .013, .17, .34)
      : node.kind === "tag" ? .12 : clamp(.095 + degree * .013, .105, .29);
    return { id: node.id, node, pos, vel: new THREE.Vector3(), force: new THREE.Vector3(), size, connections: degree };
  });
  const byId = new Map(points.map(p => [p.id, p]));
  const links: Connection[] = [];
  for (const e of edges) {
    const a = byId.get(e.source), b = byId.get(e.target);
    if (a && b && a !== b) links.push({ a, b, kind: e.kind });
  }
  return { points, byId, links, dragId: null };
}

// Imperative Three.js frame updates are kept outside React's render/hook data flow.
function stepSimulation(
  engine: Engine, geometry: THREE.BufferGeometry, groups: Map<string, THREE.Group>,
  activeId: string | null, elasticity: number, reduceMotion: boolean, delta: number, elapsedTime: number,
) {
  const dt = clamp(delta * 60, .35, 1.75);
  for (const p of engine.points) p.force.set(0, 0, 0);
  // Elastic, damped 3D forces. Every point reacts when a connected point is pulled.
  for (let i = 0; i < engine.points.length; i++) {
    const a = engine.points[i];
    for (let j = i + 1; j < engine.points.length; j++) {
      const b = engine.points[j];
      const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z;
      const d2 = dx * dx + dy * dy + dz * dz + .12;
      const f = Math.min(.045, .025 / d2) * elasticity;
      a.force.set(a.force.x - dx * f, a.force.y - dy * f, a.force.z - dz * f);
      b.force.set(b.force.x + dx * f, b.force.y + dy * f, b.force.z + dz * f);
    }
  }
  for (const e of engine.links) {
    const a = e.a, b = e.b;
    const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y, dz = b.pos.z - a.pos.z;
    const distance = Math.max(.001, Math.hypot(dx, dy, dz));
    const rest = e.kind === "owns" ? 2.0 : e.kind === "similarity" ? 1.75 : 2.35;
    const f = clamp((distance - rest) * .0018 * elasticity, -.045, .045);
    const ux = dx / distance * f, uy = dy / distance * f, uz = dz / distance * f;
    a.force.set(a.force.x + ux, a.force.y + uy, a.force.z + uz);
    b.force.set(b.force.x - ux, b.force.y - uy, b.force.z - uz);
  }
  for (const p of engine.points) {
    if (p.id !== engine.dragId) {
      p.force.addScaledVector(p.pos, -.00048);
      // Idle movement is subtle, not random or an uncontrolled perpetual spin.
      if (!reduceMotion) {
        const seed = hash(p.id);
        p.force.x += Math.sin(elapsedTime * .43 + seed % 31) * .000055;
        p.force.y += Math.cos(elapsedTime * .37 + seed % 43) * .000055;
      }
      p.vel.addScaledVector(p.force, dt);
      p.vel.multiplyScalar(Math.pow(.9, dt));
      p.pos.addScaledVector(p.vel, dt);
    }
    groups.get(p.id)?.position.copy(p.pos);
  }
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
  const colors = geometry.getAttribute("color") as THREE.BufferAttribute;
  const lineColor = new THREE.Color(), focus = activeId;
  for (let i = 0; i < engine.links.length; i++) {
    const e = engine.links[i], related = !!focus && (e.a.id === focus || e.b.id === focus);
    const strength = focus ? related ? 1.8 : .11 : e.kind === "similarity" ? .39 : .83;
    if (e.kind === "similarity") lineColor.set("#31bfc3");
    else if (e.kind === "reference") lineColor.set("#ab84ff");
    else lineColor.set("#29e6d6");
    lineColor.multiplyScalar(strength);
    pos.setXYZ(i * 2, e.a.pos.x, e.a.pos.y, e.a.pos.z);
    pos.setXYZ(i * 2 + 1, e.b.pos.x, e.b.pos.y, e.b.pos.z);
    colors.setXYZ(i * 2, lineColor.r, lineColor.g, lineColor.b);
    colors.setXYZ(i * 2 + 1, lineColor.r, lineColor.g, lineColor.b);
  }
  pos.needsUpdate = true; colors.needsUpdate = true;
  geometry.computeBoundingSphere();
}

function GraphSpace({ nodes, edges, activeId, onSelect, onHover, command, elasticity, rotate }: Props) {
  const engine = useMemo(() => buildEngine(nodes, edges), [nodes, edges]);
  // Physics is mutable Three.js state; frame and pointer callbacks access its ref.
  const engineRef = useRef<Engine | null>(null);
  const groups = useRef(new Map<string, THREE.Group>());
  const controls = useRef<OrbitControlsImpl | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const lastCommand = useRef(command.id);
  const drag = useRef<{ id: string; plane: THREE.Plane; offset: THREE.Vector3 } | null>(null);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);
  useLayoutEffect(() => {
    // Keep the simulation separate from the immutable seed used by JSX/memos.
    const simulation = buildEngine(nodes, edges);
    engineRef.current = simulation;
    drag.current = null;
    if (controls.current) controls.current.enabled = true;
    // Group refs remove themselves on detach; clearing them here would also
    // discard retained nodes when a filter replaces the simulation.
    return () => { simulation.dragId = null; };
  }, [nodes, edges]);

  const geometry = useMemo(() => {
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(new Float32Array(engine.links.length * 6), 3));
    buffer.setAttribute("color", new THREE.BufferAttribute(new Float32Array(engine.links.length * 6), 3));
    return buffer;
  }, [engine]);
  useEffect(() => () => { geometry.dispose(); }, [geometry]);

  const lineMaterial = useMemo(() => new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: .63, depthWrite: false, blending: THREE.AdditiveBlending
  }), []);
  useEffect(() => () => { lineMaterial.dispose(); }, [lineMaterial]);
  const lines = useMemo(() => new THREE.LineSegments(geometry, lineMaterial), [geometry, lineMaterial]);

  useFrame(({ camera, clock }, delta) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (controls.current) controls.current.autoRotate = rotate && !reduceMotion.current && !drag.current;
    const c = camera as THREE.PerspectiveCamera;
    cameraRef.current = c;
    if (lastCommand.current !== command.id) {
      lastCommand.current = command.id;
      const pivot = controls.current?.target || new THREE.Vector3();
      if (command.action === "reset") {
        const reset = buildEngine(nodes, edges);
        for (const p of reset.points) {
          const target = engine.byId.get(p.id);
          if (target) { target.pos.copy(p.pos); target.vel.set(0, 0, 0); }
        }
      }
      if (command.action === "center" || command.action === "reset") {
        c.position.set(0, 0, 18.5);
        controls.current?.target.set(0, 0, 0);
      } else if (command.action === "closer" || command.action === "farther") {
        const mult = command.action === "closer" ? .82 : 1.22;
        c.position.sub(pivot).multiplyScalar(mult).add(pivot);
      }
      c.updateProjectionMatrix();
      controls.current?.update();
    }
    stepSimulation(engine, geometry, groups.current, activeId, elasticity, reduceMotion.current, delta, clock.elapsedTime);
  });

  function startDrag(e: ThreeEvent<PointerEvent>, node: BrainNode) {
    const engine = engineRef.current;
    if (!engine) return;
    const particle = engine.byId.get(node.id);
    if (!particle || !cameraRef.current) return;
    e.stopPropagation();
    const normal = cameraRef.current.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, particle.pos);
    const point = e.ray.intersectPlane(plane, new THREE.Vector3());
    drag.current = { id: node.id, plane, offset: point ? point.sub(particle.pos) : new THREE.Vector3() };
    engine.dragId = node.id;
    particle.vel.set(0, 0, 0);
    if (controls.current) controls.current.enabled = false;
    (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    onSelect(node.id);
  }
  function moveDrag(e: ThreeEvent<PointerEvent>) {
    const engine = engineRef.current;
    if (!engine) return;
    if (!drag.current) return;
    e.stopPropagation();
    const particle = engine.byId.get(drag.current.id);
    const point = e.ray.intersectPlane(drag.current.plane, new THREE.Vector3());
    if (particle && point) {
      particle.pos.copy(point.sub(drag.current.offset));
      particle.vel.set(0, 0, 0);
    }
  }
  function stopDrag(e: ThreeEvent<PointerEvent>) {
    const engine = engineRef.current;
    if (!engine) return;
    if (!drag.current) return;
    e.stopPropagation();
    engine.dragId = null;
    drag.current = null;
    if (controls.current) controls.current.enabled = true;
    const pointerTarget = e.target as Element | null;
    if (pointerTarget?.hasPointerCapture?.(e.pointerId)) pointerTarget.releasePointerCapture(e.pointerId);
  }

  return <>
    <ambientLight intensity={1.25}/>
    <pointLight position={[3, 6, 8]} intensity={65} color="#75fff0"/>
    <pointLight position={[-7, -2, 5]} intensity={40} color="#9862ed"/>
    <fog attach="fog" args={["#142124", 24, 45]}/>
    <primitive object={lines} raycast={() => {}} />
    {engine.points.map(p => {
      const node = p.node, selected = activeId === node.id;
      const size = p.size, color = colorOf(node);
      return <group key={p.id} ref={g => { if (g) groups.current.set(p.id, g); else groups.current.delete(p.id); }}
        position={p.pos} >
        <mesh onPointerDown={e => startDrag(e, node)}
          onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}
          onPointerOver={e => { e.stopPropagation(); onHover(p.id); document.body.style.cursor = "grab"; }}
          onPointerOut={e => { e.stopPropagation(); onHover(null); document.body.style.cursor = ""; }}
          onClick={e => { e.stopPropagation(); onSelect(p.id); }}
          userData={{ brainNodeId: p.id }}>
          <sphereGeometry args={[size, 14, 12]}/>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected ? 1.6 : .8} roughness={.27} metalness={.1}/>
        </mesh>
        <mesh scale={selected ? 1.72 : 1.42} raycast={() => {}}>
          <sphereGeometry args={[size, 10, 8]}/>
          <meshBasicMaterial color={color} transparent opacity={selected ? .13 : .065} depthWrite={false}/>
        </mesh>
        <Html position={[0, -size - .2, 0]} center distanceFactor={8} style={{ pointerEvents: "none", userSelect:"none" }}>
          <div data-brain-label={p.id} style={{ color:"#edf7fa", background:"rgba(9,15,20,.55)", borderRadius:4, padding:"1px 3px",
            fontSize:node.kind==="agent"?"13px":"11px", fontWeight:node.kind==="agent"?700:500,
            textShadow:"0 0 5px #04070a, 0 0 10px #04070a", whiteSpace:"nowrap", maxWidth:200, overflow:"hidden", textOverflow:"ellipsis" }}>
            {node.label}
          </div>
        </Html>
      </group>;
    })}
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.085} rotateSpeed={.48}
      autoRotateSpeed={.26}
      enablePan enableZoom minDistance={5.5} maxDistance={36} maxPolarAngle={Math.PI} minPolarAngle={0}/>
  </>;
}

export default function BrainGraph3D(props: Props) {
  return <div className="absolute inset-0" data-brain-3d="active">
    <Canvas camera={{ position:[0, 0, 18.5], fov:57, near:.05, far:110 }}
      gl={{ antialias:true, alpha:true, powerPreference:"high-performance" }}
      dpr={[1, 1.75]} style={{ background:"transparent" }}>
      <GraphSpace {...props}/>
    </Canvas>
  </div>;
}
