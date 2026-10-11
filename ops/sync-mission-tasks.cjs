async function main(){
  const mission = await fetch('http://localhost:3020/api/mission').then(r=>r.json());
  const mapStatus={doing:'in_progress',todo:'todo',review:'review',done:'done',blocked:'blocked'};
  const out=[];
  for(const t of mission.tasks||[]){
    const task={
      id:String(t.id),
      title:String(t.title||t.id),
      description:[t.project?('Projeto: '+t.project):'',t.nextStep?('Próximo: '+t.nextStep):'',t.lastEvidence?('Evidência: '+t.lastEvidence):''].filter(Boolean).join('\n'),
      status:mapStatus[t.status]||'todo',
      source:'claw3d_manual',
      sourceEventId:null,
      assignedAgentId:t.agentId||t.ownerAgent||null,
      createdAt:t.createdAt||new Date().toISOString(),
      updatedAt:t.updatedAt||new Date().toISOString(),
      playbookJobId:null,
      runId:null,
      channel:null,
      externalThreadId:null,
      lastActivityAt:t.updatedAt||null,
      notes:t.priority?['priority:'+t.priority]:[],
      isArchived:false,
      isInferred:false
    };
    const r=await fetch('http://localhost:3000/api/task-store',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({task})});
    const body=await r.text();
    out.push({id:task.id,status:r.status,ok:r.ok,body:body.slice(0,180)});
  }
  console.log(JSON.stringify(out,null,2));
}
main().catch(e=>{console.error(e);process.exit(1)});