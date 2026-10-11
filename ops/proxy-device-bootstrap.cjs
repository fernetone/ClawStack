const fs = require('node:fs');
const crypto = require('node:crypto');
const WebSocket = require('/root/clawstack/Claw3D-main/node_modules/ws');

const cfg = JSON.parse(fs.readFileSync('/root/.openclaw/openclaw.json','utf8'));
const token = cfg?.gateway?.auth?.token;
if (!token) throw new Error('gateway token missing');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const spki = publicKey.export({ type:'spki', format:'der' });
const rawPublic = spki.subarray(spki.length - 32);
const publicKeyB64 = rawPublic.toString('base64url');
const deviceId = crypto.createHash('sha256').update(rawPublic).digest('hex');
const scopes = ['operator.read','operator.admin','operator.approvals','operator.pairing'];
const clientId = 'openclaw-control-ui';
const clientMode = 'webchat';
const role = 'operator';

function sendConnect(ws, nonce) {
  const signedAt = Date.now();
  const payload = ['v2',deviceId,clientId,clientMode,role,scopes.join(','),String(signedAt),token,nonce || ''].join('|');
  const signature = crypto.sign(null, Buffer.from(payload,'utf8'), privateKey).toString('base64url');
  ws.send(JSON.stringify({
    type:'req',
    id:'proxy-device-bootstrap',
    method:'connect',
    params:{
      minProtocol:3,maxProtocol:4,
      client:{id:clientId,version:'0.1.4',platform:'linux',mode:clientMode},
      role,scopes,caps:[],
      auth:{token},
      device:{id:deviceId,publicKey:publicKeyB64,signature,signedAt,nonce},
      userAgent:'claw3d-proxy-device-bootstrap',
      locale:'pt-BR'
    }
  }));
}

const ws = new WebSocket('ws://127.0.0.1:18789',{origin:'http://localhost:18789'});
let sent=false;
const timer=setTimeout(()=>{console.error('TIMEOUT');process.exit(2)},15000);
ws.on('message',(raw)=>{
  let m; try{m=JSON.parse(String(raw))}catch{return}
  if(m.type==='event' && m.event==='connect.challenge' && !sent){
    sent=true;
    sendConnect(ws,m.payload?.nonce);
    return;
  }
  if(m.type==='res' && m.id==='proxy-device-bootstrap'){
    clearTimeout(timer);
    console.log(JSON.stringify({deviceId,ok:m.ok,error:m.error||null,auth:m.payload?.auth||null,protocol:m.payload?.protocol||null},null,2));
    ws.close();
    process.exit(m.ok?0:1);
  }
});
ws.on('open',()=>{});
ws.on('error',(e)=>{console.error('WS_ERROR',e.message);process.exit(3)});
ws.on('close',(c,r)=>{if(c!==1000) console.error('CLOSE',c,String(r))});
