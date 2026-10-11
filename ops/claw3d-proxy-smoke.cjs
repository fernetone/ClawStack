const WebSocket = require('/root/clawstack/Claw3D-main/node_modules/ws');

const ws = new WebSocket('ws://127.0.0.1:3000/api/gateway/ws');
const timer = setTimeout(() => {
  console.error('TIMEOUT');
  try { ws.terminate(); } catch {}
  process.exit(2);
}, 15000);

ws.on('open', () => {
  const frame = {
    type: 'req',
    id: 'claw3d-proxy-smoke',
    method: 'connect',
    params: {
      minProtocol: 3,
      maxProtocol: 4,
      client: {
        id: 'openclaw-control-ui',
        version: '0.1.4',
        platform: 'node',
        mode: 'webchat'
      },
      role: 'operator',
      scopes: ['operator.read','operator.admin','operator.approvals','operator.pairing'],
      caps: [],
      userAgent: 'claw3d-proxy-smoke',
      locale: 'pt-BR'
    }
  };
  ws.send(JSON.stringify(frame));
});

ws.on('message', (raw) => {
  const text = String(raw);
  let msg;
  try { msg = JSON.parse(text); } catch { return; }
  if (msg.type === 'res' && msg.id === 'claw3d-proxy-smoke') {
    clearTimeout(timer);
    console.log(JSON.stringify({
      ok: msg.ok,
      error: msg.error || null,
      protocol: msg.payload?.protocol || null,
      authRole: msg.payload?.auth?.role || null
    }));
    ws.close();
    process.exit(msg.ok ? 0 : 1);
  }
});

ws.on('error', (err) => {
  clearTimeout(timer);
  console.error('WS_ERROR', err.message);
  process.exit(3);
});

ws.on('close', (code, reason) => {
  if (code !== 1000) {
    console.error('WS_CLOSE', code, String(reason));
  }
});
