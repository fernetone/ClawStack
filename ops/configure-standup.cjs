async function main(){
  const gatewayUrl='ws://localhost:18789';
  const current=await fetch('http://localhost:3000/api/office/standup/config?gatewayUrl='+encodeURIComponent(gatewayUrl)).then(r=>r.json());
  const config=current.config||{};
  config.schedule={...(config.schedule||{}),enabled:false,cronExpr:'0 9 * * 1-5',timezone:'America/Sao_Paulo',speakerSeconds:8,autoOpenBoard:true};
  const r=await fetch('http://localhost:3000/api/office/standup/config',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({gatewayUrl,config})});
  console.log(JSON.stringify({status:r.status,body:await r.json()},null,2));
}
main().catch(e=>{console.error(e);process.exit(1)});