const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claw3d-proxy-regression-'));
process.env.CLAW3D_PROXY_DEVICE_FILE = path.join(tempDir, 'proxy-device.json');

const { WebSocket, WebSocketServer } = require('/root/clawstack/Claw3D-main/node_modules/ws');
const { createGatewayProxy } = require('/root/clawstack/Claw3D-main/server/gateway-proxy.js');

process.env.UPSTREAM_ALLOWLIST = '127.0.0.1';

(async () => {
  const upstream = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((resolve) => upstream.once('listening', resolve));
  const address = upstream.address();
  const upstreamUrl = `ws://127.0.0.1:${address.port}`;

  let seen = null;
  upstream.on('connection', (ws) => {
    ws.on('message', (raw) => {
      const frame = JSON.parse(String(raw));
      if (frame.method !== 'connect') return;
      seen = {
        token: frame.params?.auth?.token ?? null,
        device: frame.params?.device ?? null,
        clientId: frame.params?.client?.id ?? null,
        platform: frame.params?.client?.platform ?? null,
        mode: frame.params?.client?.mode ?? null
      };
      ws.send(JSON.stringify({
        type: 'res',
        id: frame.id,
        ok: true,
        payload: { type: 'hello-ok', protocol: 4, auth: { role: 'operator' } }
      }));
    });
  });

  const proxyHttp = http.createServer();
  const proxy = createGatewayProxy({
    loadUpstreamSettings: async () => ({
      url: upstreamUrl,
      token: 'host-token-test',
      adapterType: 'openclaw'
    }),
    allowWs: (req) => req.url === '/api/gateway/ws',
    logError: (...args) => console.error(...args)
  });
  proxyHttp.on('upgrade', (req, socket, head) => proxy.handleUpgrade(req, socket, head));
  await new Promise((resolve) => proxyHttp.listen(0, '127.0.0.1', resolve));
  const proxyAddr = proxyHttp.address();

  const browser = new WebSocket(`ws://127.0.0.1:${proxyAddr.port}/api/gateway/ws`);
  const timer = setTimeout(() => process.exit(2), 10000);

  browser.on('open', () => {
    browser.send(JSON.stringify({
      type: 'req',
      id: 'device-token-regression',
      method: 'connect',
      params: {
        client: {
          id: 'openclaw-control-ui',
          version: 'dev',
          platform: 'Win32',
          mode: 'webchat'
        },
        role: 'operator',
        scopes: ['operator.read'],
        device: {
          id: 'browser-device-123',
          publicKey: 'browser-pub-123',
          signature: 'browser-signature',
          signedAt: Date.now(),
          nonce: 'nonce-123'
        },
        auth: { token: 'browser-token-test' }
      }
    }));
  });

  browser.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    if (msg.type !== 'res' || msg.id !== 'device-token-regression') return;
    clearTimeout(timer);
    const generatedDevice =
      typeof seen?.device?.id === 'string' &&
      /^[a-f0-9]{64}$/.test(seen.device.id) &&
      seen.device.id !== 'browser-device-123' &&
      typeof seen?.device?.publicKey === 'string' &&
      seen.device.publicKey.length > 20 &&
      typeof seen?.device?.signature === 'string' &&
      seen.device.signature.length > 20;

    const ok =
      msg.ok === true &&
      seen?.token === 'host-token-test' &&
      generatedDevice &&
      seen?.device?.nonce === 'nonce-123' &&
      seen?.clientId === 'openclaw-control-ui' &&
      seen?.platform === 'web' &&
      seen?.mode === 'webchat';

    console.log(JSON.stringify({ ok, responseOk: msg.ok, seen }));
    browser.close();
    upstream.close();
    proxyHttp.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.exit(ok ? 0 : 1);
  });
})().catch((error) => {
  console.error(error);
  fs.rmSync(tempDir, { recursive: true, force: true });
  process.exit(3);
});
