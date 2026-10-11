const ws = new WebSocket('ws://127.0.0.1:3000/api/gateway/ws');
let sent = false;
const timeout = setTimeout(() => {
  console.error('TIMEOUT');
  try { ws.close(); } catch {}
  process.exit(2);
}, 20000);

function sendConnect(nonce) {
  if (sent) return;
  sent = true;
  ws.send(JSON.stringify({
    type: 'req',
    id: 'real-device-proxy-smoke',
    method: 'connect',
    params: {
      minProtocol: 3,
      maxProtocol: 4,
      client: {
        id: 'openclaw-control-ui',
        version: '0.1.4',
        platform: 'web',
        mode: 'webchat'
      },
      role: 'operator',
      scopes: ['operator.read','operator.admin','operator.approvals','operator.pairing'],
      caps: [],
      userAgent: 'claw3d-real-proxy-smoke',
      locale: 'pt-BR',
      device: {
        id: 'synthetic-browser-device',
        publicKey: 'synthetic-public-key',
        signature: 'synthetic-signature-without-host-token',
        signedAt: Date.now(),
        nonce: nonce || undefined
      }
    }
  }));
}

ws.addEventListener('open', () => {
  setTimeout(() => sendConnect(undefined), 1500);
});

ws.addEventListener('message', (event) => {
  let msg;
  try { msg = JSON.parse(String(event.data)); } catch { return; }
  if (msg.type === 'event' && msg.event === 'connect.challenge') {
    sendConnect(msg.payload?.nonce);
    return;
  }
  if (msg.type === 'res' && msg.id === 'real-device-proxy-smoke') {
    clearTimeout(timeout);
    console.log(JSON.stringify({
      ok: msg.ok,
      error: msg.error || null,
      protocol: msg.payload?.protocol || null,
      auth: msg.payload?.auth || null
    }));
    ws.close();
    process.exit(msg.ok ? 0 : 1);
  }
});

ws.addEventListener('close', (event) => {
  if (!sent) return;
  if (event.code !== 1000) {
    console.error('CLOSE', event.code, event.reason);
  }
});

ws.addEventListener('error', () => {
  console.error('WS_ERROR');
});
