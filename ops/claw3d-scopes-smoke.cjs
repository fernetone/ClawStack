const ws = new WebSocket('ws://127.0.0.1:3000/api/gateway/ws');
const results = {};
let connected = false;
let pending = new Set(['agents','config','cron']);
const timeout = setTimeout(() => {
  console.error(JSON.stringify({ok:false,reason:'timeout',results}));
  process.exit(2);
}, 20000);

function finish() {
  if (pending.size) return;
  clearTimeout(timeout);
  console.log(JSON.stringify({ok:Object.values(results).every(x=>x.ok),results},null,2));
  ws.close();
  process.exit(Object.values(results).every(x=>x.ok)?0:1);
}

ws.addEventListener('message', (event) => {
  let msg; try { msg = JSON.parse(String(event.data)); } catch { return; }
  if (msg.type === 'event' && msg.event === 'connect.challenge' && !connected) {
    ws.send(JSON.stringify({
      type:'req', id:'connect', method:'connect',
      params:{
        minProtocol:3,maxProtocol:4,
        client:{id:'openclaw-control-ui',version:'0.1.4',platform:'web',mode:'webchat'},
        role:'operator',
        scopes:['operator.read','operator.admin','operator.approvals','operator.pairing'],
        caps:[], userAgent:'claw3d-scope-smoke', locale:'pt-BR',
        device:{
          id:'browser-placeholder',
          publicKey:'placeholder',
          signature:'placeholder',
          signedAt:Date.now(),
          nonce:msg.payload?.nonce
        }
      }
    }));
    connected = true;
    return;
  }
  if (msg.type !== 'res') return;
  if (msg.id === 'connect') {
    if (!msg.ok) {
      clearTimeout(timeout);
      console.log(JSON.stringify({ok:false,stage:'connect',error:msg.error||null}));
      process.exit(1);
    }
    ws.send(JSON.stringify({type:'req',id:'agents',method:'agents.list',params:{}}));
    ws.send(JSON.stringify({type:'req',id:'config',method:'config.get',params:{}}));
    ws.send(JSON.stringify({type:'req',id:'cron',method:'cron.list',params:{}}));
    return;
  }
  if (pending.has(msg.id)) {
    results[msg.id] = {
      ok: Boolean(msg.ok),
      error: msg.error || null,
      count: Array.isArray(msg.payload?.agents) ? msg.payload.agents.length :
             Array.isArray(msg.payload?.jobs) ? msg.payload.jobs.length : undefined
    };
    pending.delete(msg.id);
    finish();
  }
});
ws.addEventListener('error',()=>{});
