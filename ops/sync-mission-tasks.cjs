function resolveAssignedAgentId(task, agents = []) {
  // The first supplied field is authoritative, including an explicit unassignment.
  const field = ['agentId', 'ownerAgent', 'agent'].find(key => task[key] !== undefined);
  const value = field && typeof task[field] === 'string' ? task[field].trim() : '';
  if (!value) return null;
  const roster = Array.isArray(agents)
    ? agents.filter(agent => agent && typeof agent.id === 'string' && agent.id.trim())
    : [];
  const exactId = roster.find(agent => agent.id === value);
  if (exactId) return exactId.id;
  const normalizeName = name => typeof name === 'string' ? name.trim().normalize('NFC').toLowerCase() : '';
  const matches = new Set(roster
    .filter(agent => normalizeName(agent.name) === normalizeName(value))
    .map(agent => agent.id));
  return matches.size === 1 ? [...matches][0] : null;
}

function toSharedTask(t, agents = [], now = new Date().toISOString()) {
  const mapStatus={doing:'in_progress',todo:'todo',review:'review',done:'done',blocked:'blocked'};
  return {
      id:String(t.id),
      title:String(t.title||t.id),
      description:[t.project?('Projeto: '+t.project):'',t.nextStep?('Próximo: '+t.nextStep):'',t.lastEvidence?('Evidência: '+t.lastEvidence):''].filter(Boolean).join('\n'),
      status:mapStatus[t.status]||'todo',
      source:'claw3d_manual',
      sourceEventId:null,
      assignedAgentId:resolveAssignedAgentId(t, agents),
      createdAt:t.createdAt||now,
      updatedAt:t.updatedAt||now,
      playbookJobId:null,
      runId:null,
      channel:null,
      externalThreadId:null,
      lastActivityAt:t.updatedAt||null,
      notes:t.priority?['priority:'+t.priority]:[],
      isArchived:false,
      isInferred:false
  };
}

async function main(){
  const source = await fetch('http://localhost:3020/api/mission');
  if (!source.ok) throw new Error(`Mission Control GET failed: HTTP ${source.status}`);
  const mission = await source.json();
  const out=[];
  for(const t of mission.tasks||[]){
    const task=toSharedTask(t, mission.agents);
    const r=await fetch('http://localhost:3000/api/task-store',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({task})});
    const body=await r.text();
    out.push({id:task.id,status:r.status,ok:r.ok,body:body.slice(0,180)});
  }
  console.log(JSON.stringify(out,null,2));
  const failures = out.filter(result => !result.ok).length;
  if (failures) throw new Error(`${failures} task PUT(s) failed; see outcome report`);
}
module.exports = { toSharedTask };

if (require.main === module) {
  main().catch(e=>{console.error(e);process.exit(1)});
}
