const ws = new WebSocket('ws://127.0.0.1:3000/api/gateway/ws');
let seq=0, connected=false, connectSent=false;
const waiters=new Map();
const timer=setTimeout(()=>{console.error('TIMEOUT');process.exit(2)},25000);

function sendConnect(nonce){
  if(connectSent || !nonce) return;
  connectSent=true;
  ws.send(JSON.stringify({
    type:'req',id:'task-contract-connect',method:'connect',
    params:{
      minProtocol:3,maxProtocol:4,
      client:{id:'openclaw-control-ui',version:'dev',buildId:'dev',platform:'Win32',mode:'webchat'},
      role:'operator',
      scopes:['operator.read','operator.admin','operator.approvals','operator.pairing'],
      caps:[],userAgent:'claw3d-task-contract-smoke',locale:'pt-BR',
      device:{id:'browser-placeholder',publicKey:'placeholder',signature:'placeholder',signedAt:Date.now(),nonce}
    }
  }));
}
function call(method,params){
  return new Promise(resolve=>{
    const id='task-contract-'+(++seq);
    waiters.set(id,resolve);
    ws.send(JSON.stringify({type:'req',id,method,params}));
  });
}
function summarize(res){
  return {
    ok:!!res.ok,
    code:res.error?.code||null,
    message:res.error?.message||null,
    details:res.error?.details||null,
    payloadShape:res.ok && res.payload ? (Array.isArray(res.payload)?'array':Object.keys(res.payload).slice(0,12)) : null
  };
}
async function run(){
  const out={};
  out.dotEmpty=summarize(await call('tasks.list',{}));
  out.dotArchived=summarize(await call('tasks.list',{includeArchived:true}));
  out.slashEmpty=summarize(await call('tasks/list',{}));
  clearTimeout(timer);
  console.log(JSON.stringify(out));
  ws.close();
  process.exit(0);
}
ws.addEventListener('message',e=>{
  let m; try{m=JSON.parse(String(e.data))}catch{return}
  if(m.type==='event'&&m.event==='connect.challenge'){sendConnect(m.payload?.nonce);return}
  if(m.type==='res'&&m.id==='task-contract-connect'){
    if(!m.ok){console.log(JSON.stringify({connect:summarize(m)}));process.exit(1)}
    if(!connected){connected=true;void run()}
    return;
  }
  if(m.type==='res'&&waiters.has(m.id)){const f=waiters.get(m.id);waiters.delete(m.id);f(m)}
});
